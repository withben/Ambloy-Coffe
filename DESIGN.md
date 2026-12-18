# Design System: POS Ambloy

Sumber tema: `https://tweakcn.com/themes/cmxpzj4hq000404jthmb2d1ox` (**POS Coffe**)
Design Read: `POS cashier web app` untuk `kasir dan owner coffee shop Ambloy`, dalam gaya `tweakcn POS Coffe tactile counter-workspace`, dial `ENERGY 1 / RHYTHM 2 / MOTION 1`.

## Color Palette (OKLCH, Light Mode)
- **Palette utama (`tweakcn` POS Coffe)**:
  - `--background`: `oklch(1.0000 0 0)` (`#ffffff`)
  - `--foreground`: `oklch(0.2101 0.0318 264.6645)` (`#111827`)
  - `--card`: `oklch(1.0000 0 0)`
  - `--muted`: `oklch(0.9670 0.0029 264.5419)` (`#f3f4f6`)
  - `--muted-foreground`: `oklch(0.4750 0.0234 264.3637)` (kontras >= 4.5:1 di atas `--muted`)
  - `--primary`: `oklch(0.6315 0.0779 50.8378)` (`#b07c5e`, warm coffee caramel)
  - `--primary-ink`: `oklch(0.4550 0.0840 50.8378)` (varian teks/tautan primer di atas putih >= 4.5:1)
  - `--secondary`: `oklch(0.5360 0.0398 196.0280)` (`#527575`, muted teal)
  - `--destructive`: `oklch(0.5350 0.2050 25.3313)` (kontras >= 4.5:1)
  - `--border` / `--input`: `oklch(0.9276 0.0058 264.5313)`
  - `--ring`: `oklch(0.6716 0.1368 48.5130)`

## Typography
- **Sans (`--font-sans`)**: `'Outfit', ui-sans-serif, sans-serif, system-ui`: geometris hangat namun tajam dibaca pada harga dan label kasir.
- **Mono (`--font-mono`)**: `'JetBrains Mono', ui-monospace, monospace`: hanya untuk kode struk, nomor pesanan, dan nominal angka `tabular-nums`.
- **Serif (`--font-serif`)**: `'Merriweather', ui-serif, serif`: opsional untuk tajuk brand/struk cetak.

## Radius & Elevation
- `--radius`: `0.75rem` (kartu & modal), `0.5rem` (tombol & input), `9999px` hanya untuk badge status kecil atau tombol ikon `+` bulat di kartu produk.
- `--shadow-sm` untuk kartu terangkat ringan; `--shadow-xl` hanya untuk modal dialog agar hierarki elevasi jelas.

## Motion
- Easing: `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`.
- Durasi: `120ms–200ms` (under 300ms).
- Button press: `transform: scale(0.97)` pada `:active`.
- Modal masuk: `scale(0.96)` + `opacity: 0` ke `scale(1)` + `opacity: 1` (`transform-origin: center`).
- Tidak ada animasi berulang tanpa henti.
