# POS Ambloy

Aplikasi Point of Sale (kasir) berbasis web untuk Coffee Shop **Ambloy**, dibuat tanpa proses build (HTML, CSS, ES Modules) dengan Supabase (PostgreSQL, Auth, RLS) dan Chart.js.

## Struktur Direktori

```
pos-ambloy/
├── index.html
├── css/
│   └── style.css
├── js/
│   ├── config.js          # SUPABASE_URL dan SUPABASE_ANON_KEY
│   ├── supabase.js        # Client Supabase + mode pratinjau lokal saat config kosong
│   ├── utils.js           # Format Rupiah, waktu Asia/Jakarta, helper DOM aman
│   ├── auth.js            # Login, session, profil & role guard
│   ├── router.js          # Hash router (#login, #kasir, #riwayat, #stok, #laporan, #menu)
│   ├── store.js           # State keranjang + localStorage + client_ref UUID
│   ├── receipt.js         # Render & cetak struk 58 mm
│   ├── printer.js         # Kirim struk ke Thermer (iOS) / RawBT (Android), cetak otomatis
│   ├── printReport.js     # Render & cetak laporan tabel PDF A4 (font Arial)
│   └── pages/
│       ├── kasir.js       # Katalog, modal catatan item, keranjang, pembayaran
│       ├── riwayat.js     # Riwayat transaksi, detail struk, void (owner)
│       ├── stok.js        # Pencatatan stok bahan (susu, kopi, dan lainnya)
│       ├── laporan.js     # Laporan harian/bulanan/tahun, grafik, export CSV (owner)
│       └── menu.js        # Kelola menu produk (owner)
└── supabase/
    └── schema.sql         # Tabel, RLS, stok bahan & mutasi, fungsi transaksi & laporan
```

## Cara Menjalankan & Deploy

1. Buat project di [Supabase](https://supabase.com/).
2. Buka **SQL Editor**, salin lalu jalankan seluruh isi `supabase/schema.sql`.
3. Di menu **Authentication -> Providers -> Email**, matikan pendaftaran publik (*Allow new users to sign up* = OFF), lalu buat akun kasir dan owner secara manual serta isi tabel `profiles` (`id`, `name`, `role`: `'kasir'` atau `'owner'`, `active`: `true`).
4. (Opsional) Jalankan `supabase/seed-menu.sql` di SQL Editor untuk mengisi 53 produk menu Ambloy (tiap ukuran M dan XL jadi satu produk). Kasir menggabungkan produk "Nama (M)" dan "Nama (XL)" jadi satu kartu dengan pilihan ukuran. Kalau seed versi lama sudah pernah dijalankan, jalankan juga `supabase/update-snack.sql` (memindah snack ke kategori Snack dan mengosongkan Makanan).
5. Isi `SUPABASE_URL` dan `SUPABASE_ANON_KEY` pada `js/config.js` (jangan pernah memasukkan `service_role` key ke repository).
6. Jalankan lewat web server lokal (mis. `python -m http.server` atau Live Server) atau push ke GitHub lalu aktifkan **Settings -> Pages -> Deploy from a branch -> `main` / root**.

## Ingat Saya (login tersimpan)

Halaman login punya kotak centang **Ingat saya di perangkat ini** (aktif secara default). Aktif: sesi disimpan di `localStorage`, jadi kasir tidak perlu login lagi di perangkat yang sama. Nonaktif: sesi hanya hidup selama tab atau aplikasi terbuka. Password tidak pernah disimpan. Tombol **Keluar** selalu menghapus sesi.

Catatan iPhone: Safari menghapus data situs yang tidak dibuka sekitar 7 hari. Untuk penggunaan harian, buka web app lalu pilih **Bagikan > Tambah ke Layar Utama**. Login dilakukan sekali di aplikasi layar utama itu, karena penyimpanannya terpisah dari tab Safari.

## Foto Menu

Foto tiap menu ada di `assets/menu/<nama-menu>.webp` (huruf kecil, spasi jadi tanda hubung, tanpa ukuran). Contoh: "Salt Caramel Latte (M)" dan "(XL)" sama-sama memakai `salt-caramel-latte.webp`. Menu tanpa foto (mis. Extra Shot) otomatis memakai ilustrasi kategori. Untuk menu baru, simpan fotonya dengan nama yang sama seperti nama menu (WebP, sekitar 320 x 320 px, latar transparan).
