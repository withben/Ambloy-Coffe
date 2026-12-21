import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { todayJakartaYMD, monthJakartaYM } from './utils.js';

const SUPABASE_CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.1/+esm';
const PREVIEW_STORAGE_KEY = 'ambloy_preview_db_v2';

export function isSupabaseConfigured() {
  return Boolean(SUPABASE_URL && SUPABASE_URL.trim() && SUPABASE_ANON_KEY && SUPABASE_ANON_KEY.trim());
}

/* Ingat saya: pilihan disimpan di localStorage perangkat ini.
   Aktif (default): sesi login disimpan di localStorage dan bertahan setelah
   browser atau aplikasi ditutup. Nonaktif: sesi disimpan di sessionStorage
   dan hilang saat tab atau aplikasi ditutup. */
const REMEMBER_KEY = 'ambloy_remember_v1';
const LAST_EMAIL_KEY = 'ambloy_last_email_v1';

export function getRememberPreference() {
  try {
    return window.localStorage.getItem(REMEMBER_KEY) !== '0';
  } catch {
    return true;
  }
}

export function setRememberPreference(remember) {
  try {
    window.localStorage.setItem(REMEMBER_KEY, remember ? '1' : '0');
  } catch {
    // Abaikan jika storage tidak tersedia (mis. mode privat)
  }
}

export function getLastEmail() {
  try {
    return window.localStorage.getItem(LAST_EMAIL_KEY) || '';
  } catch {
    return '';
  }
}

export function setLastEmail(email) {
  try {
    if (email) window.localStorage.setItem(LAST_EMAIL_KEY, email);
    else window.localStorage.removeItem(LAST_EMAIL_KEY);
  } catch {
    // Abaikan
  }
}

function safeStorage(kind) {
  try {
    return window[kind];
  } catch {
    return null;
  }
}

const authStorage = {
  getItem(key) {
    const local = safeStorage('localStorage');
    const session = safeStorage('sessionStorage');
    return local?.getItem(key) ?? session?.getItem(key) ?? null;
  },
  setItem(key, value) {
    const remember = getRememberPreference();
    const target = safeStorage(remember ? 'localStorage' : 'sessionStorage');
    const other = safeStorage(remember ? 'sessionStorage' : 'localStorage');
    other?.removeItem(key);
    target?.setItem(key, value);
  },
  removeItem(key) {
    safeStorage('localStorage')?.removeItem(key);
    safeStorage('sessionStorage')?.removeItem(key);
  },
};

let clientPromise = null;

export async function getSupabaseClient() {
  if (!isSupabaseConfigured()) return null;
  if (!clientPromise) {
    clientPromise = import(SUPABASE_CDN).then(({ createClient }) =>
      createClient(SUPABASE_URL.trim(), SUPABASE_ANON_KEY.trim(), {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          storage: authStorage,
        },
      })
    );
  }
  return clientPromise;
}

/* =========================================================
   Data Layer Abstraksi (Supabase Production vs Pratinjau Lokal)
   Mode Pratinjau hanya aktif bila js/config.js masih kosong.
   ========================================================= */

function defaultPreviewBahan() {
  return [
    { id: 1, nama: 'Susu', satuan: 'ml', jumlah: 5000, batas_minimum: 2000 },
    { id: 2, nama: 'Biji kopi', satuan: 'gram', jumlah: 1500, batas_minimum: 500 },
    { id: 3, nama: 'Gula aren', satuan: 'ml', jumlah: 1200, batas_minimum: 400 },
  ];
}

function defaultPreviewDb() {
  return {
    products: [
      { id: 1, name: 'Espresso', category: 'Kopi', price: 15000, active: true },
      { id: 2, name: 'Americano', category: 'Kopi', price: 18000, active: true },
      { id: 3, name: 'Caffe Latte', category: 'Kopi', price: 24000, active: true },
      { id: 4, name: 'Cappuccino', category: 'Kopi', price: 24000, active: true },
      { id: 5, name: 'Kopi Susu Ambloy', category: 'Kopi', price: 22000, active: true },
      { id: 6, name: 'Matcha Latte', category: 'Non-Kopi', price: 26000, active: true },
      { id: 7, name: 'Chocolate Signature', category: 'Non-Kopi', price: 25000, active: true },
      { id: 8, name: 'Lemon Tea', category: 'Non-Kopi', price: 16000, active: true },
      { id: 9, name: 'Lychee Tea', category: 'Non-Kopi', price: 20000, active: true },
      { id: 10, name: 'Choco Lava Shake', category: 'Non-Kopi', price: 28000, active: true },
      { id: 11, name: 'Butter Croissant', category: 'Makanan', price: 22000, active: true },
      { id: 12, name: 'Roti Bakar Coklat', category: 'Makanan', price: 20000, active: true },
    ],
    orders: [],
    nextOrderId: 101,
    nextProductId: 13,
    bahan: defaultPreviewBahan(),
    stokMutasi: [],
    nextBahanId: 4,
    nextMutasiId: 1,
  };
}

