-- Menu Ambloy Coffee (dari PDF menu), 53 produk.
-- Jalankan di SQL Editor Supabase, setelah schema.sql.
-- Aman dijalankan ulang: produk dengan nama dan kategori yang sama dilewati.
-- Tiap ukuran (M dan XL) menjadi satu produk sendiri, misalnya "Americano (M)".
-- Kategori mengikuti tab Kasir: Kopi, Non-Kopi, Makanan (dikosongkan dulu), Snack.
-- Extra Shot masuk Kopi, Mineral masuk Non-Kopi.

insert into products (name, category, price, active)
select v.name, v.category, v.price, true
from (values
  ('Americano (M)', 'Kopi', 13000),
  ('Americano (XL)', 'Kopi', 18000),
  ('Americano Yuzu (M)', 'Kopi', 15000),
  ('Americano Yuzu (XL)', 'Kopi', 20000),
  ('Americano Lemon (M)', 'Kopi', 13000),
  ('Americano Lemon (XL)', 'Kopi', 20000),
  ('Vietnam Coffee (M)', 'Kopi', 15000),
  ('Vietnam Coffee (XL)', 'Kopi', 18000),
  ('Dolce Coffee (M)', 'Kopi', 15000),
  ('Dolce Coffee (XL)', 'Kopi', 20000),
  ('Coffee Latte (M)', 'Kopi', 15000),
  ('Coffee Latte (XL)', 'Kopi', 20000),
  ('Aren Latte (M)', 'Kopi', 15000),
  ('Aren Latte (XL)', 'Kopi', 20000),
  ('Vanilla Latte (M)', 'Kopi', 15000),
  ('Vanilla Latte (XL)', 'Kopi', 20000),
  ('Caramel Latte (M)', 'Kopi', 15000),
  ('Caramel Latte (XL)', 'Kopi', 20000),
  ('Salt Caramel Latte (M)', 'Kopi', 15000),
  ('Salt Caramel Latte (XL)', 'Kopi', 22000),
  ('Hazelnuts Latte (M)', 'Kopi', 17000),
  ('Hazelnuts Latte (XL)', 'Kopi', 22000),
  ('Cappuccino (M)', 'Kopi', 15000),
  ('Cappuccino (XL)', 'Kopi', 20000),
  ('Moccacino (M)', 'Kopi', 15000),
  ('Moccacino (XL)', 'Kopi', 20000),
  ('Butterscotch (M)', 'Kopi', 15000),
  ('Butterscotch (XL)', 'Kopi', 20000),
  ('Tubruk', 'Kopi', 6000),
  ('Extra Shot', 'Kopi', 5000),
  ('Lemon Tea (M)', 'Non-Kopi', 13000),
  ('Lemon Tea (XL)', 'Non-Kopi', 18000),
  ('Lychee Tea (M)', 'Non-Kopi', 13000),
  ('Lychee Tea (XL)', 'Non-Kopi', 18000),
  ('Milk Green Tea (M)', 'Non-Kopi', 15000),
  ('Milk Green Tea (XL)', 'Non-Kopi', 20000),
  ('Blue Mojito (M)', 'Non-Kopi', 15000),
  ('Blue Mojito (XL)', 'Non-Kopi', 20000),
  ('Watermelon Mojito (M)', 'Non-Kopi', 15000),
  ('Watermelon Mojito (XL)', 'Non-Kopi', 20000),
  ('Chocolate (M)', 'Non-Kopi', 15000),
  ('Chocolate (XL)', 'Non-Kopi', 20000),
  ('Redvelvet (M)', 'Non-Kopi', 15000),
  ('Redvelvet (XL)', 'Non-Kopi', 20000),
  ('Matcha (M)', 'Non-Kopi', 15000),
  ('Matcha (XL)', 'Non-Kopi', 20000),
  ('Mineral', 'Non-Kopi', 5000),
  ('Es Teh', 'Non-Kopi', 5000),
  ('Mix Platter A', 'Snack', 25000),
  ('Mix Platter B', 'Snack', 35000),
  ('French Fries', 'Snack', 15000),
  ('Sosis', 'Snack', 15000),
  ('Nugget', 'Snack', 15000)
) as v(name, category, price)
where not exists (
  select 1 from products p where p.name = v.name and p.category = v.category
);
