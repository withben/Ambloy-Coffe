-- Schema POS Coffee Shop Ambloy (Supabase PostgreSQL)
-- Jalankan seluruh file ini di SQL Editor Supabase.

-- 1. Tabel utama
create table if not exists profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null,
  role text not null check (role in ('kasir', 'owner')),
  active boolean not null default true
);

create table if not exists products (
  id bigint generated always as identity primary key,
  name text not null,
  category text not null,
  price integer not null check (price >= 0),
  active boolean not null default true
);

create table if not exists orders (
  id bigint generated always as identity primary key,
  client_ref uuid not null unique,
  created_at timestamptz not null default now(),
  cashier_id uuid not null references profiles(id),
  customer text,
  method text not null check (method in ('cash', 'qris', 'debit')),
  total integer not null default 0,
  paid integer not null default 0,
  status text not null default 'paid' check (status in ('paid', 'void')),
  void_reason text
);
create index if not exists orders_created_at_idx on orders (created_at);

create table if not exists order_items (
  id bigint generated always as identity primary key,
  order_id bigint not null references orders(id),
  product_id bigint not null references products(id),
  name text not null,
  price integer not null,
  qty integer not null check (qty > 0),
  note text
);
create index if not exists order_items_order_id_idx on order_items (order_id);

-- 2. Row Level Security (RLS)
alter table profiles enable row level security;
alter table products enable row level security;
alter table orders enable row level security;
alter table order_items enable row level security;

create or replace function my_role() returns text
language sql stable security definer set search_path = public as
$$ select role from profiles where id = auth.uid() and active $$;

drop policy if exists read_own_profile on profiles;
create policy read_own_profile on profiles for select
  using (id = auth.uid() or my_role() = 'owner');

drop policy if exists read_products on products;
create policy read_products on products for select
  using (my_role() is not null);

drop policy if exists add_products on products;
create policy add_products on products for insert
  with check (my_role() = 'owner');

drop policy if exists edit_products on products;
create policy edit_products on products for update
  using (my_role() = 'owner') with check (my_role() = 'owner');

drop policy if exists read_orders on orders;
create policy read_orders on orders for select using (
  my_role() = 'owner'
  or (
    my_role() = 'kasir'
    and (created_at at time zone 'Asia/Jakarta')::date
        = (now() at time zone 'Asia/Jakarta')::date
  )
);

drop policy if exists read_items on order_items;
create policy read_items on order_items for select
  using (exists (select 1 from orders o where o.id = order_id));

-- 3. Fungsi Transaksi & Laporan (Security Definer)

