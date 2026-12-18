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
4. Isi `SUPABASE_URL` dan `SUPABASE_ANON_KEY` pada `js/config.js` (jangan pernah memasukkan `service_role` key ke repository).
5. Jalankan lewat web server lokal (mis. `python -m http.server` atau Live Server) atau push ke GitHub lalu aktifkan **Settings -> Pages -> Deploy from a branch -> `main` / root**.
