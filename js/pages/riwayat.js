import { fetchOrdersByDate, fetchOrdersByMonth, voidOrderRpc } from '../supabase.js';
import { getAuthState } from '../auth.js';
import { buildReceiptElement, printOrderReceipt } from '../receipt.js';
import { buildPrinterSettings } from '../printer.js';
import { printA4Report } from '../printReport.js';
import {
  el,
  clearNode,
  formatRupiah,
  formatDateTimeWIB,
  formatTimeWIB,
  todayJakartaYMD,
  monthJakartaYM,
  formatMonthLabelID,
  methodLabel,
  createPrintIcon,
  openModal,
  closeModal,
  showToast,
} from '../utils.js';

function summarizeItemsText(items) {
  if (!Array.isArray(items) || !items.length) return '-';
  return items.map((it) => `${it.qty}x ${it.name}`).join(', ');
}

export function renderRiwayatPage(container) {
  clearNode(container);

  const auth = getAuthState();
  let selectedDate = todayJakartaYMD();
  let printMonth = monthJakartaYM();
  let orders = [];
  let selectedOrderId = null;
  let loading = true;
  let errorMessage = '';

  const page = el('div', { className: 'page-container' });
  container.appendChild(page);

  function printOrdersTableA4(list, periodLabel) {
    const paidOrders = list.filter((o) => o.status === 'paid');
    const voidOrders = list.filter((o) => o.status === 'void');
    const totalPaid = paidOrders.reduce((s, o) => s + Number(o.total || 0), 0);

    printA4Report({
      title: 'Laporan Riwayat Transaksi',
      periodLabel,
      metaLines: ['Format: Kertas A4 · Font Arial'],
      tables: [
        {
          emptyText: 'Belum ada transaksi pada periode ini.',
          columns: [
            { label: 'No' },
            { label: 'Waktu (WIB)' },
            { label: 'Pelanggan' },
            { label: 'Kasir' },
            { label: 'Item Pesanan' },
            { label: 'Metode' },
            { label: 'Status' },
            { label: 'Total', align: 'right' },
          ],
          rows: list.map((o) => [
            `#${o.id}`,
            formatDateTimeWIB(o.created_at),
            o.customer || '-',
            o.cashier_name || 'Kasir',
            summarizeItemsText(o.items),
            methodLabel(o.method),
            o.status === 'void' ? 'Void' : 'Paid',
            formatRupiah(o.total),
          ]),
        },
      ],
      summaryItems: [
        { label: 'Jumlah Transaksi Paid / Void', value: `${paidOrders.length} Paid / ${voidOrders.length} Void` },
        { label: 'Total Omzet (Paid)', value: formatRupiah(totalPaid) },
      ],
    });
  }

  function openPrintMonthModal() {
    if (!auth.isOwner) {
      printOrdersTableA4([...orders].reverse(), `Hari Ini (${selectedDate})`);
      return;
    }

    printMonth = selectedDate ? selectedDate.slice(0, 7) : monthJakartaYM();
    const monthInput = el('input', {
      id: 'riwayat-print-month',
      className: 'input',
      type: 'month',
      required: true,
      value: printMonth,
    });

    const errorBox = el('div', { className: 'alert alert-error', role: 'alert', hidden: true });
    const printBtn = el('button', { type: 'submit', className: 'btn btn-primary' }, 'Cetak PDF (A4)');

    const form = el('form', {
      style: 'display:flex;flex-direction:column;gap:1rem;',
      onSubmit: async (e) => {
        e.preventDefault();
        printMonth = monthInput.value || monthJakartaYM();
        errorBox.hidden = true;
        printBtn.disabled = true;
        printBtn.textContent = 'Menyiapkan PDF...';

        try {
          const monthlyOrders = await fetchOrdersByMonth(printMonth);
          closeModal();
          printOrdersTableA4(monthlyOrders, formatMonthLabelID(printMonth));
        } catch (err) {
          errorBox.textContent = err?.message || 'Gagal menyiapkan data riwayat bulanan.';
          errorBox.hidden = false;
          printBtn.disabled = false;
          printBtn.textContent = 'Cetak PDF (A4)';
        }
      },
    }, [
      el('h2', { style: 'margin:0;font-size:1.2rem;' }, 'Print Riwayat Transaksi Bulanan'),
      el('p', { style: 'margin:0;font-size:0.875rem;color:var(--muted-foreground);' },
        'Pilih bulan transaksi. Hasil cetak diformat sebagai tabel ukuran kertas A4 dengan font Arial (pilih Save as PDF di dialog cetak).'
      ),
      errorBox,
      el('div', { className: 'field' }, [
        el('label', { className: 'field-label', for: 'riwayat-print-month' }, 'Bulan'),
        monthInput,
      ]),
      el('div', { style: 'display:flex;justify-content:flex-end;gap:0.5rem;' }, [
        el('button', { type: 'button', className: 'btn btn-muted', onClick: () => closeModal() }, 'Batal'),
        printBtn,
      ]),
    ]);

    openModal(form, { narrow: true, ariaLabel: 'Print riwayat transaksi bulanan' });
  }

  function openVoidModal(order) {
    const reasonInput = el('textarea', {
      id: 'void-reason-input',
      className: 'textarea',
      rows: '3',
      required: true,
      placeholder: 'Tuliskan alasan pembatalan transaksi...',
    });

    const errorBox = el('div', { className: 'alert alert-error', role: 'alert', hidden: true });
    const submitBtn = el('button', { type: 'submit', className: 'btn btn-danger' }, 'Konfirmasi Void');

    const form = el('form', {
      style: 'display:flex;flex-direction:column;gap:1rem;',
      onSubmit: async (e) => {
        e.preventDefault();
        const reason = reasonInput.value.trim();
        if (!reason) {
          errorBox.textContent = 'Alasan void wajib diisi.';
          errorBox.hidden = false;
          return;
        }
        errorBox.hidden = true;
        submitBtn.disabled = true;
        submitBtn.textContent = 'Memproses...';
        try {
          await voidOrderRpc(order.id, reason);
          closeModal();
          showToast(`Transaksi #${order.id} di-void`);
          await loadOrders();
        } catch (err) {
          errorBox.textContent = err?.message || 'Gagal melakukan void transaksi.';
          errorBox.hidden = false;
          submitBtn.disabled = false;
          submitBtn.textContent = 'Konfirmasi Void';
        }
      },
    }, [
      el('h2', { style: 'margin:0;font-size:1.2rem;' }, `Void Transaksi #${order.id}`),
      el('p', { style: 'margin:0;font-size:0.875rem;color:var(--muted-foreground);' },
        `Total ${formatRupiah(order.total)}. Data transaksi tidak dihapus, hanya ditandai void dan dikeluarkan dari omzet laporan.`
      ),
      errorBox,
      el('div', { className: 'field' }, [
        el('label', { className: 'field-label', for: 'void-reason-input' }, 'Alasan void (wajib)'),
        reasonInput,
      ]),
      el('div', { style: 'display:flex;justify-content:flex-end;gap:0.5rem;' }, [
        el('button', { type: 'button', className: 'btn btn-muted', onClick: () => closeModal() }, 'Batal'),
        submitBtn,
      ]),
    ]);

    openModal(form, { narrow: true, ariaLabel: `Void Transaksi ${order.id}` });
  }

  function renderView() {
    clearNode(page);

    const printBtn = el('button', {
      type: 'button',
      className: 'btn btn-outline',
      disabled: loading,
      onClick: () => openPrintMonthModal(),
    }, [createPrintIcon(18), auth.isOwner ? 'Print PDF' : 'Print Hari Ini (PDF)']);

    const toolbar = auth.isOwner
      ? el('div', { className: 'toolbar-row' }, [
          el('label', { className: 'field-label', for: 'riwayat-date' }, 'Tanggal'),
          el('input', {
            id: 'riwayat-date',
            className: 'input',
            type: 'date',
            style: 'width:auto;',
            value: selectedDate,
            onChange: (e) => {
              selectedDate = e.target.value || todayJakartaYMD();
              loadOrders();
            },
          }),
          printBtn,
        ])
      : el('div', { className: 'toolbar-row' }, [
          el('span', { className: 'badge badge-inactive' }, `Hari ini (${selectedDate})`),
          printBtn,
        ]);

    page.append(
      el('header', { className: 'page-header' }, [
        el('div', {}, [
          el('h1', { className: 'page-title' }, 'Riwayat Transaksi'),
          el('p', { className: 'page-subtitle' },
            auth.isOwner
              ? 'Daftar pesanan berstatus paid atau void per tanggal, atau cetak laporan tabel bulanan PDF (A4).'
              : 'Transaksi hari ini (WIB)'
          ),
        ]),
        toolbar,
      ])
    );

    if (loading) {
      page.append(
        el('p', { className: 'loading-text', role: 'status' }, 'Memuat riwayat transaksi...'),
        el('div', { className: 'order-list' }, Array.from({ length: 4 }, () => el('div', { className: 'skeleton-row' })))
      );
      return;
    }

    if (errorMessage) {
      page.append(
        el('div', { className: 'state-box' }, [
          el('h2', { className: 'state-title' }, 'Gagal memuat riwayat'),
          el('p', { className: 'state-desc' }, errorMessage),
          el('button', { type: 'button', className: 'btn btn-outline', onClick: () => loadOrders() }, 'Coba Lagi'),
        ])
      );
      return;
    }

    if (!orders.length) {
      page.append(
        el('div', { className: 'state-box' }, [
          el('h2', { className: 'state-title' }, 'Belum ada transaksi'),
          el('p', { className: 'state-desc' }, `Tidak ada pesanan yang tercatat pada tanggal ${selectedDate}.`),
        ])
      );
      return;
    }

    if (!orders.some((o) => o.id === selectedOrderId)) {
      selectedOrderId = orders[0].id;
    }
    const activeOrder = orders.find((o) => o.id === selectedOrderId) || orders[0];

    const listBox = el('div', { className: 'order-list', 'aria-label': 'Daftar transaksi' },
      orders.map((o) =>
        el('button', {
          type: 'button',
          className: `order-row-btn${o.id === activeOrder.id ? ' is-selected' : ''}`,
          onClick: () => {
            selectedOrderId = o.id;
            renderView();
            if (window.innerWidth <= 820) {
              const target = page.querySelector('#riwayat-detail-panel');
              if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
          },
        }, [
          el('div', { style: 'display:flex;flex-direction:column;gap:0.15rem;' }, [
            el('div', { style: 'display:flex;align-items:center;gap:0.5rem;' }, [
              el('strong', { className: 'tabular-nums' }, `#${o.id}`),
              el('span', { className: `badge ${o.status === 'void' ? 'badge-void' : 'badge-paid'}` },
                o.status === 'void' ? 'Void' : 'Paid'
              ),
              o.customer ? el('span', { style: 'font-size:0.8125rem;color:var(--muted-foreground);' }, o.customer) : null,
            ]),
            el('span', { style: 'font-size:0.8125rem;color:var(--muted-foreground);' },
              `${formatTimeWIB(o.created_at)} WIB · ${methodLabel(o.method)} · ${o.cashier_name || 'Kasir'}`
            ),
          ]),
          el('strong', { className: 'tabular-nums' }, formatRupiah(o.total)),
        ])
      )
    );

    const detailActions = [
      el('button', {
        type: 'button',
        className: 'btn btn-outline',
        onClick: () => printOrderReceipt(activeOrder),
      }, 'Cetak Struk (58mm)'),
    ];

    if (auth.isOwner && activeOrder.status === 'paid') {
      detailActions.push(
        el('button', {
          type: 'button',
          className: 'btn btn-danger-soft',
          onClick: () => openVoidModal(activeOrder),
        }, 'Void Transaksi')
      );
    }

    const detailPanel = el('section', { id: 'riwayat-detail-panel', className: 'card-panel', style: 'display:flex;flex-direction:column;gap:1rem;' }, [
      el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:0.5rem;' }, [
        el('h2', { style: 'margin:0;font-size:1.125rem;' }, `Detail Pesanan #${activeOrder.id}`),
        el('span', { className: `badge ${activeOrder.status === 'void' ? 'badge-void' : 'badge-paid'}` },
          activeOrder.status === 'void' ? 'Void' : 'Paid'
        ),
      ]),
      activeOrder.status === 'void'
        ? el('div', { className: 'alert alert-error' }, `Alasan void: ${activeOrder.void_reason || '-'}`)
        : null,
      buildReceiptElement(activeOrder),
      buildPrinterSettings(),
      el('div', { style: 'display:flex;flex-wrap:wrap;gap:0.625rem;' }, detailActions),
    ]);

    page.append(el('div', { className: 'split-history' }, [listBox, detailPanel]));
  }

  async function loadOrders() {
    loading = true;
    errorMessage = '';
    renderView();
    try {
      orders = await fetchOrdersByDate(selectedDate);
    } catch (err) {
      errorMessage = err?.message || 'Gagal mengambil data riwayat.';
    } finally {
      loading = false;
      renderView();
    }
  }

  loadOrders();
}
