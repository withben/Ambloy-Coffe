import { QRIS_STATIS } from './config.js';

function crc16(text) {
  let crc = 0xffff;
  for (let i = 0; i < text.length; i++) {
    crc ^= text.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function buildQrisPayload(amount) {
  const value = String(Math.round(amount));
  const body = QRIS_STATIS.slice(0, -8)
    .replace('010211', '010212')
    .replace('5802ID', `54${String(value.length).padStart(2, '0')}${value}5802ID`) + '6304';
  return body + crc16(body);
}

export function buildQrisImage(amount) {
  const qr = window.qrcode(0, 'M');
  qr.addData(buildQrisPayload(amount));
  qr.make();
  const img = document.createElement('img');
  img.src = qr.createDataURL(6, 24);
  img.alt = `Kode QRIS senilai Rp${Math.round(amount).toLocaleString('id-ID')}`;
  img.style.cssText = 'display:block;width:min(100%,280px);margin:0 auto;image-rendering:pixelated;';
  return img;
}
