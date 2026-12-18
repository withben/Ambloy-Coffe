import { fetchStokData, fetchStokMutasiByMonth, saveBahan, createStokMutasi } from '../supabase.js';
import { printA4Report } from '../printReport.js';
import {
  el,
  clearNode,
  formatDateTimeWIB,
  monthJakartaYM,
  formatMonthLabelID,
  createNoteIcon,
  createPrintIcon,
  openModal,
  closeModal,
  showToast,
} from '../utils.js';

const numberFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 2,
});

function formatQty(val) {
  const num = Number(val);
  return Number.isFinite(num) ? numberFormatter.format(num) : '0';
}

function jenisLabel(jenis) {
  if (jenis === 'masuk') return 'Masuk';
  if (jenis === 'keluar') return 'Keluar';
  if (jenis === 'opname') return 'Opname';
  return jenis || '-';
}

function jenisBadgeClass(jenis) {
  if (jenis === 'masuk') return 'badge badge-paid';
  if (jenis === 'keluar') return 'badge badge-void';
  return 'badge badge-inactive';
}

export function renderStokPage(container) {
  clearNode(container);

  let bahanList = [];
  let mutasiList = [];
  let selectedBahanId = '';
  let printMonth = monthJakartaYM();
  let loading = true;
  let errorMessage = '';

  const page = el('div', { className: 'page-container' });
  container.appendChild(page);

  function openBahanModal(existing = null) {
    const isEdit = Boolean(existing);

    const namaInput = el('input', {
      id: 'bahan-nama',
      className: 'input',
      type: 'text',
      required: true,
      maxlength: '60',
      value: existing?.nama || '',
      placeholder: 'Contoh: Susu, Biji kopi, Gula aren',
    });

    const satuanList = el('datalist', { id: 'bahan-satuan-options' }, [
      el('option', { value: 'ml' }),
      el('option', { value: 'gram' }),
      el('option', { value: 'pcs' }),
      el('option', { value: 'liter' }),
      el('option', { value: 'kg' }),
    ]);

    const satuanInput = el('input', {
      id: 'bahan-satuan',
      className: 'input',
      type: 'text',
      list: 'bahan-satuan-options',
      required: true,
      maxlength: '20',
      value: existing?.satuan || '',
      placeholder: 'ml, gram, atau pcs',
    });

    const minInput = el('input', {
      id: 'bahan-min',
      className: 'input tabular-nums',
      type: 'number',
      inputmode: 'decimal',
      min: '0',
      step: 'any',
      required: true,
      value: existing ? String(existing.batas_minimum) : '0',
      placeholder: 'Contoh: 2000',
    });

    const errorBox = el('div', { className: 'alert alert-error', role: 'alert', hidden: true });
    const submitBtn = el('button', { type: 'submit', className: 'btn btn-primary' }, isEdit ? 'Simpan Perubahan' : 'Tambah Bahan');

    const form = el('form', {
      style: 'display:flex;flex-direction:column;gap:1rem;',
      onSubmit: async (e) => {
        e.preventDefault();
        errorBox.hidden = true;
        submitBtn.disabled = true;
        submitBtn.textContent = 'Menyimpan...';

        try {
          const saved = await saveBahan({
            id: existing?.id || null,
            nama: namaInput.value,
            satuan: satuanInput.value,
            batas_minimum: minInput.value,
          });
          selectedBahanId = String(saved.id);
          closeModal();
          showToast(isEdit ? `Bahan ${saved.nama} diperbarui` : `Bahan ${saved.nama} ditambahkan`);
          await loadStok();
        } catch (err) {
          errorBox.textContent = err?.message || 'Gagal menyimpan data bahan.';
          errorBox.hidden = false;
          submitBtn.disabled = false;
          submitBtn.textContent = isEdit ? 'Simpan Perubahan' : 'Tambah Bahan';
        }
      },
    }, [
      el('h2', { style: 'margin:0;font-size:1.2rem;' }, isEdit ? `Edit Bahan: ${existing.nama}` : 'Tambah Bahan Baku'),
      errorBox,
      el('div', { className: 'field' }, [
        el('label', { className: 'field-label', for: 'bahan-nama' }, 'Nama Bahan'),
        namaInput,
      ]),
      el('div', { className: 'field' }, [
        el('label', { className: 'field-label', for: 'bahan-satuan' }, 'Satuan'),
        satuanInput,
        satuanList,
      ]),
      el('div', { className: 'field' }, [
        el('label', { className: 'field-label', for: 'bahan-min' }, 'Batas Minimum Peringatan'),
        minInput,
      ]),
      el('div', { style: 'display:flex;justify-content:flex-end;gap:0.5rem;' }, [
        el('button', { type: 'button', className: 'btn btn-muted', onClick: () => closeModal() }, 'Batal'),
        submitBtn,
      ]),
    ]);

    openModal(form, { narrow: true, ariaLabel: isEdit ? `Edit ${existing.nama}` : 'Tambah bahan baku' });
  }

  function openMutasiModal(preselectId = null) {
    if (!bahanList.length) {
      showToast('Tambahkan bahan terlebih dahulu.');
      return;
    }

    const activeId = preselectId ? String(preselectId) : (selectedBahanId || String(bahanList[0].id));
    selectedBahanId = activeId;
    const currentBahan = bahanList.find((b) => String(b.id) === activeId) || bahanList[0];

    const bahanSelect = el('select', {
      id: 'stok-bahan-select',
      className: 'select',
      required: true,
      onChange: (e) => {
        selectedBahanId = e.target.value;
        syncSelectedUnit();
      },
    }, bahanList.map((b) =>
      el('option', { value: String(b.id), selected: String(b.id) === activeId }, `${b.nama} (${b.satuan})`)
    ));

    const jenisSelect = el('select', {
      id: 'stok-jenis-select',
      className: 'select',
    }, [
      el('option', { value: 'masuk' }, 'Stok masuk (belanja)'),
      el('option', { value: 'keluar' }, 'Stok keluar (terpakai / terbuang)'),
      el('option', { value: 'opname' }, 'Hitung ulang (isi sisa sebenarnya)'),
    ]);

    const jumlahLabel = el('label', { className: 'field-label', for: 'stok-jumlah-input' }, `Jumlah (${currentBahan.satuan})`);
    const jumlahInput = el('input', {
      id: 'stok-jumlah-input',
      className: 'input tabular-nums',
      type: 'number',
      inputmode: 'decimal',
      min: '0',
      step: 'any',
      required: true,
      placeholder: `Masukkan jumlah dalam ${currentBahan.satuan}`,
    });

    const catatanInput = el('input', {
      id: 'stok-catatan-input',
      className: 'input',
      type: 'text',
      maxlength: '120',
      placeholder: 'Contoh: Belanja pagi, kalibrasi, tumpah',
    });

    function syncSelectedUnit() {
      const target = bahanList.find((b) => String(b.id) === bahanSelect.value);
      if (target) {
        jumlahLabel.textContent = `Jumlah (${target.satuan})`;
        jumlahInput.placeholder = `Masukkan jumlah dalam ${target.satuan}`;
      }
    }

    const formErrorBox = el('div', { className: 'alert alert-error', role: 'alert', hidden: true });
    const submitBtn = el('button', { type: 'submit', className: 'btn btn-primary' }, 'Simpan Stok');

    const mutasiForm = el('form', {
      className: 'stok-form',
      onSubmit: async (e) => {
        e.preventDefault();
        formErrorBox.hidden = true;
        submitBtn.disabled = true;
        submitBtn.textContent = 'Menyimpan...';

        try {
          await createStokMutasi({
            bahan_id: bahanSelect.value,
            jenis: jenisSelect.value,
            jumlah: jumlahInput.value,
            catatan: catatanInput.value,
          });
          closeModal();
          showToast('Stok berhasil diperbarui');
          await loadStok();
        } catch (err) {
          formErrorBox.textContent = err?.message || 'Gagal menyimpan catatan stok.';
          formErrorBox.hidden = false;
          submitBtn.disabled = false;
          submitBtn.textContent = 'Simpan Stok';
        }
      },
    }, [
      el('h2', { style: 'margin:0;font-size:1.2rem;' }, 'Catat Perubahan Stok'),
      formErrorBox,
      el('div', { className: 'field' }, [
        el('label', { className: 'field-label', for: 'stok-bahan-select' }, 'Bahan'),
        bahanSelect,
      ]),
      el('div', { className: 'field' }, [
        el('label', { className: 'field-label', for: 'stok-jenis-select' }, 'Jenis Catatan'),
        jenisSelect,
      ]),
      el('div', { className: 'field' }, [
        jumlahLabel,
        jumlahInput,
      ]),
      el('div', { className: 'field' }, [
        el('label', { className: 'field-label', for: 'stok-catatan-input' }, 'Catatan (opsional)'),
        catatanInput,
      ]),
      el('div', { style: 'display:flex;justify-content:flex-end;gap:0.5rem;' }, [
        el('button', { type: 'button', className: 'btn btn-muted', onClick: () => closeModal() }, 'Batal'),
        submitBtn,
      ]),
    ]);

    openModal(mutasiForm, { narrow: true, ariaLabel: 'Catat perubahan stok' });
  }

  function openPrintMonthModal() {
    const monthInput = el('input', {
      id: 'stok-print-month',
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
          const data = await fetchStokMutasiByMonth(printMonth);
          const countMasuk = data.mutasi.filter((m) => m.jenis === 'masuk').length;
          const countKeluar = data.mutasi.filter((m) => m.jenis === 'keluar').length;
          const countOpname = data.mutasi.filter((m) => m.jenis === 'opname').length;

          closeModal();
          printA4Report({
            title: 'Laporan Mutasi & Stok Bahan',
            periodLabel: formatMonthLabelID(printMonth),
            metaLines: ['Format: Kertas A4 · Font Arial'],
            tables: [
              {
                heading: 'Riwayat Mutasi Bulanan',
                emptyText: 'Belum ada mutasi stok pada bulan ini.',
                columns: [
                  { label: 'No' },
                  { label: 'Waktu (WIB)' },
                  { label: 'Bahan' },
                  { label: 'Jenis' },
                  { label: 'Jumlah', align: 'right' },
                  { label: 'Catatan' },
                ],
                rows: data.mutasi.map((m, idx) => [
                  String(idx + 1),
                  formatDateTimeWIB(m.dibuat_pada),
                  m.bahan?.nama || '-',
                  jenisLabel(m.jenis),
                  `${formatQty(m.jumlah)} ${m.bahan?.satuan || ''}`,
                  m.catatan || '-',
                ]),
              },
              {
                heading: 'Posisi Stok Saat Ini',
                emptyText: 'Belum ada data bahan.',
                columns: [
                  { label: 'Bahan' },
                  { label: 'Sisa Stok', align: 'right' },
                  { label: 'Batas Minimum', align: 'right' },
                  { label: 'Status' },
                ],
                rows: data.bahan.map((b) => {
                  const low = Number(b.jumlah) <= Number(b.batas_minimum);
                  return [
                    b.nama,
                    `${formatQty(b.jumlah)} ${b.satuan}`,
                    `${formatQty(b.batas_minimum)} ${b.satuan}`,
                    low ? 'Hampir habis' : 'Aman',
                  ];
                }),
              },
            ],
            summaryItems: [
              { label: 'Total Catatan Mutasi', value: `${data.mutasi.length} catatan` },
              { label: 'Rincian Jenis', value: `Masuk: ${countMasuk} | Keluar: ${countKeluar} | Opname: ${countOpname}` },
            ],
          });
        } catch (err) {
          errorBox.textContent = err?.message || 'Gagal menyiapkan data cetak stok.';
          errorBox.hidden = false;
          printBtn.disabled = false;
          printBtn.textContent = 'Cetak PDF (A4)';
        }
      },
    }, [
      el('h2', { style: 'margin:0;font-size:1.2rem;' }, 'Print Laporan Stok Bulanan'),
      el('p', { style: 'margin:0;font-size:0.875rem;color:var(--muted-foreground);' },
        'Pilih bulan laporan. Hasil cetak diformat sebagai tabel ukuran kertas A4 dengan font Arial (pilih Save as PDF di dialog cetak).'
      ),
      errorBox,
      el('div', { className: 'field' }, [
        el('label', { className: 'field-label', for: 'stok-print-month' }, 'Bulan'),
        monthInput,
      ]),
      el('div', { style: 'display:flex;justify-content:flex-end;gap:0.5rem;' }, [
        el('button', { type: 'button', className: 'btn btn-muted', onClick: () => closeModal() }, 'Batal'),
        printBtn,
      ]),
    ]);

    openModal(form, { narrow: true, ariaLabel: 'Print laporan stok bulanan' });
  }

  function renderView() {
    clearNode(page);

    page.append(
      el('header', { className: 'page-header' }, [
        el('div', {}, [
          el('h1', { className: 'page-title' }, 'Stok Bahan'),
          el('p', { className: 'page-subtitle' }, 'Pantau sisa susu, biji kopi, dan bahan lainnya. Klik Catat untuk menambah atau mengurangi stok.'),
        ]),
        el('div', { className: 'toolbar-row' }, [
          el('button', {
            type: 'button',
            className: 'btn btn-outline',
            disabled: loading,
            onClick: () => openPrintMonthModal(),
          }, [createPrintIcon(18), 'Print PDF']),
          el('button', {
            type: 'button',
            className: 'btn btn-secondary',
            disabled: loading || !bahanList.length,
            onClick: () => openMutasiModal(),
          }, [createNoteIcon(18), 'Catat']),
          el('button', {
            type: 'button',
            className: 'btn btn-primary',
            onClick: () => openBahanModal(null),
          }, '+ Tambah Bahan'),
        ]),
      ])
    );

    if (loading) {
      page.append(
        el('p', { className: 'loading-text', role: 'status' }, 'Memuat data stok bahan...'),
        el('div', { className: 'stok-rack' }, Array.from({ length: 3 }, () => el('div', { className: 'skeleton-row', style: 'height:112px;' })))
      );
      return;
    }

    if (errorMessage) {
      page.append(
        el('div', { className: 'state-box' }, [
          el('h2', { className: 'state-title' }, 'Gagal memuat stok bahan'),
          el('p', { className: 'state-desc' }, errorMessage),
          el('button', { type: 'button', className: 'btn btn-outline', onClick: () => loadStok() }, 'Coba Lagi'),
        ])
      );
      return;
    }

    if (!bahanList.length) {
      page.append(
        el('div', { className: 'state-box' }, [
          el('h2', { className: 'state-title' }, 'Belum ada data bahan'),
          el('p', { className: 'state-desc' }, 'Tambahkan bahan seperti Susu, Biji kopi, atau Gula aren untuk mulai mencatat stok.'),
          el('button', {
            type: 'button',
            className: 'btn btn-primary',
            onClick: () => openBahanModal(null),
          }, '+ Tambah Bahan Pertama'),
        ])
      );
      return;
    }

    if (!bahanList.some((b) => String(b.id) === selectedBahanId)) {
      selectedBahanId = String(bahanList[0].id);
    }

    const rackSection = el('section', { 'aria-label': 'Daftar stok bahan' }, [
      el('div', { className: 'stok-rack' },
        bahanList.map((b) => {
          const isLow = Number(b.jumlah) <= Number(b.batas_minimum);
          const isSelected = String(b.id) === selectedBahanId;
          return el('article', {
            className: `stok-card${isLow ? ' is-low' : ''}${isSelected ? ' is-selected' : ''}`,
          }, [
            el('div', { className: 'stok-card-top' }, [
              el('button', {
                type: 'button',
                className: 'stok-select-btn',
                onClick: () => openMutasiModal(b.id),
              }, [
                el('span', { className: 'stok-card-name' }, b.nama),
                isLow ? el('span', { className: 'badge badge-void' }, 'Hampir habis') : null,
              ]),
              el('button', {
                type: 'button',
                className: 'btn btn-muted btn-sm stok-edit-btn',
                'aria-label': `Edit bahan ${b.nama}`,
                onClick: () => openBahanModal(b),
              }, 'Edit'),
            ]),
            el('button', {
              type: 'button',
              className: 'stok-card-body-btn',
              onClick: () => openMutasiModal(b.id),
            }, [
              el('strong', { className: 'stok-card-qty tabular-nums' }, `${formatQty(b.jumlah)} ${b.satuan}`),
              el('span', { className: 'stok-card-min' }, `Minimum: ${formatQty(b.batas_minimum)} ${b.satuan}`),
            ]),
          ]);
        })
      ),
    ]);

    const historyContent = mutasiList.length
      ? el('ul', { className: 'stok-history-list' },
          mutasiList.map((m) =>
            el('li', { className: 'stok-history-item' }, [
              el('div', { className: 'stok-history-top' }, [
                el('div', { style: 'display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;' }, [
                  el('strong', {}, m.bahan?.nama || 'Bahan'),
                  el('span', { className: jenisBadgeClass(m.jenis) }, jenisLabel(m.jenis)),
                ]),
                el('strong', { className: 'tabular-nums' }, `${formatQty(m.jumlah)} ${m.bahan?.satuan || ''}`),
              ]),
              el('div', { className: 'stok-history-meta' }, [
                el('span', {}, `${formatDateTimeWIB(m.dibuat_pada)} WIB`),
                m.catatan ? el('span', {}, ` · ${m.catatan}`) : null,
              ]),
            ])
          )
        )
      : el('div', { className: 'state-box' }, [
          el('h3', { className: 'state-title' }, 'Belum ada riwayat mutasi'),
          el('p', { className: 'state-desc' }, 'Klik tombol Catat di kanan atas untuk mencatat stok masuk, keluar, atau hitung ulang.'),
        ]);

    page.append(
      rackSection,
      el('section', { className: 'card-panel' }, [
        el('h2', { style: 'margin:0 0 0.875rem;font-size:1.125rem;' }, 'Riwayat Terakhir'),
        historyContent,
      ])
    );
  }

  async function loadStok() {
    loading = true;
    errorMessage = '';
    renderView();
    try {
      const data = await fetchStokData();
      bahanList = data.bahan;
      mutasiList = data.mutasi;
    } catch (err) {
      errorMessage = err?.message || 'Tidak dapat terhubung ke database stok.';
    } finally {
      loading = false;
      renderView();
    }
  }

  loadStok();
}
