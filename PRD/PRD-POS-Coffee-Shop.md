# PRD: Sistem POS Coffee Shop

Versi 1.0 · 16 Desember 2026

## 1. Ringkasan

Aplikasi kasir berbasis web untuk satu coffee shop: membuat pesanan, mencatat pembayaran, dan melihat laporan harian, bulanan, serta tahunan. Dipakai di tablet, HP, atau laptop kasir.

**Kriteria sukses**
- Pesanan 3 item selesai diinput dan dibayar dalam kurang dari 30 detik.
- Total laporan selalu sama dengan jumlah transaksi berstatus `paid`.
- Tidak ada data yang bisa dibaca atau diubah tanpa login.

## 2. Ruang lingkup

**Versi 1:** login, kelola menu, buat pesanan, pembayaran (tunai, QRIS, debit dicatat manual), struk, riwayat, void, laporan, export CSV.

**Di luar versi 1:** payment gateway otomatis, stok bahan baku, multi-cabang, loyalty, mode offline, pajak dan service charge.

## 3. Peran pengguna

| Fitur | Kasir | Owner |
|---|---|---|
| Buat pesanan dan cetak struk | Ya | Ya |
| Lihat transaksi hari ini | Ya | Ya |
| Void transaksi | Tidak | Ya |
| Kelola menu | Tidak | Ya |
| Laporan bulanan/tahunan, export | Tidak | Ya |

## 4. Teknologi

- **Frontend:** HTML, CSS, JavaScript (ES modules), tanpa proses build
- **Database dan login:** Supabase (PostgreSQL, Auth, Row Level Security)
- **Library:** `supabase-js` v2 (CDN, versi dikunci), Chart.js untuk grafik
- **Hosting:** GitHub Pages
- **Format:** Rupiah tanpa desimal, zona waktu `Asia/Jakarta`, antarmuka Bahasa Indonesia

## 5. Kebutuhan fungsional

### F1. Login
- Email dan password lewat Supabase Auth. Pendaftaran publik **dimatikan**; akun dibuat owner di dashboard Supabase.
- Sesi tersimpan sampai logout. Akun `active = false` ditolak.

### F2. Kelola menu (owner)
- Tambah dan ubah produk: nama, kategori, harga, status tersedia.
- Produk tidak dihapus, hanya dinonaktifkan.

### F3. Pesanan
- Grid menu dengan filter kategori dan pencarian.
- Keranjang: ubah jumlah, hapus item, catatan per item (mis. "less sugar").
- Nama pelanggan atau nomor meja opsional.
- Keranjang tidak hilang saat halaman di-refresh (`localStorage`).

### F4. Pembayaran
- Metode: `cash`, `qris`, `debit`.
- Tunai: input uang diterima, kembalian dihitung otomatis, tombol ditolak jika kurang.
- Penyimpanan lewat fungsi database `create_order`. Harga diambil dari database, bukan dari browser.
- Tombol bayar dinonaktifkan selama proses. `client_ref` (UUID per keranjang) mencegah transaksi ganda.
- Jika koneksi gagal, keranjang tetap ada dan bisa dicoba lagi.

### F5. Struk
- Berisi nama toko, nomor pesanan, waktu, kasir, item, total, metode bayar, kembalian.
- Dicetak lewat `window.print()` dengan CSS untuk kertas 58 mm.

### F6. Riwayat dan void
- Daftar transaksi per tanggal, bisa dibuka detailnya.
- Void hanya oleh owner, wajib isi alasan. Data tidak pernah dihapus.

### F7. Laporan

| Laporan | Filter | Rincian |
|---|---|---|
| Harian | Tanggal | per jam |
| Bulanan | Bulan dan tahun | per tanggal |
| Tahunan | Tahun | per bulan |

Setiap laporan menampilkan omzet, jumlah transaksi, rata-rata per transaksi, rincian metode bayar, 5 produk terlaris, grafik, dan tombol export CSV. Transaksi `void` tidak dihitung.

## 6. Halaman

| Route | Isi | Akses |
|---|---|---|
| `#login` | Form login | Publik |
| `#kasir` | Menu dan keranjang | Kasir, Owner |
| `#riwayat` | Daftar transaksi | Kasir (hari ini), Owner |
| `#laporan` | Harian, bulanan, tahunan | Owner |
| `#menu` | Kelola produk | Owner |

Gunakan hash routing agar refresh tidak menghasilkan 404 di GitHub Pages. Tombol minimal 44 px. Di layar lebar, menu di kiri dan keranjang di kanan; di HP, keranjang jadi panel bawah.

## 7. Database

Simpan sebagai `supabase/schema.sql`.

