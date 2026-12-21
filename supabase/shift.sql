-- Buka/tutup shift. Jalankan sekali di SQL Editor Supabase (setelah schema.sql).
create table if not exists shifts (
  id bigint generated always as identity primary key,
  opened_at timestamptz not null default now(),
  opened_by text not null,
  opening_cash integer not null check (opening_cash >= 0),
  closed_at timestamptz,
  closed_by text,
  cash_sales integer,
  counted_cash integer check (counted_cash >= 0),
  note text
);
-- Satu laci: hanya boleh satu shift terbuka.
create unique index if not exists shifts_satu_terbuka on shifts ((true)) where closed_at is null;

alter table shifts enable row level security;
drop policy if exists shifts_baca on shifts;
create policy shifts_baca on shifts for select to authenticated using (my_role() is not null);

create or replace function open_shift(p_opening integer) returns void
language plpgsql security definer set search_path = public as $$
begin
  if my_role() is null then raise exception 'Akun tidak aktif'; end if;
  insert into shifts (opened_by, opening_cash)
  select name, p_opening from profiles where id = auth.uid();
end $$;

create or replace function shift_cash_sales(p_since timestamptz) returns integer
language sql stable security definer set search_path = public as $$
  select coalesce(sum(total), 0)::integer from orders
  where my_role() is not null and method = 'cash' and status = 'paid' and created_at >= p_since
$$;

create or replace function close_shift(p_id bigint, p_counted integer, p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if my_role() is null then raise exception 'Akun tidak aktif'; end if;
  update shifts set closed_at = now(),
    closed_by = (select name from profiles where id = auth.uid()),
    cash_sales = shift_cash_sales(opened_at),
    counted_cash = p_counted, note = p_note
  where id = p_id and closed_at is null;
  if not found then raise exception 'Shift sudah ditutup'; end if;
end $$;

revoke execute on function open_shift(integer), shift_cash_sales(timestamptz), close_shift(bigint, integer, text) from public, anon;
grant execute on function open_shift(integer), shift_cash_sales(timestamptz), close_shift(bigint, integer, text) to authenticated;