export function loadPreviewDb() {
  try {
    const raw = window.localStorage.getItem(PREVIEW_STORAGE_KEY);
    if (!raw) {
      const fresh = defaultPreviewDb();
      window.localStorage.setItem(PREVIEW_STORAGE_KEY, JSON.stringify(fresh));
      return fresh;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.bahan)) {
      parsed.bahan = defaultPreviewBahan();
      parsed.nextBahanId = 4;
    }
    if (!Array.isArray(parsed.stokMutasi)) {
      parsed.stokMutasi = [];
      parsed.nextMutasiId = 1;
    }
    return parsed;
  } catch {
    return defaultPreviewDb();
  }
}

export function savePreviewDb(db) {
  window.localStorage.setItem(PREVIEW_STORAGE_KEY, JSON.stringify(db));
}

export async function fetchProducts({ includeInactive = false } = {}) {
  const sb = await getSupabaseClient();
  if (sb) {
    let query = sb.from('products').select('id, name, category, price, active').order('category').order('name');
    if (!includeInactive) {
      query = query.eq('active', true);
    }
    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  }

  const db = loadPreviewDb();
  const list = includeInactive ? db.products : db.products.filter((p) => p.active);
  return [...list].sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
}

export async function saveProduct({ id = null, name, category, price, active }) {
  const sb = await getSupabaseClient();
  if (sb) {
    if (id) {
      const { data, error } = await sb
        .from('products')
        .update({ name, category, price, active })
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      return data;
    }
    const { data, error } = await sb
      .from('products')
      .insert({ name, category, price, active })
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  const db = loadPreviewDb();
  if (id) {
    const idx = db.products.findIndex((p) => p.id === Number(id));
    if (idx === -1) throw new Error('Produk tidak ditemukan.');
    db.products[idx] = { ...db.products[idx], name, category, price: Number(price), active: Boolean(active) };
    savePreviewDb(db);
    return db.products[idx];
  }
  const created = {
    id: db.nextProductId++,
    name,
    category,
    price: Number(price),
    active: Boolean(active),
  };
  db.products.push(created);
  savePreviewDb(db);
  return created;
}

export async function createOrderRpc({ clientRef, customer, method, paid, items }, currentProfile) {
  const sb = await getSupabaseClient();
  if (sb) {
    const { data, error } = await sb.rpc('create_order', {
      p_client_ref: clientRef,
      p_customer: customer || null,
      p_method: method,
      p_paid: paid,
      p_items: items,
    });
    if (error) throw error;
    return data;
  }

  const db = loadPreviewDb();
  const existing = db.orders.find((o) => o.client_ref === clientRef);
  if (existing) return existing;

  let total = 0;
  const resolvedItems = items.map((it) => {
    const prod = db.products.find((p) => p.id === Number(it.product_id) && p.active);
    if (!prod) throw new Error('Produk tidak tersedia atau nonaktif.');
    const qty = Number(it.qty);
    if (!Number.isInteger(qty) || qty <= 0) throw new Error('Jumlah item tidak valid.');
    total += prod.price * qty;
    return {
      product_id: prod.id,
      name: prod.name,
      price: prod.price,
      qty,
      note: it.note ? String(it.note).trim() : null,
    };
  });

  const paidAmount = method === 'cash' ? Number(paid) : total;
  if (paidAmount < total) {
    throw new Error('Uang tunai kurang dari total pembayaran.');
  }

  const order = {
    id: db.nextOrderId++,
    client_ref: clientRef,
    created_at: new Date().toISOString(),
    cashier_id: currentProfile?.id || 'preview',
    cashier_name: currentProfile?.name || 'Kasir Pratinjau',
    customer: customer ? String(customer).trim() : null,
    method,
    total,
    paid: paidAmount,
    status: 'paid',
    void_reason: null,
    items: resolvedItems,
  };
  db.orders.unshift(order);
  savePreviewDb(db);
  return order;
}

export async function fetchOrdersByDate(ymdDate) {
  const targetDate = ymdDate || todayJakartaYMD();
  const sb = await getSupabaseClient();
  if (sb) {
    const startUtc = new Date(`${targetDate}T00:00:00+07:00`).toISOString();
    const endDateObj = new Date(`${targetDate}T00:00:00+07:00`);
    endDateObj.setUTCDate(endDateObj.getUTCDate() + 1);
    const endUtc = endDateObj.toISOString();

    const { data, error } = await sb
      .from('orders')
      .select(`
        id, client_ref, created_at, cashier_id, customer, method, total, paid, status, void_reason,
        profiles:cashier_id ( name ),
        order_items ( id, product_id, name, price, qty, note )
      `)
      .gte('created_at', startUtc)
      .lt('created_at', endUtc)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data || []).map((o) => ({
      ...o,
      cashier_name: o.profiles?.name || 'Kasir',
      items: o.order_items || [],
    }));
  }

  const db = loadPreviewDb();
  return db.orders
    .filter((o) => {
      const ymd = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Jakarta',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date(o.created_at));
      return ymd === targetDate;
    })
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}