-- Membuat pesanan baru secara atomik dengan harga dari database dan anti-duplikasi client_ref
create or replace function create_order(
  p_client_ref uuid,
  p_customer text,
  p_method text,
  p_paid integer,
  p_items jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_uid uuid;
  v_existing orders%rowtype;
  v_order orders%rowtype;
  v_item jsonb;
  v_prod products%rowtype;
  v_qty integer;
  v_note text;
  v_total integer := 0;
  v_paid integer;
  v_cashier_name text;
  v_items_out jsonb;
begin
  v_uid := auth.uid();
  v_role := my_role();

  if v_uid is null or v_role not in ('kasir', 'owner') then
    raise exception 'Akses ditolak: akun tidak aktif atau belum login.';
  end if;

  if p_client_ref is null then
    raise exception 'client_ref wajib diisi.';
  end if;

  -- Idempotensi: jika client_ref sudah ada, kembalikan transaksi lama
  select * into v_existing from orders where client_ref = p_client_ref;
  if found then
    select name into v_cashier_name from profiles where id = v_existing.cashier_id;
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', oi.id,
      'product_id', oi.product_id,
      'name', oi.name,
      'price', oi.price,
      'qty', oi.qty,
      'note', oi.note
    ) order by oi.id), '[]'::jsonb)
    into v_items_out
    from order_items oi
    where oi.order_id = v_existing.id;

    return jsonb_build_object(
      'id', v_existing.id,
      'client_ref', v_existing.client_ref,
      'created_at', v_existing.created_at,
      'cashier_id', v_existing.cashier_id,
      'cashier_name', coalesce(v_cashier_name, 'Kasir'),
      'customer', v_existing.customer,
      'method', v_existing.method,
      'total', v_existing.total,
      'paid', v_existing.paid,
      'status', v_existing.status,
      'items', v_items_out
    );
  end if;

  if p_method not in ('cash', 'qris', 'debit') then
    raise exception 'Metode pembayaran tidak valid.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Keranjang pesanan tidak boleh kosong.';
  end if;

  -- Hitung total berdasarkan harga produk aktif di database
  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_qty := coalesce((v_item->>'qty')::integer, 0);
    if v_qty <= 0 then
      raise exception 'Jumlah item harus lebih dari 0.';
    end if;

    select * into v_prod
    from products
    where id = (v_item->>'product_id')::bigint and active = true;

    if not found then
      raise exception 'Produk dengan ID % tidak tersedia atau nonaktif.', v_item->>'product_id';
    end if;

    v_total := v_total + (v_prod.price * v_qty);
  end loop;

  if p_method = 'cash' then
    v_paid := coalesce(p_paid, 0);
    if v_paid < v_total then
      raise exception 'Uang tunai kurang dari total pembayaran.';
    end if;
  else
    v_paid := v_total;
  end if;

  insert into orders (client_ref, cashier_id, customer, method, total, paid, status)
  values (
    p_client_ref,
    v_uid,
    nullif(trim(coalesce(p_customer, '')), ''),
    p_method,
    v_total,
    v_paid,
    'paid'
  )
  returning * into v_order;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_qty := (v_item->>'qty')::integer;
    v_note := nullif(trim(coalesce(v_item->>'note', '')), '');
    select * into v_prod from products where id = (v_item->>'product_id')::bigint;

    insert into order_items (order_id, product_id, name, price, qty, note)
    values (v_order.id, v_prod.id, v_prod.name, v_prod.price, v_qty, v_note);
  end loop;

  select name into v_cashier_name from profiles where id = v_uid;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', oi.id,
    'product_id', oi.product_id,
    'name', oi.name,
    'price', oi.price,
    'qty', oi.qty,
    'note', oi.note
  ) order by oi.id), '[]'::jsonb)
  into v_items_out
  from order_items oi
  where oi.order_id = v_order.id;

  return jsonb_build_object(
    'id', v_order.id,
    'client_ref', v_order.client_ref,
    'created_at', v_order.created_at,
    'cashier_id', v_order.cashier_id,
    'cashier_name', coalesce(v_cashier_name, 'Kasir'),
    'customer', v_order.customer,
    'method', v_order.method,
    'total', v_order.total,
    'paid', v_order.paid,
    'status', v_order.status,
    'items', v_items_out
  );
end;
$$;

