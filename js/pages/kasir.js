import { buildQrisImage } from '../qris.js';
import { QRIS_BATAS_DETIK } from '../config.js';
import { fetchProducts, createOrderRpc } from '../supabase.js';
import { getAuthState } from '../auth.js';
import {
  getCart,
  getCartTotals,
  subscribeCart,
  setCustomer,
  addToCart,
  updateCartItemQty,
  updateCartItemNote,
  clearCart,
} from '../store.js';
import { buildReceiptElement, printOrderReceipt } from '../receipt.js';
import { buildPrinterSettings, getPrinterSettings } from '../printer.js';
import {
  el,
  clearNode,
  formatRupiah,
  normalizeCategory,
  groupProductsBySize,
  createCategoryIllustration,
  createProductImage,
  createCartIcon,
  createMenuIcon,
  openModal,
  closeModal,
  showToast,
} from '../utils.js';

const QUICK_NOTES = ['Less sugar', 'Tanpa gula', 'Less ice', 'Hangat'];
// Menu dengan quick note sendiri. Pilihan dalam `exclusive` saling menggantikan.
const ITEM_QUICK_NOTES = {
  'es teh': { notes: ['Manis', 'Tawar', 'Less ice'], exclusive: ['Manis', 'Tawar'] },
};
const FIXED_CATEGORIES = ['Semua', 'Kopi', 'Non-Kopi', 'Makanan', 'Snack'];

