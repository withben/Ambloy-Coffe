-- Kas masuk/keluar per shift. Jalankan sekali SETELAH shift.sql.
alter table shifts add column if not exists cash_in integer not null default 0;
alter table shifts add column if not exists cash_out integer not null default 0;

create table if not exists shift_kas (
  id bigint generated always as identity primary key,
  shift_id bigint not null references shifts(id),
  created_at timestamptz not null default now(),
  created_by text not null,
  jenis text not null check (jenis in ('masuk', 'keluar')),
  amount integer not null check (amount > 0),
  reason text not null check (length(trim(reason)) > 0)
);
alter table shift_kas enable row level security;
drop policy if exists shift_kas_baca on shift_kas;
create policy shift_kas_baca on shift_kas for select to authenticated using (my_role() is not null);

create or replace function add_kas(p_shift bigint, p_jenis text, p_amount integer, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if my_role() is null then raise exception 'Akun tidak aktif'; end if;
  perform 1 from shifts where id = p_shift and closed_at is null for update;
  if not found then raise exception 'Shift sudah ditutup'; end if;
  insert into shift_kas (shift_id, created_by, jenis, amount, reason)
  select p_shift, name, p_jenis, p_amount, trim(p_reason) from profiles where id = auth.uid();
end $$;

create or replace function close_shift(p_id bigint, p_counted integer, p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if my_role() is null then raise exception 'Akun tidak aktif'; end if;
  perform 1 from shifts where id = p_id and closed_at is null for update;
  if not found then raise exception 'Shift sudah ditutup'; end if;
  update shifts set closed_at = now(),
    closed_by = (select name from profiles where id = auth.uid()),
    cash_sales = shift_cash_sales(opened_at),
    cash_in = (select coalesce(sum(amount), 0) from shift_kas where shift_id = p_id and jenis = 'masuk'),
    cash_out = (select coalesce(sum(amount), 0) from shift_kas where shift_id = p_id and jenis = 'keluar'),
    counted_cash = p_counted, note = p_note
  where id = p_id;
end $$;

revoke execute on function add_kas(bigint, text, integer, text) from public, anon;
grant execute on function add_kas(bigint, text, integer, text) to authenticated;
