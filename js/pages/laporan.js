import { fetchReportSummaryRpc } from '../supabase.js';
import {
  el,
  clearNode,
  formatRupiah,
  todayJakartaYMD,
  monthJakartaYM,
  yearJakartaY,
  methodLabel,
  showToast,
} from '../utils.js';

export function renderLaporanPage(container) {
  clearNode(container);

  let period = 'day';
  let dayVal = todayJakartaYMD();
  let monthVal = monthJakartaYM();
  let yearVal = yearJakartaY();
  let report = null;
  let loading = true;
  let errorMessage = '';
  let chartInstance = null;

  const page = el('div', { className: 'page-container' });
  container.appendChild(page);

  function getSelectedDateParam() {
    if (period === 'day') return dayVal;
    if (period === 'month') return `${monthVal}-01`;
    return `${yearVal}-01-01`;
  }

  function exportCsv() {
    if (!report) return;
    const escapeCell = (v) => {
      const s = String(v ?? '');
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };

    const lines = [
      ['Laporan POS Ambloy', period.toUpperCase(), getSelectedDateParam()],
      [],
      ['Ringkasan', 'Nilai'],
      ['Omzet (Paid)', report.omzet],
      ['Jumlah Transaksi', report.total_orders],
      ['Rata-rata Transaksi', report.avg_order],
      [],
      ['Metode Bayar', 'Transaksi', 'Total'],
      ...(report.methods || []).map((m) => [methodLabel(m.method), m.count, m.total]),
      [],
      ['5 Produk Terlaris', 'Qty Terjual', 'Pendapatan'],
      ...(report.top_products || []).map((p) => [p.name, p.qty, p.revenue]),
      [],
      ['Rincian Periode', 'Transaksi', 'Omzet'],
      ...(report.series || []).map((s) => [s.label, s.count, s.total]),
    ];

    const csvText = '\uFEFF' + lines.map((row) => row.map(escapeCell).join(',')).join('\n');
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `laporan-ambloy-${period}-${getSelectedDateParam()}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast('File CSV laporan berhasil diunduh');
  }

  function renderChart(canvas) {
    if (chartInstance) {
      chartInstance.destroy();
      chartInstance = null;
    }
    if (!window.Chart || !report) return;

    const styles = getComputedStyle(document.documentElement);
    const barColor = styles.getPropertyValue('--chart-2').trim() || '#d97745';
    const textColor = styles.getPropertyValue('--muted-foreground').trim() || '#666666';
    const gridColor = styles.getPropertyValue('--border').trim() || '#e5e7eb';

    chartInstance = new window.Chart(canvas, {
      type: 'bar',
      data: {
        labels: (report.series || []).map((s) => s.label),
        datasets: [
          {
            label: 'Omzet (Rp)',
            data: (report.series || []).map((s) => s.total),
            backgroundColor: barColor,
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => ` ${formatRupiah(ctx.parsed.y)}`,
            },
          },
        },
        scales: {
          x: {
            ticks: { color: textColor, maxRotation: 0, autoSkip: true },
            grid: { display: false },
          },
          y: {
            beginAtZero: true,
            ticks: {
              color: textColor,
              callback: (v) => formatRupiah(v),
            },
            grid: { color: gridColor },
          },
        },
      },
    });
  }

  function renderView() {
    if (chartInstance) {
      chartInstance.destroy();
      chartInstance = null;
    }
    clearNode(page);

    const periodTabs = el('div', { className: 'toolbar-row', role: 'tablist', 'aria-label': 'Periode laporan' },
      [
        { id: 'day', label: 'Harian' },
        { id: 'month', label: 'Bulanan' },
        { id: 'year', label: 'Tahunan' },
      ].map((t) =>
        el('button', {
          type: 'button',
          role: 'tab',
          'aria-selected': period === t.id ? 'true' : 'false',
          className: `cat-tab${period === t.id ? ' is-active' : ''}`,
          onClick: () => {
            period = t.id;
            loadReport();
          },
        }, t.label)
      )
    );

    let filterInput;
    if (period === 'day') {
      filterInput = el('input', {
        id: 'report-filter-input',
        className: 'input',
        type: 'date',
        style: 'width:auto;',
        value: dayVal,
        'aria-label': 'Pilih tanggal laporan',
        onChange: (e) => {
          dayVal = e.target.value || todayJakartaYMD();
          loadReport();
        },
      });
    } else if (period === 'month') {
      filterInput = el('input', {
        id: 'report-filter-input',
        className: 'input',
        type: 'month',
        style: 'width:auto;',
        value: monthVal,
        'aria-label': 'Pilih bulan laporan',
        onChange: (e) => {
          monthVal = e.target.value || monthJakartaYM();
          loadReport();
        },
      });
    } else {
      filterInput = el('input', {
        id: 'report-filter-input',
        className: 'input tabular-nums',
        type: 'number',
        min: '2020',
        max: '2099',
        style: 'width:110px;',
        value: yearVal,
        'aria-label': 'Pilih tahun laporan',
        onChange: (e) => {
          yearVal = e.target.value || yearJakartaY();
          loadReport();
        },
      });
    }

    page.append(
      el('header', { className: 'page-header' }, [
        el('div', {}, [
          el('h1', { className: 'page-title' }, 'Laporan Penjualan'),
          el('p', { className: 'page-subtitle' }, 'Hanya menghitung transaksi berstatus paid (WIB)'),
        ]),
        el('div', { className: 'toolbar-row' }, [
          periodTabs,
          filterInput,
          el('button', {
            type: 'button',
            className: 'btn btn-outline',
            disabled: !report || loading,
            onClick: () => exportCsv(),
          }, 'Export CSV'),
        ]),
      ])
    );

    if (loading) {
      page.append(
        el('p', { className: 'loading-text', role: 'status' }, 'Menghitung laporan penjualan...'),
        el('div', { className: 'stats-row' }, Array.from({ length: 3 }, () => el('div', { className: 'skeleton-row', style: 'height:96px;' })))
      );
      return;
    }

    if (errorMessage) {
      page.append(
        el('div', { className: 'state-box' }, [
          el('h2', { className: 'state-title' }, 'Gagal memuat laporan'),
          el('p', { className: 'state-desc' }, errorMessage),
          el('button', { type: 'button', className: 'btn btn-outline', onClick: () => loadReport() }, 'Coba Lagi'),
        ])
      );
      return;
    }

    const stats = el('section', { className: 'stats-row', 'aria-label': 'Ringkasan omzet' }, [
      el('div', { className: 'stat-card' }, [
        el('span', { className: 'stat-label' }, 'Total Omzet'),
        el('strong', { className: 'stat-value' }, formatRupiah(report.omzet)),
      ]),
      el('div', { className: 'stat-card' }, [
        el('span', { className: 'stat-label' }, 'Jumlah Transaksi'),
        el('strong', { className: 'stat-value' }, String(report.total_orders)),
      ]),
      el('div', { className: 'stat-card' }, [
        el('span', { className: 'stat-label' }, 'Rata-rata per Transaksi'),
        el('strong', { className: 'stat-value' }, formatRupiah(report.avg_order)),
      ]),
    ]);

    const chartQuestion =
      period === 'day'
        ? 'Omzet per jam pada tanggal terpilih'
        : period === 'month'
          ? 'Omzet harian pada bulan terpilih'
          : 'Omzet bulanan pada tahun terpilih';

    const canvas = el('canvas', { 'aria-label': chartQuestion });

    const methodsRows = (report.methods || []).map((m) =>
      el('tr', {}, [
        el('td', {}, methodLabel(m.method)),
        el('td', { className: 'num' }, String(m.count)),
        el('td', { className: 'num' }, formatRupiah(m.total)),
      ])
    );

    const topProductRows = (report.top_products || []).length
      ? report.top_products.map((p) =>
          el('tr', {}, [
            el('td', {}, p.name),
            el('td', { className: 'num' }, String(p.qty)),
            el('td', { className: 'num' }, formatRupiah(p.revenue)),
          ])
        )
      : [
          el('tr', {}, [
            el('td', { colspan: '3', style: 'color:var(--muted-foreground);text-align:center;' }, 'Belum ada produk terjual pada periode ini.'),
          ]),
        ];

    page.append(
      stats,
      el('div', { className: 'report-grid' }, [
        el('section', { className: 'card-panel' }, [
          el('h2', { style: 'margin:0 0 0.75rem;font-size:1.0625rem;' }, chartQuestion),
          el('div', { className: 'chart-wrap' }, canvas),
        ]),
        el('div', { style: 'display:flex;flex-direction:column;gap:1rem;' }, [
          el('section', { className: 'card-panel' }, [
            el('h2', { style: 'margin:0 0 0.75rem;font-size:1.0625rem;' }, 'Rincian Metode Bayar'),
            el('div', { className: 'table-scroll' }, [
              el('table', { className: 'data-table' }, [
                el('thead', {}, el('tr', {}, [
                  el('th', {}, 'Metode'),
                  el('th', { className: 'num' }, 'Trx'),
                  el('th', { className: 'num' }, 'Total'),
                ])),
                el('tbody', {}, methodsRows),
              ]),
            ]),
          ]),
          el('section', { className: 'card-panel' }, [
            el('h2', { style: 'margin:0 0 0.75rem;font-size:1.0625rem;' }, '5 Produk Terlaris'),
            el('div', { className: 'table-scroll' }, [
              el('table', { className: 'data-table' }, [
                el('thead', {}, el('tr', {}, [
                  el('th', {}, 'Produk'),
                  el('th', { className: 'num' }, 'Qty'),
                  el('th', { className: 'num' }, 'Omzet'),
                ])),
                el('tbody', {}, topProductRows),
              ]),
            ]),
          ]),
        ]),
      ])
    );

    window.requestAnimationFrame(() => renderChart(canvas));
  }

  async function loadReport() {
    loading = true;
    errorMessage = '';
    renderView();
    try {
      report = await fetchReportSummaryRpc(period, getSelectedDateParam());
    } catch (err) {
      errorMessage = err?.message || 'Tidak dapat memuat ringkasan laporan.';
    } finally {
      loading = false;
      renderView();
    }
  }

  loadReport();

  return () => {
    if (chartInstance) {
      chartInstance.destroy();
      chartInstance = null;
    }
  };
}
