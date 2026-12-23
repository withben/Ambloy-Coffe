-- Tambah menu Tubruk (Kopi, 6000) dan Es Teh (Non-Kopi, 5000).
-- Jalankan di SQL Editor Supabase. Aman dijalankan ulang.
insert into products (name, category, price, active)
select v.name, v.category, v.price, true
from (values
  ('Tubruk', 'Kopi', 6000),
  ('Es Teh', 'Non-Kopi', 5000)
) as v(name, category, price)
where not exists (
  select 1 from products p where p.name = v.name and p.category = v.category
);
