import { STORE_TIMEZONE } from './config.js';

const rupFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 0,
});

export function formatRupiah(amount) {
  const num = Number.isFinite(Number(amount)) ? Math.round(Number(amount)) : 0;
  const prefix = num < 0 ? '-Rp' : 'Rp';
  return `${prefix}${rupFormatter.format(Math.abs(num))}`;
}

export function formatDateTimeWIB(isoString) {
  if (!isoString) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: STORE_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(isoString));
}

export function formatTimeWIB(isoString) {
  if (!isoString) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: STORE_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(isoString));
}

export function todayJakartaYMD() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: STORE_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

export function monthJakartaYM() {
  return todayJakartaYMD().slice(0, 7);
}

export function yearJakartaY() {
  return todayJakartaYMD().slice(0, 4);
}

export function formatMonthLabelID(ym) {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym || '-';
  const dt = new Date(`${ym}-01T12:00:00+07:00`);
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: STORE_TIMEZONE,
    month: 'long',
    year: 'numeric',
  }).format(dt);
}

export function methodLabel(method) {
  if (method === 'cash') return 'Tunai';
  if (method === 'qris') return 'QRIS';
  if (method === 'debit') return 'Debit';
  return method || '-';
}

/**
 * Helper DOM aman: teks selalu di-assign via textContent, tidak pernah innerHTML.
 */
export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, val] of Object.entries(attrs)) {
    if (val === null || val === undefined || val === false) continue;
    if (key === 'className') {
      node.className = val;
    } else if (key === 'dataset') {
      for (const [dk, dv] of Object.entries(val)) {
        node.dataset[dk] = dv;
      }
    } else if (key.startsWith('on') && typeof val === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), val);
    } else if (key === 'disabled' || key === 'checked' || key === 'selected' || key === 'required' || key === 'hidden') {
      if (val) node[key] = true;
    } else {
      node.setAttribute(key, String(val));
    }
  }
  const list = Array.isArray(children) ? children : [children];
  for (const child of list) {
    if (child === null || child === undefined || child === false) continue;
    if (typeof child === 'string' || typeof child === 'number') {
      node.appendChild(document.createTextNode(String(child)));
    } else {
      node.appendChild(child);
    }
  }
  return node;
}

export function clearNode(node) {
  while (node.firstChild) {
    node.removeChild(node.firstChild);
  }
}

export function showToast(message) {
  const region = document.getElementById('toast-region');
  if (!region) return;
  const item = el('div', { className: 'toast-item' }, message);
  region.appendChild(item);
  window.setTimeout(() => {
    item.remove();
  }, 3200);
}

export function normalizeCategory(category) {
  const raw = String(category || '').trim().toLowerCase();
  if (!raw) return 'Non-Kopi';
  if (raw.includes('kopi') && !raw.includes('non')) return 'Kopi';
  if (raw === 'coffee') return 'Kopi';
  if (raw.includes('snack')) return 'Snack';
  if (
    raw.includes('makan') ||
    raw.includes('pastry') ||
    raw.includes('roti') ||
    raw.includes('food') ||
    raw.includes('kue')
  ) {
    return 'Makanan';
  }
  return 'Non-Kopi';
}

const SIZE_SUFFIX = /^(.*?)\s*\((M|XL)\)\s*$/i;
const SIZE_ORDER = { M: 0, XL: 1 };

/**
 * Menggabungkan produk berukuran ("Americano (M)" dan "Americano (XL)") menjadi
 * satu entri menu supaya katalog tidak panjang. Produk tanpa ukuran jadi entri
 * dengan satu varian. `price` entri adalah harga ukuran terkecil (harga normal).
 */
export function groupProductsBySize(products) {
  const entries = new Map();
  for (const p of products) {
    const match = SIZE_SUFFIX.exec(p.name);
    const baseName = match ? match[1].trim() : p.name;
    const label = match ? match[2].toUpperCase() : null;
    const key = match ? `${normalizeCategory(p.category)}::${baseName.toLowerCase()}` : `id::${p.id}`;
    if (!entries.has(key)) {
      entries.set(key, { key, name: baseName, category: p.category, variants: [] });
    }
    entries.get(key).variants.push({ label, product: p });
  }
  const list = [...entries.values()];
  for (const entry of list) {
    entry.variants.sort(
      (a, b) => (SIZE_ORDER[a.label] ?? 9) - (SIZE_ORDER[b.label] ?? 9) || a.product.price - b.product.price
    );
    entry.price = entry.variants[0].product.price;
    entry.hasSizes = entry.variants.length > 1;
  }
  return list;
}