-- Void transaksi khusus owner dengan alasan wajib
create or replace function void_order(
  p_id bigint,
  p_reason text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order orders%rowtype;
  v_clean_reason text;
begin
  if my_role() <> 'owner' then
    raise exception 'Hanya owner yang dapat melakukan void transaksi.';
  end if;

  v_clean_reason := trim(coalesce(p_reason, ''));
  if v_clean_reason = '' then
    raise exception 'Alasan void wajib diisi.';
  end if;

  update orders
  set status = 'void',
      void_reason = v_clean_reason
  where id = p_id and status = 'paid'
  returning * into v_order;

  if not found then
    raise exception 'Transaksi tidak ditemukan atau sudah berstatus void.';
  end if;

  return jsonb_build_object(
    'id', v_order.id,
    'status', v_order.status,
    'void_reason', v_order.void_reason
  );
end;
$$;

-- Laporan harian, bulanan, dan tahunan khusus owner (zona waktu Asia/Jakarta)
create or replace function report_summary(
  p_period text,
  p_date date
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_start timestamptz;
  v_end timestamptz;
  v_target date;
  v_omzet bigint;
  v_count bigint;
  v_avg numeric;
  v_methods jsonb;
  v_top_products jsonb;
  v_series jsonb;
begin
  if my_role() <> 'owner' then
    raise exception 'Hanya owner yang dapat melihat laporan.';
  end if;

  if p_period not in ('day', 'month', 'year') then
    raise exception 'Periode laporan harus day, month, atau year.';
  end if;

  v_target := coalesce(p_date, (now() at time zone 'Asia/Jakarta')::date);

  if p_period = 'day' then
    v_start := (v_target::timestamp at time zone 'Asia/Jakarta');
    v_end := ((v_target + interval '1 day')::timestamp at time zone 'Asia/Jakarta');
  elsif p_period = 'month' then
    v_start := (date_trunc('month', v_target)::timestamp at time zone 'Asia/Jakarta');
    v_end := ((date_trunc('month', v_target) + interval '1 month')::timestamp at time zone 'Asia/Jakarta');
  else
    v_start := (date_trunc('year', v_target)::timestamp at time zone 'Asia/Jakarta');
    v_end := ((date_trunc('year', v_target) + interval '1 year')::timestamp at time zone 'Asia/Jakarta');
  end if;

  select
    coalesce(sum(total), 0),
    count(*),
    coalesce(round(avg(total)), 0)
  into v_omzet, v_count, v_avg
  from orders
  where status = 'paid'
    and created_at >= v_start
    and created_at < v_end;

  select coalesce(jsonb_agg(jsonb_build_object(
    'method', m.method,
    'count', coalesce(o.cnt, 0),
    'total', coalesce(o.tot, 0)
  ) order by m.ord), '[]'::jsonb)
  into v_methods
  from (values ('cash', 1), ('qris', 2), ('debit', 3)) as m(method, ord)
  left join (
    select method, count(*) as cnt, sum(total) as tot
    from orders
    where status = 'paid' and created_at >= v_start and created_at < v_end
    group by method
  ) o on o.method = m.method;

  select coalesce(jsonb_agg(t), '[]'::jsonb)
  into v_top_products
  from (
    select
      oi.name,
      sum(oi.qty)::bigint as qty,
      sum(oi.qty * oi.price)::bigint as revenue
    from order_items oi
    join orders o on o.id = oi.order_id
    where o.status = 'paid'
      and o.created_at >= v_start
      and o.created_at < v_end
    group by oi.name
    order by qty desc, revenue desc
    limit 5
  ) t;

  if p_period = 'day' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'label', lpad(h.hr::text, 2, '0') || ':00',
      'total', coalesce(o.tot, 0),
      'count', coalesce(o.cnt, 0)
    ) order by h.hr), '[]'::jsonb)
    into v_series
    from generate_series(0, 23) as h(hr)
    left join (
      select
        extract(hour from (created_at at time zone 'Asia/Jakarta'))::int as hr,
        sum(total)::bigint as tot,
        count(*)::bigint as cnt
      from orders
      where status = 'paid' and created_at >= v_start and created_at < v_end
      group by 1
    ) o on o.hr = h.hr;
  elsif p_period = 'month' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'label', to_char(d.dt, 'DD'),
      'date', to_char(d.dt, 'YYYY-MM-DD'),
      'total', coalesce(o.tot, 0),
      'count', coalesce(o.cnt, 0)
    ) order by d.dt), '[]'::jsonb)
    into v_series
    from generate_series(
      date_trunc('month', v_target)::date,
      (date_trunc('month', v_target) + interval '1 month - 1 day')::date,
      interval '1 day'
    ) as d(dt)
    left join (
      select
        (created_at at time zone 'Asia/Jakarta')::date as dt,
        sum(total)::bigint as tot,
        count(*)::bigint as cnt
      from orders
      where status = 'paid' and created_at >= v_start and created_at < v_end
      group by 1
    ) o on o.dt = d.dt;
  else
    select coalesce(jsonb_agg(jsonb_build_object(
      'label', to_char(m.mn, 'Mon'),
      'month', extract(month from m.mn)::int,
      'total', coalesce(o.tot, 0),
      'count', coalesce(o.cnt, 0)
    ) order by m.mn), '[]'::jsonb)
    into v_series
    from generate_series(
      date_trunc('year', v_target)::date,
      (date_trunc('year', v_target) + interval '11 months')::date,
      interval '1 month'
    ) as m(mn)
    left join (
      select
        date_trunc('month', (created_at at time zone 'Asia/Jakarta'))::date as mn,
        sum(total)::bigint as tot,
        count(*)::bigint as cnt
      from orders
      where status = 'paid' and created_at >= v_start and created_at < v_end
      group by 1
    ) o on o.mn = m.mn;
  end if;

  return jsonb_build_object(
    'period', p_period,
    'date', v_target,
    'omzet', v_omzet,
    'total_orders', v_count,
    'avg_order', v_avg,
    'methods', v_methods,
    'top_products', v_top_products,
    'series', v_series
  );
