// Cetak struk 58 mm: Bluetooth langsung (Chrome Android / Bluefy iOS), Thermer, RawBT, atau dialog browser.
import { el, showToast } from './utils.js';

const KEY = 'ambloy-printer-v2';
const WIDTH = 384; // 48 mm area cetak pada 203 dpi

const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = () => /Android/i.test(navigator.userAgent);

// Layanan BLE yang umum dipakai printer termal mini.
const SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '0000ffe0-0000-1000-8000-00805f9b34fb',
  '6e400001-b5a3-f393-e0a9-e50e24dcca9e',
];
const NEED_BLUEFY = 'Browser ini tidak mendukung Bluetooth. Di iPhone, buka lewat aplikasi Bluefy.';

// Bertahan selama halaman tidak dimuat ulang.
let device = null;
let writer = null;
let printing = false;

const isConnected = () => Boolean(writer && device?.gatt.connected);

/** chooser: boleh menampilkan daftar perangkat (hanya dari ketukan pengguna). */
async function connect(chooser) {
  if (isConnected()) return;
  if (!navigator.bluetooth) throw new Error(NEED_BLUEFY);
  if (!device) {
    // getDevices belum ada di semua browser; kalau ada, tidak perlu memilih ulang.
    const known = await navigator.bluetooth.getDevices?.().catch(() => []);
    device = known?.[0] || null;
  }
  if (!device) {
    if (!chooser) throw new Error('Printer belum terhubung. Tekan Hubungkan printer.');
    device = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: SERVICES });
  }
  try {
    const server = await device.gatt.connect();
    writer = null;
    for (const service of await server.getPrimaryServices()) {
      const chars = await service.getCharacteristics();
      writer = chars.find((c) => c.properties.write || c.properties.writeWithoutResponse);
      if (writer) break;
    }
    if (!writer) throw new Error('Layanan cetak printer tidak ditemukan.');
  } catch (err) {
    device = null; // supaya ketukan berikutnya bisa memilih ulang
    writer = null;
    throw err;
  }
}

async function writeBytes(bytes) {
  for (let i = 0; i < bytes.length; i += 100) {
    const part = bytes.slice(i, i + 100);
    if (writer.properties.write) {
      await writer.writeValue(part);
    } else {
      await writer.writeValueWithoutResponse(part);
      await new Promise((r) => setTimeout(r, 20));
    }
  }
}

export function getPrinterSettings() {
  const method = isIOS() || isAndroid() ? 'bluetooth' : 'browser';
  const defaults = { method, auto: method !== 'browser' };
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return defaults;
  }
}

function save(patch) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...getPrinterSettings(), ...patch }));
  } catch { /* mode privat: pakai bawaan perangkat */ }
}

/** lines: { text, right?, center?, bold?, big?, rule? } */
function drawReceipt(lines) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const font = (l) => `${l.bold ? 700 : 600} ${l.big ? 26 : 20}px 'JetBrains Mono', monospace`;
  const rows = [];

  const wrap = (text, max) => {
    const out = [];
    let cur = '';
    for (let word of String(text).split(/\s+/)) {
      while (ctx.measureText(word).width > max) {
        let n = word.length - 1;
        while (n > 1 && ctx.measureText(word.slice(0, n)).width > max) n -= 1;
        if (cur) out.push(cur);
        out.push(word.slice(0, n));
        cur = '';
        word = word.slice(n);
      }
      const next = cur ? `${cur} ${word}` : word;
      if (cur && ctx.measureText(next).width > max) {
        out.push(cur);
        cur = word;
      } else cur = next;
    }
    out.push(cur);
    return out;
  };

  for (const line of lines) {
    if (line.rule) {
      rows.push({ rule: true, h: 16 });
      continue;
    }
    ctx.font = font(line);
    const rightWidth = line.right ? ctx.measureText(line.right).width : 0;
    wrap(line.text, WIDTH - (line.right ? rightWidth + 12 : 0)).forEach((text, i) => {
      rows.push({ ...line, text, right: i === 0 ? line.right : null, h: line.big ? 34 : 27 });
    });
  }

  canvas.width = WIDTH;
  canvas.height = rows.reduce((sum, r) => sum + r.h, 56); // sisa bawah untuk sobek
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#000';
  ctx.textBaseline = 'top';

  let y = 4;
  for (const r of rows) {
    if (r.rule) {
      for (let x = 0; x < WIDTH; x += 12) ctx.fillRect(x, y + 7, 7, 2);
    } else {
      ctx.font = font(r);
      ctx.textAlign = r.center ? 'center' : 'left';
      ctx.fillText(r.text, r.center ? WIDTH / 2 : 0, y);
      if (r.right) {
        ctx.textAlign = 'right';
        ctx.fillText(r.right, WIDTH, y);
      }
    }
    y += r.h;
  }
  return canvas;
}

/** Bitmap 1-bit, 1 = titik putih. rowPrefix menambah byte filter PNG di tiap baris. */
function toBits(canvas, rowPrefix) {
  const { width, height } = canvas;
  const px = canvas.getContext('2d').getImageData(0, 0, width, height).data;
  const stride = width / 8 + rowPrefix;
  const bits = new Uint8Array(stride * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (px[(y * width + x) * 4] > 160) bits[y * stride + rowPrefix + (x >> 3)] |= 128 >> (x & 7);
    }
  }
  return bits;
}

function base64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
}

