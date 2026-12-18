import { STORE_NAME } from './config.js';
import { triggerReceiptPrint } from './printReport.js';
import { el, clearNode, formatRupiah, formatDateTimeWIB, methodLabel } from './utils.js';

export function buildReceiptElement(order) {
  const change = Math.max(0, (order.paid || 0) - (order.total || 0));

  const itemRows = (order.items || []).map((it) => {
    const children = [
      el('div', { className: 'receipt-row' }, [
        el('span', {}, `${it.qty}x ${it.name}`),
        el('span', { className: 'tabular-nums' }, formatRupiah(it.price * it.qty)),
      ]),
    ];
    if (it.note) {
      children.push(el('div', { style: 'font-size:0.75rem;color:#555;padding-left:0.5rem;' }, `Catatan: ${it.note}`));
    }
    return el('div', { style: 'margin-bottom:0.25rem;' }, children);
  });

  return el('div', { className: 'receipt-paper' }, [
    el('div', { className: 'receipt-center' }, [
      el('div', { style: 'font-weight:700;font-size:1rem;' }, `Coffee Shop ${STORE_NAME}`),
      el('div', {}, `No. #${order.id}`),
      el('div', {}, formatDateTimeWIB(order.created_at)),
    ]),
    el('hr', { className: 'receipt-hr' }),
    el('div', { className: 'receipt-row' }, [
      el('span', {}, 'Kasir'),
      el('span', {}, order.cashier_name || 'Kasir'),
    ]),
    order.customer
      ? el('div', { className: 'receipt-row' }, [
          el('span', {}, 'Pelanggan'),
          el('span', {}, order.customer),
        ])
      : null,
    order.status === 'void'
      ? el('div', { style: 'margin-top:0.25rem;font-weight:700;' }, `STATUS: VOID (${order.void_reason || '-'})`)
      : null,
    el('hr', { className: 'receipt-hr' }),
    el('div', {}, itemRows),
    el('hr', { className: 'receipt-hr' }),
    el('div', { className: 'receipt-row', style: 'font-weight:700;' }, [
      el('span', {}, 'TOTAL'),
      el('span', { className: 'tabular-nums' }, formatRupiah(order.total)),
    ]),
    el('div', { className: 'receipt-row' }, [
      el('span', {}, `Bayar (${methodLabel(order.method)})`),
      el('span', { className: 'tabular-nums' }, formatRupiah(order.paid)),
    ]),
    order.method === 'cash'
      ? el('div', { className: 'receipt-row' }, [
          el('span', {}, 'Kembalian'),
          el('span', { className: 'tabular-nums' }, formatRupiah(change)),
        ])
      : null,
    el('hr', { className: 'receipt-hr' }),
    el('div', { className: 'receipt-center' }, 'Terima kasih telah berkunjung!'),
  ]);
}

export function printOrderReceipt(order) {
  const host = document.getElementById('print-receipt');
  if (!host) return;
  clearNode(host);
  host.appendChild(buildReceiptElement(order));
  triggerReceiptPrint();
}