end;
$$;

-- 4. Pencatatan Stok Bahan (Susu, Kopi, dan lain-lain)
create table if not exists bahan (
  id bigint generated always as identity primary key,
  nama text not null unique,
  satuan text not null,
  jumlah numeric not null default 0 check (jumlah >= 0),
  batas_minimum numeric not null default 0 check (batas_minimum >= 0)
);

create table if not exists stok_mutasi (
  id bigint generated always as identity primary key,
  bahan_id bigint not null references bahan(id),
  jenis text not null check (jenis in ('masuk', 'keluar', 'opname')),
  jumlah numeric not null check (jumlah >= 0),
  catatan text,
  dibuat_pada timestamptz not null default now()
);
create index if not exists stok_mutasi_bahan_idx on stok_mutasi (bahan_id, dibuat_pada desc);

create or replace function terapkan_mutasi() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update bahan set jumlah = case new.jenis
    when 'masuk' then jumlah + new.jumlah
    when 'keluar' then jumlah - new.jumlah
    else new.jumlah
  end
  where id = new.bahan_id;
  return new;
end;
$$;

drop trigger if exists trg_mutasi on stok_mutasi;
create trigger trg_mutasi after insert on stok_mutasi
for each row execute function terapkan_mutasi();

alter table bahan enable row level security;
alter table stok_mutasi enable row level security;

drop policy if exists "baca bahan" on bahan;
create policy "baca bahan" on bahan for select to authenticated
  using (my_role() is not null);

drop policy if exists "tambah bahan" on bahan;
create policy "tambah bahan" on bahan for insert to authenticated
  with check (my_role() is not null);

drop policy if exists "ubah bahan" on bahan;
create policy "ubah bahan" on bahan for update to authenticated
  using (my_role() is not null) with check (my_role() is not null);

drop policy if exists "baca mutasi" on stok_mutasi;
create policy "baca mutasi" on stok_mutasi for select to authenticated
  using (my_role() is not null);

drop policy if exists "catat mutasi" on stok_mutasi;
create policy "catat mutasi" on stok_mutasi for insert to authenticated
  with check (my_role() is not null);

insert into bahan (nama, satuan, jumlah, batas_minimum) values
  ('Susu', 'ml', 0, 2000),
  ('Biji kopi', 'gram', 0, 500)
on conflict (nama) do nothing;

-- Contoh data awal menu (opsional, jalankan setelah schema dibuat):
-- insert into products (name, category, price, active) values
--   ('Espresso', 'Kopi', 15000, true),
--   ('Americano', 'Kopi', 18000, true),
--   ('Caffe Latte', 'Kopi', 24000, true),
--   ('Cappuccino', 'Kopi', 24000, true),
--   ('Kopi Susu Ambloy', 'Kopi', 22000, true),
--   ('Matcha Latte', 'Non-Kopi', 26000, true),
--   ('Chocolate Signature', 'Non-Kopi', 25000, true),
--   ('Lemon Tea', 'Non-Kopi', 16000, true),
--   ('Lychee Tea', 'Non-Kopi', 20000, true),
--   ('Choco Lava Shake', 'Non-Kopi', 28000, true),
--   ('Butter Croissant', 'Makanan', 22000, true),
--   ('Roti Bakar Coklat', 'Makanan', 20000, true);