/** PNG 1-bit supaya link thermer:// tetap pendek. */
async function toPngDataUrl(canvas) {
  if (!window.CompressionStream) return canvas.toDataURL('image/png');
  const stream = new Blob([toBits(canvas, 1)]).stream().pipeThrough(new CompressionStream('deflate'));
  const data = new Uint8Array(await new Response(stream).arrayBuffer());
  const be = (n) => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255];
  const crc = (arr) => {
    let c = -1;
    for (const b of arr) {
      c ^= b;
      for (let k = 0; k < 8; k += 1) c = c & 1 ? (c >>> 1) ^ 0xEDB88320 : c >>> 1;
    }
    return ~c >>> 0;
  };
  const chunk = (type, body) => {
    const td = [...type].map((ch) => ch.charCodeAt(0)).concat(Array.from(body));
    return [...be(body.length), ...td, ...be(crc(td))];
  };
  const png = new Uint8Array([
    137, 80, 78, 71, 13, 10, 26, 10,
    ...chunk('IHDR', [...be(canvas.width), ...be(canvas.height), 1, 0, 0, 0, 0]),
    ...chunk('IDAT', data),
    ...chunk('IEND', []),
  ]);
  return `data:image/png;base64,${base64(png)}`;
}

/** Perintah ESC/POS: reset, gambar raster (GS v 0) per 200 baris, lalu dorong kertas. */
function toEscPos(canvas) {
  const bits = toBits(canvas, 0);
  const stride = canvas.width / 8;
  const out = [0x1b, 0x40];
  for (let y = 0; y < canvas.height; y += 200) {
    const h = Math.min(200, canvas.height - y);
    out.push(0x1d, 0x76, 0x30, 0, stride, 0, h & 255, h >> 8);
    for (let i = y * stride; i < (y + h) * stride; i += 1) out.push(~bits[i] & 255);
  }
  out.push(0x1b, 0x64, 3);
  return new Uint8Array(out);
}

/** Kirim struk ke aplikasi printer. Mengembalikan false kalau metode = browser. */
export async function sendToPrinterApp(lines, { auto = false } = {}) {
  const { method } = getPrinterSettings();
  if (method === 'browser') return false;
  if (method === 'bluetooth') {
    if (printing) return true;
    printing = true;
    try {
      await connect(!auto);
      await document.fonts?.load("600 20px 'JetBrains Mono'").catch(() => {});
      await document.fonts?.load("700 20px 'JetBrains Mono'").catch(() => {});
      await writeBytes(toEscPos(drawReceipt(lines)));
    } catch (err) {
      // NotFoundError = daftar perangkat ditutup pengguna.
      if (err.name !== 'NotFoundError') showToast(err.message || 'Gagal mencetak. Cek printer lalu coba lagi.');
    } finally {
      printing = false;
    }
    return true;
  }
  // Muat font dulu supaya ukuran teks saat diukur sama dengan saat digambar.
  await Promise.all([600, 700].map((w) => document.fonts?.load(`${w} 20px 'JetBrains Mono'`).catch(() => {})));
  const canvas = drawReceipt(lines);
  if (method === 'thermer') {
    const url = await toPngDataUrl(canvas);
    // Satu entri gambar: tata letak tidak berubah dan muat di batas paket gratis.
    const entries = { 0: { type: 1, path: url, content: url, align: 1 } };
    window.location.href = `thermer://?data=${encodeURIComponent(JSON.stringify(entries))}`;
  } else {
    window.location.href = `intent:base64,${base64(toEscPos(canvas))}#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;end;`;
  }
  return true;
}

export function buildPrinterSettings() {
  const { method, auto } = getPrinterSettings();
  const select = el('select', {
    id: 'printer-method',
    className: 'input',
    onChange: (e) => save({ method: e.target.value }),
  }, [
    ['bluetooth', 'Bluetooth langsung'],
    ['thermer', 'Thermer (iPhone / iPad)'],
    ['rawbt', 'RawBT (tablet Android)'],
    ['browser', 'Dialog cetak browser'],
  ].map(([value, label]) => el('option', { value, selected: value === method }, label)));

  const status = el('p', { className: 'printer-status', role: 'status' });
  const connectBtn = el('button', { type: 'button', className: 'btn btn-muted' }, 'Hubungkan printer');
  const refresh = () => {
    const direct = getPrinterSettings().method === 'bluetooth';
    connectBtn.hidden = !direct || !navigator.bluetooth || isConnected();
    status.hidden = !direct;
    status.textContent = !navigator.bluetooth ? NEED_BLUEFY
      : isConnected() ? `Terhubung: ${device.name || 'printer'}` : 'Printer belum terhubung.';
  };
  connectBtn.addEventListener('click', async () => {
    connectBtn.disabled = true;
    status.textContent = 'Menghubungkan...';
    try {
      await connect(true);
      refresh();
    } catch (err) {
      refresh();
      if (err.name !== 'NotFoundError') status.textContent = err.message;
    } finally {
      connectBtn.disabled = false;
    }
  });
  select.addEventListener('change', refresh);
  refresh();

  return el('div', { className: 'printer-settings' }, [
    el('div', { className: 'field' }, [
      el('label', { className: 'field-label', for: 'printer-method' }, 'Cetak lewat'),
      select,
    ]),
    status,
    connectBtn,
    el('label', { className: 'printer-auto' }, [
      el('input', { type: 'checkbox', checked: auto, onChange: (e) => save({ auto: e.target.checked }) }),
      'Cetak otomatis setelah bayar',
    ]),
  ]);
}