export function renderKasirPage(container, { openNavDrawer } = {}) {
  clearNode(container);

  let products = [];
  let menuEntries = [];
  let extraShotProduct = null;
  let loading = true;
  let errorMessage = '';
  let activeCategory = 'Semua';
  let searchQuery = '';
  let sortBy = 'name-asc';
  let mobileCartOpen = false;
  let showCustomerInput = Boolean(getCart().customer);

  const root = el('div', { className: 'kasir-layout' });
  const catalogPane = el('section', { className: 'kasir-catalog', 'aria-label': 'Daftar menu' });
  const cartBackdrop = el('div', {
    className: 'mobile-cart-backdrop',
    hidden: true,
    onClick: () => {
      mobileCartOpen = false;
      renderCart();
    },
  });
  const cartPane = el('aside', { className: 'kasir-cart', 'aria-label': 'Keranjang pesanan' });
  const mobileBar = el('div', { className: 'mobile-cart-bar', hidden: true });

  root.append(catalogPane, cartBackdrop, cartPane, mobileBar);
  container.appendChild(root);

  function getProductQtyMap() {
    const map = new Map();
    for (const it of getCart().items) {
      map.set(it.product_id, (map.get(it.product_id) || 0) + it.qty);
    }
    return map;
  }

  function syncProductCardBadges() {
    const qtyMap = getProductQtyMap();
    const badges = catalogPane.querySelectorAll('[data-product-qty-id]');
    for (const badge of badges) {
      const ids = badge.dataset.productQtyId.split(',').map(Number);
      const q = ids.reduce((sum, pid) => sum + (qtyMap.get(pid) || 0), 0);
      badge.textContent = q > 0 ? `${q}x` : '';
      badge.hidden = q <= 0;
      const card = badge.closest('.product-card');
      if (card) card.classList.toggle('in-cart', q > 0);
    }
  }

  const unsubscribe = subscribeCart(() => {
    renderCart();
    syncProductCardBadges();
  });

  function onDocumentKeyDown(e) {
    if (e.key === 'Escape' && mobileCartOpen) {
      const modalRoot = document.getElementById('modal-root');
      if (modalRoot && !modalRoot.hidden) return;
      mobileCartOpen = false;
      renderCart();
    }
  }
  document.addEventListener('keydown', onDocumentKeyDown);

  function getCategories() {
    return FIXED_CATEGORIES;
  }

  function getFilteredProducts() {
    const q = searchQuery.trim().toLowerCase();
    const list = menuEntries.filter((p) => {
      const cat = normalizeCategory(p.category);
      const catOk = activeCategory === 'Semua' || cat === activeCategory;
      const qOk = !q || p.name.toLowerCase().includes(q) || cat.toLowerCase().includes(q);
      return catOk && qOk;
    });

    list.sort((a, b) => {
      if (sortBy === 'price-asc') return a.price - b.price || a.name.localeCompare(b.name);
      if (sortBy === 'price-desc') return b.price - a.price || a.name.localeCompare(b.name);
      return a.name.localeCompare(b.name);
    });
    return list;
  }

  function openCustomerModal() {
    const cart = getCart();
    const input = el('input', {
      id: 'modal-customer-input',
      className: 'input',
      type: 'text',
      maxlength: '60',
      value: cart.customer || '',
      placeholder: 'Contoh: Meja 4 atau Budi',
    });

    const form = el('form', {
      style: 'display:flex;flex-direction:column;gap:1rem;',
      onSubmit: (e) => {
        e.preventDefault();
        setCustomer(input.value.trim());
        closeModal();
        showToast(input.value.trim() ? `Pelanggan: ${input.value.trim()}` : 'Pelanggan dikosongkan');
      },
    }, [
      el('h2', { style: 'margin:0;font-size:1.2rem;' }, 'Meja / Pelanggan'),
      el('div', { className: 'field' }, [
        el('label', { className: 'field-label', for: 'modal-customer-input' }, 'Nomor meja atau nama pelanggan'),
        input,
      ]),
      el('div', { style: 'display:flex;justify-content:flex-end;gap:0.5rem;' }, [
        cart.customer
          ? el('button', {
              type: 'button',
              className: 'btn btn-danger-soft',
              onClick: () => {
                setCustomer('');
                closeModal();
                showToast('Nama meja dihapus');
              },
            }, 'Hapus')
          : null,
        el('button', { type: 'button', className: 'btn btn-muted', onClick: () => closeModal() }, 'Batal'),
        el('button', { type: 'submit', className: 'btn btn-primary' }, 'Simpan'),
      ]),
    ]);

    openModal(form, { narrow: true, ariaLabel: 'Isi nama pelanggan atau nomor meja' });
  }

  function openProductDetailModal(entry) {
    let qty = 1;
    let note = '';
    let variantIdx = 0;
    let extraShotCount = 0;
    const MAX_EXTRA_SHOT = 10;
    const current = () => entry.variants[variantIdx].product;
    const canExtraShot = Boolean(extraShotProduct) && normalizeCategory(entry.category) === 'Kopi';
    const extraShotTotal = () => (canExtraShot ? extraShotProduct.price * extraShotCount : 0);
    const unitPrice = () => current().price + extraShotTotal();

    const noteInput = el('input', {
      id: 'modal-item-note',
      className: 'input',
      type: 'text',
      maxlength: '80',
      placeholder: 'Mis. less sugar, pisah es',
      value: note,
      onInput: () => {
        note = noteInput.value;
        syncModalSummary();
      },
    });

    const priceDisplay = el('div', {
      style: 'font-size:1.5rem;font-weight:700;',
      className: 'tabular-nums',
    }, formatRupiah(unitPrice()));

    const summaryNote = el('div', {
      style: 'font-size:0.875rem;color:var(--muted-foreground);',
    }, 'Tanpa catatan khusus');

    const qtyValue = el('span', { className: 'stepper-qty' }, String(qty));

    const sizeButtons = entry.variants.map((v, idx) =>
      el('button', {
        type: 'button',
        className: `size-option${idx === variantIdx ? ' is-selected' : ''}`,
        role: 'radio',
        'aria-checked': idx === variantIdx ? 'true' : 'false',
        onClick: () => {
          variantIdx = idx;
          sizeButtons.forEach((btn, i) => {
            btn.classList.toggle('is-selected', i === variantIdx);
            btn.setAttribute('aria-checked', i === variantIdx ? 'true' : 'false');
          });
          syncModalSummary();
        },
      }, [
        el('span', { className: 'size-option-label' }, v.label),
        el('span', { className: 'size-option-price tabular-nums' }, formatRupiah(v.product.price)),
      ])
    );

    const extraShotQty = el('span', { className: 'stepper-qty tabular-nums' }, '0');
    const extraShotSubtotal = el('span', { className: 'check-hint' });
    const extraShotMinus = el('button', {
      type: 'button',
      className: 'stepper-btn',
      'aria-label': 'Kurangi extra shot',
      onClick: () => {
        if (extraShotCount > 0) {
          extraShotCount -= 1;
          syncModalSummary();
        }
      },
    }, '−');
    const extraShotPlus = el('button', {
      type: 'button',
      className: 'stepper-btn',
      'aria-label': 'Tambah extra shot',
      onClick: () => {
        if (extraShotCount < MAX_EXTRA_SHOT) {
          extraShotCount += 1;
          syncModalSummary();
        }
      },
    }, '+');

    const extraShotRow = canExtraShot
      ? el('div', { className: 'extra-option extra-option-stepper', id: 'modal-extra-shot-row' }, [
          el('div', { className: 'extra-option-text' }, [
            el('span', { className: 'check-label' }, 'Extra Shot'),
            el('span', { className: 'check-hint' }, `+${formatRupiah(extraShotProduct.price)} per shot, per gelas`),
            extraShotSubtotal,
          ]),
          el('div', { className: 'extra-option-stepper-ctl' }, [extraShotMinus, extraShotQty, extraShotPlus]),
        ])
      : null;

    const sizePicker = entry.hasSizes
      ? el('div', { className: 'field' }, [
          el('span', { className: 'field-label', id: 'modal-size-label' }, 'Ukuran'),
          el('div', { className: 'size-options', role: 'radiogroup', 'aria-labelledby': 'modal-size-label' }, sizeButtons),
        ])
      : null;

    const itemNotes = ITEM_QUICK_NOTES[entry.name.trim().toLowerCase()];
    const exclusive = (itemNotes?.exclusive || []).map((s) => s.toLowerCase());

    const chipButtons = (itemNotes?.notes || QUICK_NOTES).map((preset) => {
      const btn = el('button', {
        type: 'button',
        className: 'chip-btn',
        onClick: () => {
          const current = noteInput.value.trim();
          const parts = current ? current.split(',').map((s) => s.trim()).filter(Boolean) : [];
          const exists = parts.some((p) => p.toLowerCase() === preset.toLowerCase());
          if (exists) {
            noteInput.value = parts.filter((p) => p.toLowerCase() !== preset.toLowerCase()).join(', ');
          } else {
            const kept = exclusive.includes(preset.toLowerCase())
              ? parts.filter((p) => !exclusive.includes(p.toLowerCase()))
              : parts;
            noteInput.value = [...kept, preset].join(', ');
          }
          note = noteInput.value;
          syncModalSummary();
        },
      }, preset);
      return { preset, btn };
    });

    function syncModalSummary() {
      priceDisplay.textContent = formatRupiah(unitPrice() * qty);
      qtyValue.textContent = String(qty);
      if (canExtraShot) {
        extraShotQty.textContent = String(extraShotCount);
        extraShotMinus.disabled = extraShotCount === 0;
        extraShotPlus.disabled = extraShotCount >= MAX_EXTRA_SHOT;
        extraShotRow.classList.toggle('is-active', extraShotCount > 0);
        extraShotSubtotal.textContent = extraShotCount > 0
          ? `${extraShotCount}x = +${formatRupiah(extraShotTotal())} per gelas`
          : '';
      }
      summaryNote.textContent = note.trim() ? `Catatan: ${note.trim()}` : 'Tanpa catatan khusus';

      const parts = note.split(',').map((s) => s.trim().toLowerCase());
      for (const { preset, btn } of chipButtons) {
        btn.classList.toggle('is-selected', parts.includes(preset.toLowerCase()));
      }
    }

    const body = el('div', { className: 'modal-two-col' }, [
      el('div', { className: 'modal-left' }, [
        el('div', {}, [
          el('button', {
            type: 'button',
            className: 'btn btn-muted btn-sm',
            onClick: () => closeModal(),
          }, '< Kembali'),
        ]),
        el('div', { className: 'modal-item-head' }, [
          el('div', { className: 'modal-preview-box' }, createProductImage(entry.name, entry.category, 120)),
          el('div', {}, [
            el('h2', { style: 'margin:0;font-size:1.25rem;' }, entry.name),
            el('p', { style: 'margin:0.2rem 0 0;color:var(--muted-foreground);font-size:0.875rem;' }, normalizeCategory(entry.category)),
          ]),
        ]),
        sizePicker,
        extraShotRow,
        el('div', { className: 'field' }, [
          el('label', { className: 'field-label', for: 'modal-item-note' }, 'Catatan item (opsional)'),
          noteInput,
        ]),
        el('div', { className: 'note-chips' }, chipButtons.map((c) => c.btn)),
      ]),
      el('div', { className: 'modal-right' }, [
        el('div', { style: 'display:flex;flex-direction:column;gap:0.75rem;' }, [
          priceDisplay,
          el('hr', { style: 'border:none;border-top:1px solid var(--border);margin:0;' }),
          el('div', {}, [
            el('div', { style: 'font-size:0.8125rem;font-weight:600;margin-bottom:0.25rem;' }, 'Ringkasan'),
            summaryNote,
          ]),
        ]),
        el('div', { style: 'display:flex;flex-direction:column;gap:1rem;' }, [
          el('div', { style: 'display:flex;align-items:center;justify-content:center;gap:0.75rem;' }, [
            el('button', {
              type: 'button',
              className: 'stepper-btn',
              'aria-label': 'Kurangi jumlah',
              onClick: () => {
                if (qty > 1) {
                  qty -= 1;
                  syncModalSummary();
                }
              },
            }, '−'),
            qtyValue,
            el('button', {
              type: 'button',
              className: 'stepper-btn',
              'aria-label': 'Tambah jumlah',
              onClick: () => {
                qty += 1;
                syncModalSummary();
              },
            }, '+'),
          ]),
          el('button', {
            type: 'button',
            className: 'btn btn-primary btn-block',
            onClick: () => {
              const chosen = current();
              const shots = canExtraShot ? extraShotCount : 0;
              addToCart(chosen, qty, note);
              if (shots > 0) addToCart(extraShotProduct, qty * shots, '');
              closeModal();
              showToast(`${qty}x ${chosen.name}${shots > 0 ? ` + Extra Shot ${shots}x` : ''} ditambahkan`);
            },
          }, 'Tambah ke Keranjang'),
        ]),
      ]),
    ]);

    syncModalSummary();
    openModal(body, { ariaLabel: `Detail ${entry.name}` });
  }

  function openEditNoteModal(item) {
    const input = el('input', {
      id: 'edit-cart-note',
      className: 'input',
      type: 'text',
      maxlength: '80',
      value: item.note || '',
      placeholder: 'Mis. less sugar, tambah es',
    });

    const form = el('form', {
      style: 'display:flex;flex-direction:column;gap:1rem;',
      onSubmit: (e) => {
        e.preventDefault();
        updateCartItemNote(item.key, input.value);
        closeModal();
      },
    }, [
      el('h2', { style: 'margin:0;font-size:1.125rem;' }, `Catatan: ${item.name}`),
      el('div', { className: 'field' }, [
        el('label', { className: 'field-label', for: 'edit-cart-note' }, 'Catatan item'),
        input,
      ]),
      el('div', { style: 'display:flex;justify-content:flex-end;gap:0.5rem;' }, [
        el('button', { type: 'button', className: 'btn btn-muted', onClick: () => closeModal() }, 'Batal'),
        el('button', { type: 'submit', className: 'btn btn-primary' }, 'Simpan'),
      ]),
    ]);

    openModal(form, { narrow: true, ariaLabel: `Ubah catatan ${item.name}` });
  }

  function openPaymentModal() {
    const cart = getCart();
    const { total, count } = getCartTotals();
    if (!cart.items.length) return;

    let method = 'cash';
    let paidAmount = total;
    let submitting = false;
    let qrisTimer = null;

    const modalContainer = el('div', { style: 'display:flex;flex-direction:column;gap:1rem;' });

    function renderPaymentForm() {
      clearNode(modalContainer);
      const change = paidAmount - total;
      const isCashValid = method !== 'cash' || (Number.isFinite(paidAmount) && paidAmount >= total);

      const errorBox = el('div', { className: 'alert alert-error', role: 'alert', hidden: true });
      const cashInput = el('input', {
        id: 'pay-cash-input',
        className: 'input tabular-nums',
        type: 'number',
        inputmode: 'numeric',
        min: '0',
        step: '500',
        value: String(paidAmount),
        onInput: () => {
          paidAmount = Number(cashInput.value || 0);
          syncCashFeedback();
        },
      });

      const changeText = el('div', {
        style: 'font-size:1.125rem;font-weight:700;',
        className: 'tabular-nums',
      });

      const confirmBtn = el('button', {
        type: 'button',
        className: 'btn btn-primary btn-block',
        disabled: !isCashValid || submitting,
        onClick: async () => {
          if (submitting) return;
          if (method === 'qris') {
            renderQrisStep();
            return;
          }
          errorBox.hidden = true;
          submitting = true;
          confirmBtn.disabled = true;
          confirmBtn.textContent = 'Menyimpan transaksi...';

          try {
            const payload = {
              clientRef: cart.clientRef,
              customer: cart.customer,
              method,
              paid: method === 'cash' ? Math.round(paidAmount) : total,
              items: cart.items.map((it) => ({
                product_id: it.product_id,
                qty: it.qty,
                note: it.note || null,
              })),
            };
            const auth = getAuthState();
            const createdOrder = await createOrderRpc(payload, auth.profile);
            clearCart();
            mobileCartOpen = false;
            renderReceiptStep(createdOrder);
          } catch (err) {
            errorBox.textContent = err?.message || 'Koneksi gagal. Keranjang Anda masih aman, silakan coba lagi.';
            errorBox.hidden = false;
            submitting = false;
            confirmBtn.disabled = false;
            confirmBtn.textContent = 'Konfirmasi Pembayaran';
          }
        },
      }, method === 'qris' ? 'Tampilkan QRIS' : 'Konfirmasi Pembayaran');

      function syncCashFeedback() {
        const diff = paidAmount - total;
        const ok = Number.isFinite(paidAmount) && diff >= 0;
        if (ok) {
          changeText.style.color = 'var(--success)';
          changeText.textContent = `Kembalian: ${formatRupiah(diff)}`;
        } else {
          changeText.style.color = 'var(--destructive)';
          changeText.textContent = `Kurang: ${formatRupiah(Math.abs(diff))}`;
        }
        confirmBtn.disabled = !ok || submitting;
      }

      const methodButtons = ['cash', 'qris', 'debit'].map((m) =>
        el('button', {
          type: 'button',
          className: `method-btn${method === m ? ' is-selected' : ''}`,
          onClick: () => {
            method = m;
            if (m !== 'cash') paidAmount = total;
            renderPaymentForm();
          },
        }, m === 'cash' ? 'Tunai' : m === 'qris' ? 'QRIS' : 'Debit')
      );

      const quickCashValues = Array.from(new Set([total, 20000, 50000, 100000].filter((v) => v >= total)));
      const quickCashButtons = quickCashValues.map((val) => {
        const chip = el('button', {
          type: 'button',
          className: `chip-btn tabular-nums${paidAmount === val ? ' is-selected' : ''}`,
          onClick: () => {
            paidAmount = val;
            cashInput.value = String(val);
            for (const item of quickCashButtons) {
              item.chip.classList.toggle('is-selected', item.val === val);
            }
            syncCashFeedback();
          },
        }, val === total ? `Pas (${formatRupiah(val)})` : formatRupiah(val));
        return { val, chip };
      });

      const cashSection = method === 'cash'
        ? el('div', { style: 'display:flex;flex-direction:column;gap:0.75rem;' }, [
            el('div', { className: 'field' }, [
              el('label', { className: 'field-label', for: 'pay-cash-input' }, 'Uang diterima'),
              cashInput,
            ]),
            el('div', { className: 'note-chips' }, quickCashButtons.map((q) => q.chip)),
            changeText,
          ])
        : el('div', { className: 'alert alert-info' }, method === 'qris'
            ? `QR akan berisi nominal ${formatRupiah(total)} dan berlaku ${QRIS_BATAS_DETIK / 60} menit.`
            : `Pembayaran DEBIT dicatat sesuai total tagihan ${formatRupiah(total)}.`);

      if (method === 'cash') syncCashFeedback();

      modalContainer.append(
        el('div', { style: 'display:flex;align-items:center;justify-content:space-between;' }, [
          el('h2', { style: 'margin:0;font-size:1.25rem;' }, 'Pembayaran'),
          el('button', { type: 'button', className: 'btn btn-muted btn-sm', onClick: () => closeModal() }, 'Tutup'),
        ]),
        el('div', { className: 'card-panel', style: 'display:flex;justify-content:space-between;align-items:baseline;' }, [
          el('span', { style: 'color:var(--muted-foreground);font-weight:500;' }, `Total (${count} item)`),
          el('span', { style: 'font-size:1.5rem;font-weight:700;', className: 'tabular-nums' }, formatRupiah(total)),
        ]),
        errorBox,
        el('div', { className: 'field' }, [
          el('span', { className: 'field-label' }, 'Metode pembayaran'),
          el('div', { className: 'payment-methods' }, methodButtons),
        ]),
        cashSection,
        confirmBtn
      );
    }

    function renderQrisStep() {
      clearInterval(qrisTimer);
      clearNode(modalContainer);
      const deadline = Date.now() + QRIS_BATAS_DETIK * 1000;
      const errorBox = el('div', { className: 'alert alert-error', role: 'alert', hidden: true });
      const clock = el('div', { className: 'tabular-nums', role: 'timer', style: 'text-align:center;font-size:1.5rem;font-weight:700;' });

      const backBtn = el('button', {
        type: 'button',
        className: 'btn btn-muted',
        onClick: () => {
          clearInterval(qrisTimer);
          renderPaymentForm();
        },
      }, 'Batalkan');

      const paidBtn = el('button', {
        type: 'button',
        className: 'btn btn-primary',
        onClick: async () => {
          if (submitting) return;
          if (Date.now() >= deadline) {
            tick();
            return;
          }
          submitting = true;
          paidBtn.disabled = true;
          backBtn.disabled = true;
          paidBtn.textContent = 'Menyimpan...';
          errorBox.hidden = true;
          clearInterval(qrisTimer);
          try {
            const createdOrder = await createOrderRpc({
              clientRef: cart.clientRef,
              customer: cart.customer,
              method: 'qris',
              paid: total,
              items: cart.items.map((it) => ({ product_id: it.product_id, qty: it.qty, note: it.note || null })),
            }, getAuthState().profile);
            clearCart();
            mobileCartOpen = false;
            renderReceiptStep(createdOrder);
          } catch (err) {
            errorBox.textContent = err?.message || 'Gagal menyimpan. Keranjang masih aman, coba lagi.';
            errorBox.hidden = false;
            submitting = false;
            paidBtn.disabled = false;
            backBtn.disabled = false;
            paidBtn.textContent = 'Sudah Dibayar';
            qrisTimer = setInterval(tick, 500);
          }
        },
      }, 'Sudah Dibayar');

      function tick() {
        // Modal ditutup: hentikan hitung mundur, tidak ada yang tersimpan.
        if (!clock.isConnected) {
          clearInterval(qrisTimer);
          return;
        }
        const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
        clock.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
        if (left === 0) renderQrisExpired();
      }

      let qrImage;
      try {
        qrImage = buildQrisImage(total);
      } catch {
        qrImage = el('div', { className: 'alert alert-error', role: 'alert' }, 'QR gagal dibuat. Muat ulang halaman atau pakai QRIS cetak.');
        paidBtn.disabled = true;
      }

      modalContainer.append(
        el('h2', { style: 'margin:0;font-size:1.25rem;text-align:center;' }, 'Scan untuk membayar'),
        el('div', { className: 'tabular-nums', style: 'text-align:center;font-size:1.75rem;font-weight:700;' }, formatRupiah(total)),
        qrImage,
        clock,
        el('p', { style: 'margin:0;text-align:center;color:var(--muted-foreground);' }, 'Cek uang masuk di aplikasi merchant sebelum menekan Sudah Dibayar.'),
        errorBox,
        el('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:0.625rem;' }, [backBtn, paidBtn])
      );
      tick();
      qrisTimer = setInterval(tick, 500);
      backBtn.focus();
    }

    function renderQrisExpired() {
      clearInterval(qrisTimer);
      clearNode(modalContainer);
      const retryBtn = el('button', { type: 'button', className: 'btn btn-primary', onClick: () => renderQrisStep() }, 'Buat QR Baru');
      modalContainer.append(
        el('h2', { style: 'margin:0;font-size:1.25rem;' }, 'Waktu habis, pembayaran dibatalkan'),
        el('div', { className: 'alert alert-error', role: 'alert' }, 'Transaksi belum disimpan dan keranjang masih ada. Cek uang masuk dulu. Kalau sudah masuk, buat QR baru lalu tekan Sudah Dibayar tanpa minta pelanggan scan lagi.'),
        el('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:0.625rem;' }, [
          el('button', { type: 'button', className: 'btn btn-muted', onClick: () => renderPaymentForm() }, 'Ganti Metode'),
          retryBtn,
        ])
      );
      retryBtn.focus();
    }

    function renderReceiptStep(order) {
      clearNode(modalContainer);
      modalContainer.append(
        el('div', { style: 'display:flex;align-items:center;justify-content:space-between;' }, [
          el('h2', { style: 'margin:0;font-size:1.25rem;' }, 'Pembayaran Berhasil'),
          el('span', { className: 'badge badge-paid' }, 'Lunas'),
        ]),
        buildReceiptElement(order),
        buildPrinterSettings(),
        el('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:0.625rem;' }, [
          el('button', {
            type: 'button',
            className: 'btn btn-outline',
            onClick: () => printOrderReceipt(order),
          }, 'Cetak Struk (58mm)'),
          el('button', {
            type: 'button',
            className: 'btn btn-primary',
            onClick: () => closeModal(),
          }, 'Pesanan Baru'),
        ])
      );
      if (getPrinterSettings().auto) printOrderReceipt(order, { auto: true });
    }

    renderPaymentForm();
    openModal(modalContainer, { narrow: true, ariaLabel: 'Pembayaran pesanan' });
  }

  function renderCatalog() {
    clearNode(catalogPane);
    const categories = getCategories();
    if (!categories.includes(activeCategory)) activeCategory = 'Semua';

    const auth = getAuthState();
    const roleLabel = auth.isOwner ? 'Owner' : 'Kasir';
    const userName = auth.profile?.name || roleLabel;

    const mobileHero = el('div', { className: 'mobile-pos-hero' }, [
      el('div', { className: 'mobile-hero-top' }, [
        el('h1', { className: 'mobile-hero-brand' }, [
          el('img', {
            className: 'mobile-brand-logo',
            src: './assets/logo-ambloy.png',
            alt: 'Ambloy Coffee',
            width: '720',
            height: '283',
          }),
        ]),
        el('button', {
          type: 'button',
          className: 'mobile-account-trigger',
          'aria-label': `Buka menu navigasi (${userName}, ${roleLabel})`,
          onClick: () => {
            if (typeof openNavDrawer === 'function') openNavDrawer();
          },
        }, [
          el('span', { className: 'account-name' }, userName),
          createMenuIcon(16),
        ]),
      ]),
    ]);

    const catTabs = el('div', { className: 'category-tabs', role: 'tablist', 'aria-label': 'Kategori menu' },
      categories.map((cat) =>
        el('button', {
          type: 'button',
          role: 'tab',
          'aria-selected': activeCategory === cat ? 'true' : 'false',
          className: `cat-tab${activeCategory === cat ? ' is-active' : ''}`,
          onClick: () => {
            activeCategory = cat;
            renderCatalog();
          },
        }, cat)
      )
    );

    const mobileCatTiles = el('div', { className: 'mobile-cat-tiles', role: 'tablist', 'aria-label': 'Kategori menu' },
      categories.map((cat) =>
        el('button', {
          type: 'button',
          role: 'tab',
          'aria-selected': activeCategory === cat ? 'true' : 'false',
          className: `cat-tile${activeCategory === cat ? ' is-active' : ''}`,
          onClick: () => {
            activeCategory = cat;
            renderCatalog();
          },
        }, [
          el('span', { className: 'cat-tile-icon', 'aria-hidden': 'true' },
            createCategoryIllustration(cat === 'Semua' ? 'Kopi' : cat, 28)
          ),
          el('span', { className: 'cat-tile-label' }, cat),
        ])
      )
    );

    const searchInput = el('input', {
      id: 'kasir-search',
      className: 'input',
      type: 'search',
      value: searchQuery,
      placeholder: 'Cari menu...',
      'aria-label': 'Cari menu',
      onInput: (e) => {
        searchQuery = e.target.value;
        renderCatalogGridOnly();
      },
    });

    const sortSelect = el('select', {
      id: 'kasir-sort',
      className: 'select',
      'aria-label': 'Urutkan menu',
      onChange: (e) => {
        sortBy = e.target.value;
        renderCatalogGridOnly();
      },
    }, [
      el('option', { value: 'name-asc', selected: sortBy === 'name-asc' }, 'Nama'),
      el('option', { value: 'price-asc', selected: sortBy === 'price-asc' }, 'Termurah'),
      el('option', { value: 'price-desc', selected: sortBy === 'price-desc' }, 'Termahal'),
    ]);

    const topbar = el('div', { className: 'catalog-topbar' }, [
      catTabs,
      el('div', { className: 'search-sort-row' }, [
        el('div', { className: 'search-box' }, [
          el('span', { className: 'search-icon', 'aria-hidden': 'true' }, '⌕'),
          searchInput,
        ]),
        el('div', { className: 'sort-box' }, [sortSelect]),
      ]),
      mobileCatTiles,
    ]);

    const subrail = el('nav', { className: 'catalog-subrail', 'aria-label': 'Pintasan kategori' },
      categories.map((cat) =>
        el('button', {
          type: 'button',
          className: `subrail-btn${activeCategory === cat ? ' is-active' : ''}`,
          onClick: () => {
            activeCategory = cat;
            renderCatalog();
          },
        }, cat)
      )
    );

    const gridWrap = el('div', { className: 'catalog-grid-wrap' });

    function renderCatalogGridOnly() {
      clearNode(gridWrap);

      if (loading) {
        gridWrap.append(
          el('p', { className: 'loading-text', role: 'status' }, 'Memuat daftar menu Ambloy...'),
          el('div', { className: 'skeleton-grid' }, Array.from({ length: 6 }, () => el('div', { className: 'skeleton-card' })))
        );
        return;
      }

      if (errorMessage) {
        gridWrap.append(
          el('div', { className: 'state-box' }, [
            el('h2', { className: 'state-title' }, 'Gagal memuat menu'),
            el('p', { className: 'state-desc' }, errorMessage),
            el('button', { type: 'button', className: 'btn btn-outline', onClick: () => loadProducts() }, 'Coba Lagi'),
          ])
        );
        return;
      }

      const filtered = getFilteredProducts();
      if (!filtered.length) {
        gridWrap.append(
          el('div', { className: 'state-box' }, [
            el('h2', { className: 'state-title' }, !searchQuery.trim() && activeCategory !== 'Semua' && products.length ? `${activeCategory} masih kosong` : 'Menu tidak ditemukan'),
            el('p', { className: 'state-desc' },
              !products.length
                ? 'Belum ada produk aktif. Owner dapat menambahkan menu pada halaman Menu.'
                : !searchQuery.trim() && activeCategory !== 'Semua'
                  ? `Belum ada menu di kategori ${activeCategory}.`
                  : 'Tidak ada menu yang cocok dengan pencarian atau kategori ini.'
            ),
            products.length
              ? el('button', {
                  type: 'button',
                  className: 'btn btn-outline',
                  onClick: () => {
                    searchQuery = '';
                    activeCategory = 'Semua';
                    renderCatalog();
                  },
                }, 'Tampilkan Semua Menu')
              : null,
          ])
        );
        return;
      }

      if (activeCategory === 'Semua' && !searchQuery.trim() && sortBy === 'name-asc') {
        const grouped = new Map();
        for (const catKey of ['Kopi', 'Non-Kopi', 'Makanan', 'Snack']) {
          grouped.set(catKey, []);
        }
        for (const p of filtered) {
          const catKey = normalizeCategory(p.category);
          grouped.get(catKey).push(p);
        }
        for (const [catName, items] of grouped.entries()) {
          if (!items.length) continue;
          gridWrap.append(
            el('section', {}, [
              el('div', { className: 'section-header-row' }, [
                el('h2', { className: 'section-heading' }, catName),
                el('button', {
                  type: 'button',
                  className: 'section-pill-btn',
                  onClick: () => {
                    activeCategory = catName;
                    renderCatalog();
                  },
                }, `Lihat ${catName}`),
              ]),
              el('div', { className: 'product-grid' }, items.map(buildProductCard)),
            ])
          );
        }
      } else {
        gridWrap.append(
          el('section', {}, [
            el('div', { className: 'section-header-row' }, [
              el('h2', { className: 'section-heading' }, activeCategory === 'Semua' ? 'Hasil Pencarian' : activeCategory),
              el('button', {
                type: 'button',
                className: 'section-pill-btn',
                onClick: () => {
                  searchQuery = '';
                  activeCategory = 'Semua';
                  renderCatalog();
                },
              }, 'Lihat Semua'),
            ]),
            el('div', { className: 'product-grid' }, filtered.map(buildProductCard)),
          ])
        );
      }
    }

    function buildProductCard(entry) {
      const ids = entry.variants.map((v) => v.product.id);
      const qtyMap = getProductQtyMap();
      const initialQty = ids.reduce((sum, id) => sum + (qtyMap.get(id) || 0), 0);
      const single = entry.variants[0].product;
      const catMeta = entry.hasSizes
        ? `${normalizeCategory(entry.category)} · ${entry.variants.map((v) => v.label).join('/')}`
        : normalizeCategory(entry.category);
      return el('article', { className: `product-card${initialQty > 0 ? ' in-cart' : ''}` }, [
        el('div', { className: 'product-media' }, [
          el('span', {
            className: 'product-cart-count tabular-nums',
            dataset: { productQtyId: ids.join(',') },
            hidden: initialQty <= 0,
            'aria-live': 'polite',
          }, initialQty > 0 ? `${initialQty}x` : ''),
          el('button', {
            type: 'button',
            className: 'product-open-btn',
            'aria-label': entry.hasSizes
              ? `Pilih ukuran dan catatan untuk ${entry.name}`
              : `Pilih detail dan catatan untuk ${entry.name}`,
            onClick: () => openProductDetailModal(entry),
          }, createProductImage(entry.name, entry.category, 160)),
          el('button', {
            type: 'button',
            className: 'product-quick-add',
            'aria-label': entry.hasSizes
              ? `Pilih ukuran ${entry.name}`
              : `Tambah ${entry.name} ke keranjang`,
            onClick: () => {
              if (entry.hasSizes) {
                openProductDetailModal(entry);
                return;
              }
              addToCart(single, 1, '');
              showToast(`+1 ${single.name}`);
            },
          }, '+'),
        ]),
        el('button', {
          type: 'button',
          className: 'product-info-btn',
          onClick: () => openProductDetailModal(entry),
        }, [
          el('span', { className: 'product-name' }, entry.name),
          el('span', { className: 'product-cat-meta' }, catMeta),
          el('span', { className: 'product-price' }, formatRupiah(entry.price)),
        ]),
      ]);
    }

    renderCatalogGridOnly();

    catalogPane.append(
      mobileHero,
      topbar,
      el('div', { className: 'catalog-body' }, [subrail, gridWrap])
    );
  }

  function attachSheetSwipe(handleBar) {
    let dragging = false;
    let startY = 0;
    let lastY = 0;
    let lastT = 0;
    let velocity = 0;
    let dy = 0;

    handleBar.addEventListener('pointerdown', (e) => {
      if (!mobileCartOpen || window.innerWidth > 820) return;
      if (e.target.closest('button')) return;
      dragging = true;
      startY = e.clientY;
      lastY = e.clientY;
      lastT = performance.now();
      velocity = 0;
      dy = 0;
      cartPane.style.transition = 'none';
      handleBar.setPointerCapture(e.pointerId);
    });

    handleBar.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const now = performance.now();
      const dt = Math.max(1, now - lastT);
      velocity = (e.clientY - lastY) / dt;
      lastY = e.clientY;
      lastT = now;

      const raw = e.clientY - startY;
      dy = raw < 0 ? -(Math.abs(raw) * 140 * 0.55) / (140 + 0.55 * Math.abs(raw)) : raw;
      cartPane.style.transform = `translateY(${dy}px)`;
    });

    const finishDrag = () => {
      if (!dragging) return;
      dragging = false;
      cartPane.style.transition = '';
      cartPane.style.transform = '';
      if (dy > 90 || velocity > 0.35) {
        mobileCartOpen = false;
        renderCart();
      }
    };

    handleBar.addEventListener('pointerup', finishDrag);
    handleBar.addEventListener('pointercancel', finishDrag);
  }

  function renderCart() {
    clearNode(cartPane);
    clearNode(mobileBar);

    const cart = getCart();
    const { count, total } = getCartTotals();

    cartPane.classList.toggle('is-open', mobileCartOpen);
    cartBackdrop.hidden = !mobileCartOpen;

    const sheetHandleBar = el('div', { className: 'cart-sheet-handle-bar' }, [
      el('span', { className: 'cart-sheet-pill', 'aria-hidden': 'true' }),
      el('div', { className: 'cart-sheet-head-row' }, [
        el('strong', { style: 'font-size:1rem;' }, `Keranjang (${count} item)`),
        el('button', {
          type: 'button',
          className: 'btn btn-muted btn-sm',
          onClick: () => {
            mobileCartOpen = false;
            renderCart();
          },
        }, 'Tutup'),
      ]),
    ]);
    attachSheetSwipe(sheetHandleBar);

    const customerBtn = el('button', {
      type: 'button',
      className: 'btn btn-muted btn-sm',
      onClick: () => {
        showCustomerInput = !showCustomerInput;
        renderCart();
      },
    }, cart.customer ? `Meja: ${cart.customer}` : '+ Pelanggan / Meja');

    const headerChildren = [
      el('div', { className: 'cart-top-actions' }, [
        el('button', {
          type: 'button',
          className: 'btn btn-danger-soft btn-sm',
          disabled: cart.items.length === 0,
          onClick: () => {
            clearCart();
            showToast('Keranjang dikosongkan');
          },
        }, 'Kosongkan'),
        customerBtn,
      ]),
    ];

    if (showCustomerInput) {
      const custInput = el('input', {
        id: 'cart-customer-input',
        className: 'input',
        type: 'text',
        maxlength: '60',
        value: cart.customer,
        placeholder: 'Nama pelanggan atau no. meja',
        'aria-label': 'Nama pelanggan atau nomor meja',
        onInput: (e) => {
          setCustomer(e.target.value, { notify: false });
          customerBtn.textContent = e.target.value.trim()
            ? `Meja: ${e.target.value.trim()}`
            : '+ Pelanggan / Meja';
        },
      });
      headerChildren.push(el('div', { className: 'cart-customer-row' }, [custInput]));
    }

    const itemsBox = el('div', { className: `cart-items${cart.items.length ? '' : ' is-empty'}` });
    if (!cart.items.length) {
      itemsBox.append(
        el('div', { className: 'state-box', style: 'margin-top:0.5rem;' }, [
          el('p', { className: 'state-title' }, 'Keranjang masih kosong'),
          el('p', { className: 'state-desc' }, 'Ketuk tombol + pada kartu menu untuk menambah pesanan dengan cepat.'),
        ]),
        el('img', {
          className: 'cart-empty-art',
          src: './assets/barista.svg',
          alt: '',
          width: '1500',
          height: '996',
          'aria-hidden': 'true',
        })
      );
    } else {
      for (const it of cart.items) {
        itemsBox.append(
          el('div', { className: 'cart-item' }, [
            el('div', { className: 'cart-thumb' }, [
              createProductImage(it.name, it.category, 28),
              el('span', { className: 'cart-qty-badge tabular-nums' }, String(it.qty)),
            ]),
            el('div', { className: 'cart-item-body' }, [
              el('span', { className: 'cart-item-title' }, it.name),
              it.note ? el('span', { className: 'cart-item-note' }, it.note) : null,
              el('div', { className: 'cart-stepper' }, [
                el('button', {
                  type: 'button',
                  className: 'stepper-btn',
                  'aria-label': `Kurangi ${it.name}`,
                  onClick: () => updateCartItemQty(it.key, -1),
                }, '−'),
                el('span', { className: 'stepper-qty' }, String(it.qty)),
                el('button', {
                  type: 'button',
                  className: 'stepper-btn',
                  'aria-label': `Tambah ${it.name}`,
                  onClick: () => updateCartItemQty(it.key, 1),
                }, '+'),
              ]),
            ]),
            el('div', { className: 'cart-item-right' }, [
              el('span', { className: 'cart-line-price' }, formatRupiah(it.price * it.qty)),
              el('button', {
                type: 'button',
                className: 'cart-note-btn',
                onClick: () => openEditNoteModal(it),
              }, it.note ? 'Ubah catatan' : '+ Catatan'),
            ]),
          ])
        );
      }
    }

    const footer = el('div', { className: 'cart-footer' }, [
      el('div', { className: 'cart-total-row' }, [
        el('div', {}, [
          el('div', { className: 'cart-total-label' }, 'Total'),
          el('div', { className: 'cart-total-count' }, `${count} item`),
        ]),
        el('div', { className: 'cart-total-amount' }, formatRupiah(total)),
      ]),
      el('button', {
        type: 'button',
        className: 'btn btn-primary btn-block',
        disabled: cart.items.length === 0,
        onClick: () => openPaymentModal(),
      }, 'Bayar'),
    ]);

    cartPane.append(
      sheetHandleBar,
      el('div', { className: 'cart-header' }, headerChildren),
      itemsBox,
      footer
    );

    mobileBar.hidden = false;
    mobileBar.append(
      el('button', {
        type: 'button',
        className: 'mobile-cart-icon-btn',
        'aria-label': `Keranjang pesanan (${count} item, total ${formatRupiah(total)})`,
        'aria-expanded': mobileCartOpen ? 'true' : 'false',
        onClick: () => {
          mobileCartOpen = !mobileCartOpen;
          renderCart();
        },
      }, [
        el('span', { className: 'mobile-cart-icon-wrap' }, [
          createCartIcon(27),
          count > 0
            ? el('span', { className: 'mobile-cart-badge tabular-nums' }, String(count))
            : null,
        ]),
        count > 0
          ? el('span', { className: 'mobile-cart-total tabular-nums' }, formatRupiah(total))
          : null,
      ]),
      el('div', { className: 'mobile-bar-actions' }, [
        el('button', {
          type: 'button',
          className: 'mobile-meja-btn',
          onClick: () => openCustomerModal(),
        }, cart.customer ? cart.customer : '+ Meja / Pelanggan'),
        el('button', {
          type: 'button',
          className: 'btn btn-primary btn-sm mobile-pay-btn',
          disabled: cart.items.length === 0,
          onClick: () => openPaymentModal(),
        }, 'Bayar'),
      ])
    );
  }

  async function loadProducts() {
    loading = true;
    errorMessage = '';
    renderCatalog();
    try {
      products = await fetchProducts({ includeInactive: false });
      // Extra Shot dijual sebagai tambahan di jendela menu kopi, bukan kartu sendiri.
      extraShotProduct = products.find((p) => p.name.trim().toLowerCase() === 'extra shot') || null;
      menuEntries = groupProductsBySize(products.filter((p) => p !== extraShotProduct));
    } catch (err) {
      errorMessage = err?.message || 'Tidak dapat terhubung ke database.';
    } finally {
      loading = false;
      renderCatalog();
    }
  }

  renderCart();
  loadProducts();

  return () => {
    unsubscribe();
    document.removeEventListener('keydown', onDocumentKeyDown);
  };
}
