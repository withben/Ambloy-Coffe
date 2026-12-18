import { STORE_NAME } from './config.js';
import { el, clearNode, formatDateTimeWIB } from './utils.js';

let afterPrintBound = false;

function ensurePageSizeStyle(cssRule) {
  let styleEl = document.getElementById('print-page-style');
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'print-page-style';
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = cssRule;
}

function bindAfterPrint() {
  if (afterPrintBound) return;
  afterPrintBound = true;
  window.addEventListener('afterprint', () => {
    document.body.classList.remove('printing-receipt', 'printing-a4');
  });
}

export function triggerReceiptPrint() {
  bindAfterPrint();
  ensurePageSizeStyle('@media print { @page { size: 58mm auto; margin: 2mm; } }');
  document.body.classList.remove('printing-a4');
  document.body.classList.add('printing-receipt');
  window.print();
}

/**
 * Cetak laporan tabel ke PDF ukuran kertas A4 dengan font Arial.
 */
export function printA4Report({ title, periodLabel, metaLines = [], tables = [], summaryItems = [] }) {
  const host = document.getElementById('print-a4');
  if (!host) return;

  bindAfterPrint();
  ensurePageSizeStyle('@media print { @page { size: A4 portrait; margin: 12mm; } }');
  document.body.classList.remove('printing-receipt');
  document.body.classList.add('printing-a4');

  clearNode(host);

  const header = el('header', { className: 'a4-header' }, [
    el('div', {}, [
      el('div', { className: 'a4-store' }, `Coffee Shop ${STORE_NAME}`),
      el('h1', { className: 'a4-title' }, title),
      el('p', { className: 'a4-subtitle' }, `Periode: ${periodLabel}`),
    ]),
    el('div', { className: 'a4-meta' }, [
      el('div', {}, `Dicetak: ${formatDateTimeWIB(new Date().toISOString())} WIB`),
      ...metaLines.map((line) => el('div', {}, line)),
    ]),
  ]);

  const tableBlocks = tables.map((tbl) => {
    const thead = el('thead', {},
      el('tr', {},
        tbl.columns.map((col) =>
          el('th', { className: col.align === 'right' ? 'num' : '' }, col.label)
        )
      )
    );

    const bodyRows = tbl.rows.length
      ? tbl.rows.map((row) =>
          el('tr', {},
            row.map((cell, idx) => {
              const col = tbl.columns[idx] || {};
              return el('td', { className: col.align === 'right' ? 'num' : '' }, cell ?? '-');
            })
          )
        )
      : [
          el('tr', {}, [
            el('td', { colspan: String(tbl.columns.length), style: 'text-align:center;color:#555555;' }, tbl.emptyText || 'Tidak ada data pada periode ini.'),
          ]),
        ];

    return el('section', { className: 'a4-section' }, [
      tbl.heading ? el('h2', { className: 'a4-section-title' }, tbl.heading) : null,
      el('table', { className: 'a4-table' }, [
        thead,
        el('tbody', {}, bodyRows),
      ]),
    ]);
  });

  const summaryBlock = summaryItems.length
    ? el('section', { className: 'a4-summary' },
        summaryItems.map((it) =>
          el('div', { className: 'a4-summary-row' }, [
            el('span', {}, it.label),
            el('strong', {}, it.value),
          ])
        )
      )
    : null;

  host.append(el('div', { className: 'a4-report' }, [header, ...tableBlocks, summaryBlock]));

  window.requestAnimationFrame(() => {
    window.print();
  });
}