```sql
create table profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null,
  role text not null check (role in ('kasir','owner')),
  active boolean not null default true
);

create table products (
  id bigint generated always as identity primary key,
  name text not null,
  category text not null,
  price integer not null check (price >= 0),
  active boolean not null default true
);

create table orders (
  id bigint generated always as identity primary key,
  client_ref uuid not null unique,
  created_at timestamptz not null default now(),
  cashier_id uuid not null references profiles(id),
  customer text,
  method text not null check (method in ('cash','qris','debit')),
  total integer not null default 0,
  paid integer not null default 0,
  status text not null default 'paid' check (status in ('paid','void')),
  void_reason text
);
create index on orders (created_at);

create table order_items (
  id bigint generated always as identity primary key,
  order_id bigint not null references orders(id),
  product_id bigint not null references products(id),
  name text not null,          -- salinan saat transaksi
  price integer not null,      -- salinan saat transaksi
  qty integer not null check (qty > 0),
  note text
);
create index on order_items (order_id);
```

### Keamanan (RLS)

```sql
alter table profiles enable row level security;
alter table products enable row level security;
alter table orders enable row level security;
alter table order_items enable row level security;

create function my_role() returns text
language sql stable security definer set search_path = public as
$$ select role from profiles where id = auth.uid() and active $$;

create policy read_own_profile on profiles for select
  using (id = auth.uid() or my_role() = 'owner');

create policy read_products on products for select
  using (my_role() is not null);
create policy add_products on products for insert
  with check (my_role() = 'owner');
create policy edit_products on products for update
  using (my_role() = 'owner') with check (my_role() = 'owner');

create policy read_orders on orders for select using (
  my_role() = 'owner'
  or (my_role() = 'kasir'
      and (created_at at time zone 'Asia/Jakarta')::date
          = (now() at time zone 'Asia/Jakarta')::date)
);

create policy read_items on order_items for select
  using (exists (select 1 from orders o where o.id = order_id));
```

Tidak ada policy insert/update untuk `orders` dan `order_items`; penulisan hanya lewat fungsi.

### Fungsi yang harus dibuat

| Fungsi | Tugas |
|---|---|
| `create_order(p_client_ref, p_customer, p_method, p_paid, p_items jsonb)` | Cek role; jika `client_ref` sudah ada, kembalikan pesanan lama; ambil harga produk aktif; hitung total; validasi pembayaran; simpan semua dalam satu transaksi |
| `void_order(p_id, p_reason)` | Hanya owner; alasan wajib |
| `report_summary(p_period, p_date)` | Hanya owner; `p_period` = `day`, `month`, `year`; kembalikan JSON sesuai F7 |

Semua fungsi memakai `security definer` dan `set search_path = public`. Pengelompokan waktu memakai `Asia/Jakarta`.

## 8. Struktur repository

```
/
├── index.html
├── css/style.css
├── js/
│   ├── config.js        # SUPABASE_URL dan anon key
│   ├── supabase.js
│   ├── router.js
│   ├── auth.js
│   └── pages/ (kasir.js, riwayat.js, laporan.js, menu.js)
├── supabase/schema.sql
└── README.md
```

`anon key` memang boleh ada di frontend selama RLS aktif. **`service_role` key tidak boleh masuk repository.** Teks dari pengguna ditampilkan dengan `textContent`, bukan `innerHTML`.

## 9. Deploy

1. Buat project Supabase, jalankan `schema.sql` di SQL Editor.
2. Matikan pendaftaran publik, buat akun, isi tabel `profiles`.
3. Isi `js/config.js`, lalu push ke GitHub.
4. Buka Settings → Pages → Deploy from a branch → `main` / root.

## 10. Tahapan coding

1. **Fondasi:** schema, RLS, login, routing.
2. **Menu:** kelola produk.
3. **Kasir:** keranjang, `create_order`, struk.
4. **Riwayat:** daftar, detail, void.
5. **Laporan:** tiga periode, grafik, CSV.
6. **Rilis:** uji di HP dan tablet, deploy.

## 11. Kriteria penerimaan

- [ ] Tanpa login, semua query tidak mengembalikan data.
- [ ] Kasir tidak bisa mengubah menu, void, atau membuka laporan, termasuk lewat console browser.
- [ ] Mengubah harga produk tidak mengubah transaksi lama.
- [ ] Klik bayar berulang hanya menghasilkan satu transaksi.
- [ ] Transaksi pukul 23.59 dan 00.01 WIB masuk ke hari yang berbeda.
- [ ] Total harian dalam sebulan sama dengan total bulanan; total bulanan setahun sama dengan total tahunan.
- [ ] Void langsung mengurangi omzet laporan.
