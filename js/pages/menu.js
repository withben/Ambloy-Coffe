import { fetchProducts, saveProduct } from '../supabase.js';
import { el, clearNode, formatRupiah, openModal, closeModal, showToast } from '../utils.js';

export function renderMenuPage(container) {
  clearNode(container);

  let products = [];
  let loading = true;
  let errorMessage = '';
  let searchQuery = '';
  let statusFilter = 'all';

  const page = el('div', { className: 'page-container' });
  container.appendChild(page);

  function openProductFormModal(existing = null) {
    const isEdit = Boolean(existing);
    const nameInput = el('input', {
      id: 'prod-name',
      className: 'input',
      type: 'text',
      required: true,
      maxlength: '80',
      value: existing?.name || '',
      placeholder: 'Contoh: Kopi Susu Ambloy',
    });

    const catList = el('datalist', { id: 'menu-cat-options' }, [
      el('option', { value: 'Kopi' }),
      el('option', { value: 'Non-Kopi' }),
      el('option', { value: 'Makanan' }),
      el('option', { value: 'Snack' }),
    ]);

    const catInput = el('input', {
      id: 'prod-cat',
      className: 'input',
      type: 'text',
      list: 'menu-cat-options',
      required: true,
      maxlength: '40',
      value: existing?.category || '',
      placeholder: 'Kopi, Non-Kopi, Makanan, atau Snack',
    });

    const priceInput = el('input', {
      id: 'prod-price',
      className: 'input tabular-nums',
      type: 'number',
      inputmode: 'numeric',
      required: true,
      min: '0',
      step: '500',
      value: existing ? String(existing.price) : '',
      placeholder: '22000',
    });

    const activeCheck = el('input', {
      id: 'prod-active',
      type: 'checkbox',
      checked: existing ? existing.active : true,
      style: 'width:20px;height:20px;',
    });

    const errorBox = el('div', { className: 'alert alert-error', role: 'alert', hidden: true });
    const submitBtn = el('button', { type: 'submit', className: 'btn btn-primary' }, isEdit ? 'Simpan Perubahan' : 'Tambah Produk');

    const form = el('form', {
      style: 'display:flex;flex-direction:column;gap:1rem;',
      onSubmit: async (e) => {
        e.preventDefault();
        errorBox.hidden = true;

        const name = nameInput.value.trim();
        const category = catInput.value.trim();
        const price = Number(priceInput.value);

        if (!name || !category || !Number.isInteger(price) || price < 0) {
          errorBox.textContent = 'Pastikan nama, kategori, dan harga bilangan bulat >= 0 terisi benar.';
          errorBox.hidden = false;
          return;
        }

        submitBtn.disabled = true;
        submitBtn.textContent = 'Menyimpan...';
        try {
          await saveProduct({
            id: existing?.id || null,
            name,
            category,
            price,
            active: activeCheck.checked,
          });
          closeModal();
          showToast(isEdit ? `${name} diperbarui` : `${name} ditambahkan`);
          await loadMenu();
        } catch (err) {
          errorBox.textContent = err?.message || 'Gagal menyimpan produk.';
          errorBox.hidden = false;
          submitBtn.disabled = false;
          submitBtn.textContent = isEdit ? 'Simpan Perubahan' : 'Tambah Produk';
        }
      },
    }, [
      el('h2', { style: 'margin:0;font-size:1.2rem;' }, isEdit ? `Edit: ${existing.name}` : 'Tambah Produk Baru'),
      errorBox,
      el('div', { className: 'field' }, [
        el('label', { className: 'field-label', for: 'prod-name' }, 'Nama Produk'),
        nameInput,
      ]),
      el('div', { className: 'field' }, [
        el('label', { className: 'field-label', for: 'prod-cat' }, 'Kategori'),
        catInput,
        catList,
      ]),
      el('div', { className: 'field' }, [
        el('label', { className: 'field-label', for: 'prod-price' }, 'Harga (Rp)'),
        priceInput,
      ]),
      el('label', { for: 'prod-active', style: 'display:flex;align-items:center;gap:0.625rem;min-height:44px;' }, [
        activeCheck,
        el('span', { className: 'field-label' }, 'Produk tersedia di kasir'),
      ]),
      el('div', { style: 'display:flex;justify-content:flex-end;gap:0.5rem;' }, [
        el('button', { type: 'button', className: 'btn btn-muted', onClick: () => closeModal() }, 'Batal'),
        submitBtn,
      ]),
    ]);

    openModal(form, { narrow: true, ariaLabel: isEdit ? 'Edit produk' : 'Tambah produk baru' });
  }

  function renderView() {
    clearNode(page);

    const searchInput = el('input', {
      id: 'menu-search',
      className: 'input menu-search-input',
      type: 'search',
      value: searchQuery,
      placeholder: 'Cari produk atau kategori...',
      'aria-label': 'Cari produk',
      onInput: (e) => {
        searchQuery = e.target.value;
        renderTableOnly();
      },
    });

    const filterSelect = el('select', {
      id: 'menu-status-filter',
      className: 'select',
      style: 'width:auto;',
      'aria-label': 'Filter status produk',
      onChange: (e) => {
        statusFilter = e.target.value;
        renderTableOnly();
      },
    }, [
      el('option', { value: 'all', selected: statusFilter === 'all' }, 'Semua Status'),
      el('option', { value: 'active', selected: statusFilter === 'active' }, 'Aktif saja'),
      el('option', { value: 'inactive', selected: statusFilter === 'inactive' }, 'Nonaktif saja'),
    ]);

    page.append(
      el('header', { className: 'page-header' }, [
        el('div', {}, [
          el('h1', { className: 'page-title' }, 'Kelola Menu'),
          el('p', { className: 'page-subtitle' }, 'Produk tidak dihapus permanen; ubah status nonaktif agar transaksi lama tetap akurat.'),
        ]),
        el('div', { className: 'toolbar-row' }, [
          searchInput,
          filterSelect,
          el('button', {
            type: 'button',
            className: 'btn btn-primary',
            onClick: () => openProductFormModal(null),
          }, '+ Tambah Produk'),
        ]),
      ])
    );

    const tableContainer = el('div', {});
    page.appendChild(tableContainer);

    function renderTableOnly() {
      clearNode(tableContainer);

      if (loading) {
        tableContainer.append(
          el('p', { className: 'loading-text', role: 'status' }, 'Memuat daftar produk...'),
          el('div', { className: 'order-list' }, Array.from({ length: 5 }, () => el('div', { className: 'skeleton-row' })))
        );
        return;
      }

      if (errorMessage) {
        tableContainer.append(
          el('div', { className: 'state-box' }, [
            el('h2', { className: 'state-title' }, 'Gagal memuat daftar menu'),
            el('p', { className: 'state-desc' }, errorMessage),
            el('button', { type: 'button', className: 'btn btn-outline', onClick: () => loadMenu() }, 'Coba Lagi'),
          ])
        );
        return;
      }

      const q = searchQuery.trim().toLowerCase();
      const filtered = products.filter((p) => {
        const qOk = !q || p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q);
        const stOk =
          statusFilter === 'all' ||
          (statusFilter === 'active' && p.active) ||
          (statusFilter === 'inactive' && !p.active);
        return qOk && stOk;
      });

      if (!filtered.length) {
        tableContainer.append(
          el('div', { className: 'state-box' }, [
            el('h2', { className: 'state-title' }, 'Tidak ada produk ditemukan'),
            el('p', { className: 'state-desc' },
              products.length
                ? 'Ubah kata kunci pencarian atau filter status.'
                : 'Belum ada produk terdaftar. Tambahkan produk pertama Anda.'
            ),
          ])
        );
        return;
      }

      const rows = filtered.map((p) =>
        el('tr', {}, [
          el('td', { dataset: { label: 'Produk' } }, el('strong', {}, p.name)),
          el('td', { dataset: { label: 'Kategori' } }, p.category),
          el('td', { className: 'num', dataset: { label: 'Harga' } }, formatRupiah(p.price)),
          el('td', { dataset: { label: 'Status' } },
            el('span', { className: `badge ${p.active ? 'badge-paid' : 'badge-inactive'}` },
              p.active ? 'Tersedia' : 'Nonaktif'
            )
          ),
          el('td', { className: 'num menu-actions-cell' },
            el('div', { className: 'menu-row-actions' }, [
              el('button', {
                type: 'button',
                className: 'btn btn-outline btn-sm',
                onClick: () => openProductFormModal(p),
              }, 'Edit'),
              el('button', {
                type: 'button',
                className: `btn btn-sm ${p.active ? 'btn-danger-soft' : 'btn-muted'}`,
                onClick: async () => {
                  try {
                    await saveProduct({
                      id: p.id,
                      name: p.name,
                      category: p.category,
                      price: p.price,
                      active: !p.active,
                    });
                    showToast(`${p.name} ${!p.active ? 'diaktifkan' : 'dinonaktifkan'}`);
                    await loadMenu();
                  } catch (err) {
                    showToast(err?.message || 'Gagal mengubah status produk');
                  }
                },
              }, p.active ? 'Nonaktifkan' : 'Aktifkan'),
            ])
          ),
        ])
      );

      tableContainer.append(
        el('div', { className: 'card-panel table-scroll menu-table-panel' }, [
          el('table', { className: 'data-table menu-responsive-table' }, [
            el('thead', {}, el('tr', {}, [
              el('th', {}, 'Nama Produk'),
              el('th', {}, 'Kategori'),
              el('th', { className: 'num' }, 'Harga'),
              el('th', {}, 'Status'),
              el('th', { className: 'num' }, 'Aksi'),
            ])),
            el('tbody', {}, rows),
          ]),
        ])
      );
    }

    renderTableOnly();
  }

  async function loadMenu() {
    loading = true;
    errorMessage = '';
    renderView();
    try {
      products = await fetchProducts({ includeInactive: true });
    } catch (err) {
      errorMessage = err?.message || 'Tidak dapat memuat produk.';
    } finally {
      loading = false;
      renderView();
    }
  }

  loadMenu();
}