function monthRangeJakartaUTC(ym) {
  const targetYM = ym && /^\d{4}-\d{2}$/.test(ym) ? ym : monthJakartaYM();
  const [yr, mo] = targetYM.split('-').map(Number);
  const nextYr = mo === 12 ? yr + 1 : yr;
  const nextMo = mo === 12 ? 1 : mo + 1;
  const startUtc = new Date(`${targetYM}-01T00:00:00+07:00`).toISOString();
  const endUtc = new Date(`${nextYr}-${String(nextMo).padStart(2, '0')}-01T00:00:00+07:00`).toISOString();
  return { targetYM, startUtc, endUtc };
}

function formatJakartaYM(iso) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date(iso));
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}`;
}

export async function fetchOrdersByMonth(ym) {
  const { targetYM, startUtc, endUtc } = monthRangeJakartaUTC(ym);
  const sb = await getSupabaseClient();
  if (sb) {
    const { data, error } = await sb
      .from('orders')
      .select(`
        id, client_ref, created_at, cashier_id, customer, method, total, paid, status, void_reason,
        profiles:cashier_id ( name ),
        order_items ( id, product_id, name, price, qty, note )
      `)
      .gte('created_at', startUtc)
      .lt('created_at', endUtc)
      .order('created_at', { ascending: true });
    if (error) throw error;
    return (data || []).map((o) => ({
      ...o,
      cashier_name: o.profiles?.name || 'Kasir',
      items: o.order_items || [],
    }));
  }

  const db = loadPreviewDb();
  return db.orders
    .filter((o) => formatJakartaYM(o.created_at) === targetYM)
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
}

export async function voidOrderRpc(orderId, reason) {
  const sb = await getSupabaseClient();
  if (sb) {
    const { data, error } = await sb.rpc('void_order', {
      p_id: orderId,
      p_reason: reason,
    });
    if (error) throw error;
    return data;
  }

  const clean = String(reason || '').trim();
  if (!clean) throw new Error('Alasan void wajib diisi.');
  const db = loadPreviewDb();
  const idx = db.orders.findIndex((o) => o.id === Number(orderId) && o.status === 'paid');
  if (idx === -1) throw new Error('Transaksi tidak ditemukan atau sudah void.');
  db.orders[idx].status = 'void';
  db.orders[idx].void_reason = clean;
  savePreviewDb(db);
  return db.orders[idx];
}

export async function fetchReportSummaryRpc(period, dateStr) {
  const sb = await getSupabaseClient();
  if (sb) {
    const { data, error } = await sb.rpc('report_summary', {
      p_period: period,
      p_date: dateStr,
    });
    if (error) throw error;
    return data;
  }

  const db = loadPreviewDb();
  const paidOrders = db.orders.filter((o) => o.status === 'paid');
  const getJakartaParts = (iso) => {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hour12: false,
    }).formatToParts(new Date(iso));
    return Object.fromEntries(parts.map((p) => [p.type, p.value]));
  };

  const targetY = dateStr.slice(0, 4);
  const targetYM = dateStr.slice(0, 7);
  const filtered = paidOrders.filter((o) => {
    const p = getJakartaParts(o.created_at);
    const ymd = `${p.year}-${p.month}-${p.day}`;
    if (period === 'day') return ymd === dateStr;
    if (period === 'month') return `${p.year}-${p.month}` === targetYM;
    return p.year === targetY;
  });

  const omzet = filtered.reduce((s, o) => s + o.total, 0);
  const totalOrders = filtered.length;
  const avgOrder = totalOrders ? Math.round(omzet / totalOrders) : 0;

  const methods = ['cash', 'qris', 'debit'].map((m) => {
    const rows = filtered.filter((o) => o.method === m);
    return { method: m, count: rows.length, total: rows.reduce((s, r) => s + r.total, 0) };
  });

  const prodMap = new Map();
  for (const o of filtered) {
    for (const it of o.items || []) {
      const prev = prodMap.get(it.name) || { name: it.name, qty: 0, revenue: 0 };
      prev.qty += it.qty;
      prev.revenue += it.qty * it.price;
      prodMap.set(it.name, prev);
    }
  }
  const topProducts = [...prodMap.values()]
    .sort((a, b) => b.qty - a.qty || b.revenue - a.revenue)
    .slice(0, 5);

  let series = [];
  if (period === 'day') {
    series = Array.from({ length: 24 }, (_, hr) => {
      const label = `${String(hr).padStart(2, '0')}:00`;
      const rows = filtered.filter((o) => Number(getJakartaParts(o.created_at).hour) === hr);
      return { label, total: rows.reduce((s, r) => s + r.total, 0), count: rows.length };
    });
  } else if (period === 'month') {
    const [yr, mo] = targetYM.split('-').map(Number);
    const daysInMonth = new Date(yr, mo, 0).getDate();
    series = Array.from({ length: daysInMonth }, (_, i) => {
      const d = String(i + 1).padStart(2, '0');
      const full = `${targetYM}-${d}`;
      const rows = filtered.filter((o) => {
        const p = getJakartaParts(o.created_at);
        return `${p.year}-${p.month}-${p.day}` === full;
      });
      return { label: d, date: full, total: rows.reduce((s, r) => s + r.total, 0), count: rows.length };
    });
  } else {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    series = months.map((label, idx) => {
      const mo = String(idx + 1).padStart(2, '0');
      const rows = filtered.filter((o) => {
        const p = getJakartaParts(o.created_at);
        return p.year === targetY && p.month === mo;
      });
      return { label, month: idx + 1, total: rows.reduce((s, r) => s + r.total, 0), count: rows.length };
    });
  }

  return {
    period,
    date: dateStr,
    omzet,
    total_orders: totalOrders,
    avg_order: avgOrder,
    methods,
    top_products: topProducts,
    series,
  };
}

/* =========================================================
   Stok Bahan & Mutasi (Supabase vs Pratinjau Lokal)
   ========================================================= */

export async function fetchStokData() {
  const sb = await getSupabaseClient();
  if (sb) {
    const [bRes, mRes] = await Promise.all([
      sb.from('bahan').select('id, nama, satuan, jumlah, batas_minimum').order('id'),
      sb.from('stok_mutasi')
        .select('id, bahan_id, jenis, jumlah, catatan, dibuat_pada, bahan(nama, satuan)')
        .order('id', { ascending: false })
        .limit(25),
    ]);
    if (bRes.error) throw bRes.error;
    if (mRes.error) throw mRes.error;
    return {
      bahan: bRes.data || [],
      mutasi: mRes.data || [],
    };
  }

  const db = loadPreviewDb();
  const bahanMap = new Map(db.bahan.map((b) => [b.id, b]));
  const mutasi = [...db.stokMutasi]
    .sort((a, b) => b.id - a.id)
    .slice(0, 25)
    .map((m) => {
      const item = bahanMap.get(m.bahan_id);
      return {
        ...m,
        bahan: item ? { nama: item.nama, satuan: item.satuan } : { nama: 'Bahan', satuan: '' },
      };
    });

  return {
    bahan: [...db.bahan].sort((a, b) => a.id - b.id),
    mutasi,
  };
}

export async function fetchStokMutasiByMonth(ym) {
  const { targetYM, startUtc, endUtc } = monthRangeJakartaUTC(ym);
  const sb = await getSupabaseClient();
  if (sb) {
    const [bRes, mRes] = await Promise.all([
      sb.from('bahan').select('id, nama, satuan, jumlah, batas_minimum').order('id'),
      sb.from('stok_mutasi')
        .select('id, bahan_id, jenis, jumlah, catatan, dibuat_pada, bahan(nama, satuan)')
        .gte('dibuat_pada', startUtc)
        .lt('dibuat_pada', endUtc)
        .order('dibuat_pada', { ascending: true }),
    ]);
    if (bRes.error) throw bRes.error;
    if (mRes.error) throw mRes.error;
    return {
      bahan: bRes.data || [],
      mutasi: mRes.data || [],
    };
  }

  const db = loadPreviewDb();
  const bahanMap = new Map(db.bahan.map((b) => [b.id, b]));
  const mutasi = db.stokMutasi
    .filter((m) => formatJakartaYM(m.dibuat_pada) === targetYM)
    .sort((a, b) => new Date(a.dibuat_pada) - new Date(b.dibuat_pada))
    .map((m) => {
      const item = bahanMap.get(m.bahan_id);
      return {
        ...m,
        bahan: item ? { nama: item.nama, satuan: item.satuan } : { nama: 'Bahan', satuan: '' },
      };
    });

  return {
    bahan: [...db.bahan].sort((a, b) => a.id - b.id),
    mutasi,
  };
}

export async function saveBahan({ id = null, nama, satuan, batas_minimum }) {
  const cleanNama = String(nama || '').trim();
  const cleanSatuan = String(satuan || '').trim();
  const minVal = Number(batas_minimum);
  if (!cleanNama || !cleanSatuan || !Number.isFinite(minVal) || minVal < 0) {
    throw new Error('Nama, satuan, dan batas minimum >= 0 wajib diisi.');
  }

  const sb = await getSupabaseClient();
  if (sb) {
    if (id) {
      const { data, error } = await sb
        .from('bahan')
        .update({ nama: cleanNama, satuan: cleanSatuan, batas_minimum: minVal })
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      return data;
    }
    const { data, error } = await sb
      .from('bahan')
      .insert({ nama: cleanNama, satuan: cleanSatuan, jumlah: 0, batas_minimum: minVal })
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  const db = loadPreviewDb();
  const dup = db.bahan.find((b) => b.nama.toLowerCase() === cleanNama.toLowerCase() && b.id !== Number(id));
  if (dup) throw new Error(`Bahan "${cleanNama}" sudah terdaftar.`);

  if (id) {
    const idx = db.bahan.findIndex((b) => b.id === Number(id));
    if (idx === -1) throw new Error('Bahan tidak ditemukan.');
    db.bahan[idx] = { ...db.bahan[idx], nama: cleanNama, satuan: cleanSatuan, batas_minimum: minVal };
    savePreviewDb(db);
    return db.bahan[idx];
  }

  const created = {
    id: db.nextBahanId++,
    nama: cleanNama,
    satuan: cleanSatuan,
    jumlah: 0,
    batas_minimum: minVal,
  };
  db.bahan.push(created);
  savePreviewDb(db);
  return created;
}

export async function createStokMutasi({ bahan_id, jenis, jumlah, catatan }) {
  const bahanId = Number(bahan_id);
  const amount = Number(jumlah);
  if (!Number.isInteger(bahanId) || bahanId <= 0) {
    throw new Error('Pilih bahan terlebih dahulu.');
  }
  if (!['masuk', 'keluar', 'opname'].includes(jenis)) {
    throw new Error('Jenis mutasi tidak valid.');
  }
  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error('Jumlah harus berupa angka >= 0.');
  }

  const cleanNote = String(catatan || '').trim() || null;

  const sb = await getSupabaseClient();
  if (sb) {
    const { data, error } = await sb
      .from('stok_mutasi')
      .insert({ bahan_id: bahanId, jenis, jumlah: amount, catatan: cleanNote })
      .select()
      .single();
    if (error) {
      if (error.code === '23514') {
        throw new Error('Stok tidak cukup. Cek lagi jumlahnya.');
      }
      throw error;
    }
    return data;
  }

  const db = loadPreviewDb();
  const idx = db.bahan.findIndex((b) => b.id === bahanId);
  if (idx === -1) throw new Error('Bahan tidak ditemukan.');

  const current = Number(db.bahan[idx].jumlah);
  let nextQty = current;
  if (jenis === 'masuk') nextQty = current + amount;
  else if (jenis === 'keluar') nextQty = current - amount;
  else nextQty = amount;

  if (nextQty < 0) {
    throw new Error('Stok tidak cukup. Cek lagi jumlahnya.');
  }

  db.bahan[idx].jumlah = nextQty;
  const record = {
    id: db.nextMutasiId++,
    bahan_id: bahanId,
    jenis,
    jumlah: amount,
    catatan: cleanNote,
    dibuat_pada: new Date().toISOString(),
  };
  db.stokMutasi.push(record);
  savePreviewDb(db);
  return record;
}
