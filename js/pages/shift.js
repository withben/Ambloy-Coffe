import { getSupabaseClient, loadPreviewDb, savePreviewDb } from '../supabase.js';
import { getAuthState } from '../auth.js';
import { el, clearNode, formatRupiah, formatDateTimeWIB, showToast } from '../utils.js';

function previewSales(db, since) {
  return db.orders
    .filter((o) => o.method === 'cash' && o.status !== 'void' && o.created_at >= since)
    .reduce((sum, o) => sum + o.total, 0);
}

const sumKas = (items, jenis) => items.filter((k) => k.jenis === jenis).reduce((t, k) => t + k.amount, 0);

async function addKas(shiftId, jenis, amount, reason) {
  const sb = await getSupabaseClient();
  if (sb) {
    const { error } = await sb.rpc('add_kas', { p_shift: shiftId, p_jenis: jenis, p_amount: amount, p_reason: reason });
    if (error) throw error;
    return;
  }
  const db = loadPreviewDb();
  const shift = (db.shifts || []).find((s) => s.id === shiftId && !s.closed_at);
  if (!shift) throw new Error('Shift sudah ditutup.');
  shift.kas = [...(shift.kas || []), { jenis, amount, reason, created_at: new Date().toISOString(), created_by: getAuthState().profile?.name || 'Kasir' }];
  savePreviewDb(db);
}

async function loadShifts() {
  const sb = await getSupabaseClient();
  if (!sb) {
    const db = loadPreviewDb();
    const list = db.shifts || [];
    const open = list.find((s) => !s.closed_at);
    return { list, open, sales: open ? previewSales(db, open.opened_at) : 0, kas: open?.kas || [] };
  }
  const { data, error } = await sb.from('shifts').select('*').order('opened_at', { ascending: false }).limit(11);
  if (error) throw error;
  const open = data.find((s) => !s.closed_at);
  let sales = 0;
  if (open) {
    const res = await sb.rpc('shift_cash_sales', { p_since: open.opened_at });
    if (res.error) throw res.error;
    sales = res.data;
  }
  let kas = [];
  if (open) {
    const res = await sb.from('shift_kas').select('*').eq('shift_id', open.id).order('created_at');
    if (res.error) throw res.error;
    kas = res.data;
  }
  return { list: data, open, sales, kas };
}

async function openShift(amount) {
  const sb = await getSupabaseClient();
  if (sb) {
    const { error } = await sb.rpc('open_shift', { p_opening: amount });
    if (error) throw error;
    return;
  }
  const db = loadPreviewDb();
  db.shifts = db.shifts || [];
  if (db.shifts.some((s) => !s.closed_at)) throw new Error('Masih ada shift terbuka.');
  db.shifts.unshift({ id: Date.now(), opened_at: new Date().toISOString(), opened_by: getAuthState().profile?.name || 'Kasir', opening_cash: amount });
  savePreviewDb(db);
}

async function closeShift(id, counted, note) {
  const sb = await getSupabaseClient();
  if (sb) {
    const { error } = await sb.rpc('close_shift', { p_id: id, p_counted: counted, p_note: note });
    if (error) throw error;
    return;
  }
  const db = loadPreviewDb();
  const shift = (db.shifts || []).find((s) => s.id === id && !s.closed_at);
  if (!shift) throw new Error('Shift sudah ditutup.');
  Object.assign(shift, {
    closed_at: new Date().toISOString(),
    closed_by: getAuthState().profile?.name || 'Kasir',
    cash_sales: previewSales(db, shift.opened_at),
    cash_in: sumKas(shift.kas || [], 'masuk'),
    cash_out: sumKas(shift.kas || [], 'keluar'),
    counted_cash: counted,
    note,
  });
  savePreviewDb(db);
}

const diffText = (diff) => (diff === 0 ? 'Pas' : `${diff > 0 ? 'Lebih' : 'Kurang'} ${formatRupiah(Math.abs(diff))}`);

const row = (label, value) => el('div', { style: 'display:flex;justify-content:space-between;gap:1rem;' }, [
  el('span', {}, label),
  el('strong', { className: 'tabular-nums' }, value),
]);

const panel = (children) => el('div', { className: 'card-panel', style: 'display:flex;flex-direction:column;gap:0.75rem;' }, children);