export function menuImageSlug(name) {
  return String(name || '')
    .replace(SIZE_SUFFIX, '$1')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Foto menu dari assets/menu/<nama-menu>.webp (ukuran M/XL memakai foto yang sama).
 * Menu tanpa foto, atau foto yang gagal dimuat, memakai ilustrasi kategori.
 */
export function createProductImage(name, category, size = 64) {
  const slug = menuImageSlug(name);
  if (!slug) return createCategoryIllustration(category, size);
  const img = document.createElement('img');
  img.className = 'menu-photo';
  img.src = `./assets/menu/${slug}.webp`;
  img.alt = '';
  img.width = size;
  img.height = size;
  img.decoding = 'async';
  img.loading = 'lazy';
  img.addEventListener('error', () => {
    img.replaceWith(createCategoryIllustration(category, size));
  }, { once: true });
  return img;
}

export function createCartIcon(size = 20) {
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('aria-hidden', 'true');

  const add = (tag, attrs) => {
    const node = document.createElementNS(svgNS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    svg.appendChild(node);
  };

  add('path', {
    d: 'M3 4H5.4L7.6 14.4C7.8 15.3 8.6 16 9.5 16H17.6C18.5 16 19.3 15.4 19.5 14.5L21 7.5H6.2',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  });
  add('circle', { cx: '9.5', cy: '19.5', r: '1.5', fill: 'currentColor' });
  add('circle', { cx: '17.5', cy: '19.5', r: '1.5', fill: 'currentColor' });
  return svg;
}

export function createMenuIcon(size = 18) {
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('aria-hidden', 'true');

  const path = document.createElementNS(svgNS, 'path');
  path.setAttribute('d', 'M4 7H20M4 12H20M4 17H20');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '2.1');
  path.setAttribute('stroke-linecap', 'round');
  svg.appendChild(path);
  return svg;
}

export function createNoteIcon(size = 18) {
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('aria-hidden', 'true');

  const add = (tag, attrs) => {
    const node = document.createElementNS(svgNS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    svg.appendChild(node);
  };

  add('path', {
    d: 'M12 20H21M16.5 3.5C17.3 2.7 18.7 2.7 19.5 3.5C20.3 4.3 20.3 5.7 19.5 6.5L7 19L3 20L4 16L16.5 3.5Z',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  });
  return svg;
}

export function createPrintIcon(size = 18) {
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('aria-hidden', 'true');

  const add = (tag, attrs) => {
    const node = document.createElementNS(svgNS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    svg.appendChild(node);
  };

  add('path', {
    d: 'M6 9V4H18V9M6 18H4C2.9 18 2 17.1 2 16V11C2 9.9 2.9 9 4 9H20C21.1 9 22 9.9 22 11V16C22 17.1 21.1 18 20 18H18',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  });
  add('rect', {
    x: '6',
    y: '14',
    width: '12',
    height: '6',
    rx: '1',
    stroke: 'currentColor',
    'stroke-width': '2',
  });
  return svg;
}

/**
 * Ilustrasi vektor khusus kategori coffee shop (tanpa URL gambar eksternal yang bisa rusak).
 */
export function createCategoryIllustration(category, size = 56) {
  const cat = String(category || '').toLowerCase();
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('aria-hidden', 'true');

  const add = (tag, attrs) => {
    const p = document.createElementNS(svgNS, tag);
    for (const [k, v] of Object.entries(attrs)) p.setAttribute(k, v);
    svg.appendChild(p);
  };

  if (cat.includes('pastry') || cat.includes('snack') || cat.includes('roti') || cat.includes('makanan')) {
    add('path', {
      d: 'M14 40C14 29 22 21 32 21C42 21 50 29 50 40C50 43.3 47.3 46 44 46H20C16.7 46 14 43.3 14 40Z',
      fill: 'currentColor',
      'fill-opacity': '0.16',
      stroke: 'currentColor',
      'stroke-width': '2.4',
      'stroke-linejoin': 'round',
    });
    add('path', {
      d: 'M24 23C25.5 29 25.5 37 24 45M32 21V45M40 23C38.5 29 38.5 37 40 45',
      stroke: 'currentColor',
      'stroke-width': '2',
      'stroke-linecap': 'round',
    });
  } else if (cat.includes('shake') || cat.includes('frappe') || cat.includes('es') || cat.includes('non')) {
    add('path', {
      d: 'M21 24H43L40 52H24L21 24Z',
      fill: 'currentColor',
      'fill-opacity': '0.14',
      stroke: 'currentColor',
      'stroke-width': '2.4',
      'stroke-linejoin': 'round',
    });
    add('path', {
      d: 'M19 24C19 17.5 24.8 13 32 13C39.2 13 45 17.5 45 24H19Z',
      stroke: 'currentColor',
      'stroke-width': '2.4',
      'stroke-linejoin': 'round',
    });
    add('path', {
      d: 'M36 8L33 24',
      stroke: 'currentColor',
      'stroke-width': '2.4',
      'stroke-linecap': 'round',
    });
  } else if (cat.includes('teh') || cat.includes('tea')) {
    add('path', {
      d: 'M18 24H42V39C42 45.6 36.6 51 30 51C23.4 51 18 45.6 18 39V24Z',
      fill: 'currentColor',
      'fill-opacity': '0.14',
      stroke: 'currentColor',
      'stroke-width': '2.4',
      'stroke-linejoin': 'round',
    });
    add('path', {
      d: 'M42 27H46C48.8 27 51 29.2 51 32C51 34.8 48.8 37 46 37H42',
      stroke: 'currentColor',
      'stroke-width': '2.4',
      'stroke-linecap': 'round',
    });
    add('path', {
      d: 'M28 16C28 13 32 11 32 8M35 17C35 14 38 12.5 38 10',
      stroke: 'currentColor',
      'stroke-width': '2',
      'stroke-linecap': 'round',
    });
  } else {
    add('path', {
      d: 'M17 24H42V38C42 45.2 36.2 51 29 51H30C22.8 51 17 45.2 17 38V24Z',
      fill: 'currentColor',
      'fill-opacity': '0.16',
      stroke: 'currentColor',
      'stroke-width': '2.4',
      'stroke-linejoin': 'round',
    });
    add('path', {
      d: 'M42 27H45.5C48.5 27 51 29.5 51 32.5C51 35.5 48.5 38 45.5 38H42',
      stroke: 'currentColor',
      'stroke-width': '2.4',
      'stroke-linecap': 'round',
    });
    add('path', {
      d: 'M14 54H46',
      stroke: 'currentColor',
      'stroke-width': '2.4',
      'stroke-linecap': 'round',
    });
    add('path', {
      d: 'M26 17C26 14 29 12.5 29 10M33 17C33 14 36 12.5 36 10',
      stroke: 'currentColor',
      'stroke-width': '2',
      'stroke-linecap': 'round',
    });
  }
  return svg;
}

let activeModalTrigger = null;
let keydownBound = false;

export function closeModal() {
  const root = document.getElementById('modal-root');
  if (!root || root.hidden) return;
  root.hidden = true;
  clearNode(root);
  if (activeModalTrigger && typeof activeModalTrigger.focus === 'function') {
    activeModalTrigger.focus();
  }
  activeModalTrigger = null;
}

export function openModal(contentNode, { narrow = false, ariaLabel = 'Dialog' } = {}) {
  const root = document.getElementById('modal-root');
  if (!root) return;
  activeModalTrigger = document.activeElement;
  clearNode(root);

  const dialog = el('div', {
    className: `modal-dialog${narrow ? ' modal-narrow' : ''}`,
    role: 'dialog',
    'aria-modal': 'true',
    'aria-label': ariaLabel,
    tabindex: '-1',
  }, contentNode);

  root.appendChild(dialog);
  root.hidden = false;

  if (!keydownBound) {
    keydownBound = true;
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !root.hidden) {
        e.preventDefault();
        closeModal();
      }
    });
    root.addEventListener('click', (e) => {
      if (e.target === root) closeModal();
    });
  }

  const firstFocusable = dialog.querySelector('input, select, textarea, button:not(:disabled)');
  window.requestAnimationFrame(() => {
    if (firstFocusable) firstFocusable.focus();
    else dialog.focus();
  });
}

export function generateUuidV4() {
  if (window.crypto && typeof window.crypto.randomUUID === 'function') {
    return window.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
