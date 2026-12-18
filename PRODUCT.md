# Product

## Register

product

## Users
Kasir dan Owner coffee shop **Ambloy** yang mengoperasikan aplikasi di tablet, HP, atau laptop kasir saat melayani pelanggan di meja kasir maupun saat mengecek laporan penjualan harian, bulanan, dan tahunan.

## Product Purpose
Sistem POS kasir berbasis web (tanpa build step, siap deploy ke GitHub Pages + Supabase) untuk membuat pesanan dalam hitungan detik, mencatat pembayaran (Tunai, QRIS, Debit), mencetak struk 58 mm, mengelola menu produk, melakukan void transaksi (khusus owner), serta memantau laporan penjualan akurat dengan zona waktu `Asia/Jakarta`.

## Brand Personality
- **Taktil & Cepat**: respons tombol instan, target sentuh minimal 44 px, alur kasir 3 item selesai di bawah 30 detik.
- **Hangat & Terstruktur**: palet roasted caramel/coffee dan slate netral dari tema `tweakcn` POS Coffe yang tenang di mata saat jam sibuk.
- **Jujur & Akurat**: angka berbasis transaksi `paid`, tanpa data rekaan atau klaim dekoratif.

## Anti-references
- Dashboard SaaS generik dengan 4 kartu statistik fiktif dan grafik dekoratif.
- Gradien biru-ungu neon atau glassmorphism berlebihan yang menurunkan keterbacaan di layar tablet kasir.
- Kontrol dekoratif atau tombol yang hanya memunculkan toast tanpa aksi nyata.

## Design Principles
1. **Kecepatan Kasir adalah Prioritas**: katalog di kiri dan keranjang di kanan (panel bawah di HP), dengan tambah item 1 ketukan dan modal catatan cepat.
2. **Keamanan & Integritas Data**: harga dihitung di fungsi database `create_order`, anti-dobel via `client_ref` UUID, dan isolasi peran `kasir` vs `owner` via RLS.
3. **Keterbacaan di Semua Layar**: menggunakan palet Light Mode hangat dari tema `tweakcn` POS Coffe dengan rasio kontras WCAG AA terverifikasi, serta tata letak responsif khusus iOS & Android.
4. **Resiliensi Tanpa Build**: ES modules murni, state keranjang aman di `localStorage` bila halaman ter-refresh atau koneksi gagal.

## Accessibility & Inclusion
- WCAG AA (minimal 4.5:1 teks normal, 3:1 teks besar & batas komponen non-teks).
- Navigasi keyboard penuh (`Tab`, `Enter`, `Space`, `Escape` untuk tutup dialog) dengan `:focus-visible` kontras tinggi.
- Target sentuh minimal 44x44 px untuk penggunaan tablet dan HP.
- Mendukung `prefers-reduced-motion: reduce` pada seluruh transisi UI.