export async function renderShiftPage(host) {
  const page = el('div', { style: 'max-width:560px;width:100%;margin:0 auto;padding:1.5rem 1rem;display:flex;flex-direction:column;gap:1rem;' });
  clearNode(host);
  host.appendChild(page);
  page.append(el('p', { role: 'status' }, 'Memuat data shift...'));

  let data;
  try {
    data = await loadShifts();
  } catch (err) {
    clearNode(page);
    page.append(
      el('div', { className: 'alert alert-error', role: 'alert' }, `Data shift gagal dimuat: ${err.message}`),
      el('button', { type: 'button', className: 'btn btn-outline', onClick: () => renderShiftPage(host) }, 'Coba Lagi')
    );
    return;
  }

  const { list, open, sales, kas } = data;
  const cashIn = sumKas(kas, 'masuk');
  const cashOut = sumKas(kas, 'keluar');
  const expected = open ? open.opening_cash + sales + cashIn - cashOut : 0;
  const errorBox = el('div', { className: 'alert alert-error', role: 'alert', hidden: true });
  const amountLabel = open ? 'Uang tunai di laci saat dihitung' : 'Modal awal di laci';
  const amount = el('input', { id: 'shift-amount', className: 'input tabular-nums', type: 'number', inputmode: 'numeric', min: '0', step: '1', required: true });
  const note = el('input', { id: 'shift-note', className: 'input', type: 'text', maxlength: '200' });
  const diff = el('div', { style: 'font-weight:700;', 'aria-live': 'polite' });
  if (open) {
    amount.addEventListener('input', () => {
      diff.textContent = amount.value === '' ? '' : `Selisih: ${diffText(Number(amount.value) - expected)}`;
    });
  }
  const button = el('button', { type: 'submit', className: 'btn btn-primary btn-block' }, open ? 'Tutup Shift' : 'Buka Shift');

  const form = el('form', {
    style: 'display:flex;flex-direction:column;gap:0.75rem;',
    onSubmit: async (e) => {
      e.preventDefault();
      const value = Number(amount.value);
      if (amount.value === '' || !Number.isInteger(value) || value < 0) {
        errorBox.textContent = 'Isi jumlah uang dengan angka bulat, minimal 0.';
        errorBox.hidden = false;
        return;
      }
      if (open && !window.confirm(`Tutup shift dengan uang ${formatRupiah(value)} (${diffText(value - expected)})?`)) return;
      button.disabled = true;
      try {
        if (open) await closeShift(open.id, value, note.value.trim() || null);
        else await openShift(value);
        showToast(open ? 'Shift ditutup' : 'Shift dibuka');
        renderShiftPage(host);
      } catch (err) {
        errorBox.textContent = err.message || 'Gagal menyimpan. Coba lagi.';
        errorBox.hidden = false;
        button.disabled = false;
      }
    },
  }, [
    errorBox,
    el('div', { className: 'field' }, [el('label', { className: 'field-label', for: 'shift-amount' }, amountLabel), amount]),
    open ? diff : null,
    open ? el('div', { className: 'field' }, [el('label', { className: 'field-label', for: 'shift-note' }, 'Catatan (opsional)'), note]) : null,
    button,
  ]);

  let kasPanel = null;
  if (open) {
    const jenis = el('select', { id: 'kas-jenis', className: 'input' }, [
      el('option', { value: 'keluar' }, 'Kas keluar'),
      el('option', { value: 'masuk' }, 'Kas masuk'),
    ]);
    const jumlah = el('input', { id: 'kas-jumlah', className: 'input tabular-nums', type: 'number', inputmode: 'numeric', min: '1', step: '1', required: true });
    const alasan = el('input', { id: 'kas-alasan', className: 'input', type: 'text', maxlength: '200', required: true, placeholder: 'Contoh: beli es batu' });
    const kasError = el('div', { className: 'alert alert-error', role: 'alert', hidden: true });
    const simpan = el('button', { type: 'submit', className: 'btn btn-outline btn-block' }, 'Simpan Catatan Kas');
    const field = (label, input) => el('div', { className: 'field' }, [el('label', { className: 'field-label', for: input.id }, label), input]);

    kasPanel = panel([
      el('strong', {}, 'Kas masuk / keluar'),
      el('form', {
        style: 'display:flex;flex-direction:column;gap:0.75rem;',
        onSubmit: async (e) => {
          e.preventDefault();
          const value = Number(jumlah.value);
          if (!Number.isInteger(value) || value <= 0 || !alasan.value.trim()) {
            kasError.textContent = 'Isi jumlah lebih dari 0 dan keterangannya.';
            kasError.hidden = false;
            return;
          }
          simpan.disabled = true;
          try {
            await addKas(open.id, jenis.value, value, alasan.value.trim());
            showToast('Catatan kas disimpan');
            renderShiftPage(host);
          } catch (err) {
            kasError.textContent = err.message || 'Gagal menyimpan. Coba lagi.';
            kasError.hidden = false;
            simpan.disabled = false;
          }
        },
      }, [kasError, field('Jenis', jenis), field('Jumlah', jumlah), field('Keterangan', alasan), simpan]),
      ...kas.map((k) => row(`${k.reason} (${k.created_by})`, `${k.jenis === 'masuk' ? '+' : '-'} ${formatRupiah(k.amount)}`)),
    ]);
  }

  const history = list.filter((s) => s.closed_at).slice(0, 10).map((s) => panel([
    el('strong', {}, `${formatDateTimeWIB(s.opened_at)} sampai ${formatDateTimeWIB(s.closed_at)}`),
    row('Dibuka / ditutup', `${s.opened_by} / ${s.closed_by}`),
    row('Modal awal', formatRupiah(s.opening_cash)),
    row('Penjualan tunai', formatRupiah(s.cash_sales)),
    row('Kas masuk', formatRupiah(s.cash_in || 0)),
    row('Kas keluar', formatRupiah(s.cash_out || 0)),
    row('Uang dihitung', formatRupiah(s.counted_cash)),
    row('Selisih', diffText(s.counted_cash - s.opening_cash - s.cash_sales - (s.cash_in || 0) + (s.cash_out || 0))),
    s.note ? row('Catatan', s.note) : null,
  ]));

  clearNode(page);
  page.append(
    el('h1', { style: 'margin:0;font-size:1.5rem;' }, 'Shift Kasir'),
    panel([
      el('strong', {}, open ? `Shift terbuka sejak ${formatDateTimeWIB(open.opened_at)} oleh ${open.opened_by}` : 'Belum ada shift terbuka'),
      open ? row('Modal awal', formatRupiah(open.opening_cash)) : null,
      open ? row('Penjualan tunai', formatRupiah(sales)) : null,
      open ? row('Kas masuk', formatRupiah(cashIn)) : null,
      open ? row('Kas keluar', formatRupiah(cashOut)) : null,
      open ? row('Seharusnya di laci', formatRupiah(expected)) : null,
      form,
    ]),
    ...(kasPanel ? [kasPanel] : []),
    el('h2', { style: 'margin:0;font-size:1.125rem;' }, 'Riwayat shift'),
    ...(history.length ? history : [el('p', {}, 'Belum ada shift yang ditutup.')])
  );
}
