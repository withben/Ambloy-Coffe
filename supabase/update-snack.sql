-- Pembaruan menu: Snack jadi kategori sendiri, Makanan dikosongkan.
-- Jalankan sekali di SQL Editor Supabase, KHUSUS jika seed-menu.sql versi lama sudah pernah dijalankan.
-- Instalasi baru cukup menjalankan seed-menu.sql versi terbaru.

-- 1. Pindahkan 5 item snack dari Makanan ke Snack.
update products
set category = 'Snack'
where category = 'Makanan'
  and name in ('Mix Platter A', 'Mix Platter B', 'French Fries', 'Sosis', 'Nugget');

-- 2. Kosongkan Makanan: nonaktifkan sisa produknya (bukan dihapus, agar riwayat transaksi tetap utuh).
update products
set active = false
where category = 'Makanan';
