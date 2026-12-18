import { STORE_NAME } from '../config.js';
import { isSupabaseConfigured } from '../supabase.js';
import { signInWithPassword, enterPreviewMode } from '../auth.js';
import { el, clearNode } from '../utils.js';

export function renderLoginPage(container, { onSuccess }) {
  clearNode(container);

  const configured = isSupabaseConfigured();
  const errorBox = el('div', { className: 'alert alert-error', role: 'alert', hidden: true });

  const emailInput = el('input', {
    id: 'login-email',
    className: 'input',
    type: 'email',
    inputmode: 'email',
    autocomplete: 'email',
    required: true,
    placeholder: 'kasir@ambloy.id',
  });

  const passInput = el('input', {
    id: 'login-password',
    className: 'input',
    type: 'password',
    autocomplete: 'current-password',
    required: true,
    placeholder: 'Masukkan password',
  });

  const submitBtn = el('button', {
    type: 'submit',
    className: 'btn btn-primary btn-block',
  }, 'Masuk ke Kasir');

  const form = el('form', {
    className: 'login-form',
    onSubmit: async (e) => {
      e.preventDefault();
      errorBox.hidden = true;
      errorBox.textContent = '';

      if (!configured) {
        errorBox.textContent = 'Supabase belum dikonfigurasi di js/config.js. Gunakan Mode Pratinjau Lokal di bawah untuk menguji antarmuka.';
        errorBox.hidden = false;
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = 'Memeriksa akun...';
      try {
        await signInWithPassword(emailInput.value.trim(), passInput.value);
        onSuccess();
      } catch (err) {
        errorBox.textContent = err?.message || 'Gagal masuk. Periksa email dan password.';
        errorBox.hidden = false;
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Masuk ke Kasir';
      }
    },
  }, [
    errorBox,
    el('div', { className: 'field' }, [
      el('label', { className: 'field-label', for: 'login-email' }, 'Email'),
      emailInput,
    ]),
    el('div', { className: 'field' }, [
      el('label', { className: 'field-label', for: 'login-password' }, 'Password'),
      passInput,
    ]),
    submitBtn,
  ]);

  const previewSection = !configured
    ? el('div', { style: 'display:flex;flex-direction:column;gap:0.625rem;' }, [
        el('div', { className: 'alert alert-info' }, [
          el('div', {}, [
            el('strong', {}, 'Mode Pratinjau Lokal: '),
            'js/config.js belum diisi kredensial Supabase. Pilih peran di bawah untuk langsung mencoba POS.',
          ]),
        ]),
        el('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:0.5rem;' }, [
          el('button', {
            type: 'button',
            className: 'btn btn-outline btn-sm',
            onClick: () => {
              enterPreviewMode('kasir');
              onSuccess();
            },
          }, 'Pratinjau Kasir'),
          el('button', {
            type: 'button',
            className: 'btn btn-secondary btn-sm',
            onClick: () => {
              enterPreviewMode('owner');
              onSuccess();
            },
          }, 'Pratinjau Owner'),
        ]),
      ])
    : null;

  const card = el('section', { className: 'login-card', 'aria-labelledby': 'login-heading' }, [
    el('img', { className: 'brand-logo', src: './assets/logo-ambloy.png', alt: 'Logo Ambloy Coffee', width: '720', height: '283' }),
    el('div', { className: 'brand-header' }, [
      el('div', {}, [
        el('h1', { id: 'login-heading', className: 'brand-title' }, `POS ${STORE_NAME}`),
        el('p', { className: 'brand-subtitle' }, 'Masuk dengan akun kasir atau owner'),
      ]),
    ]),
    form,
    previewSection,
  ]);

  container.appendChild(el('div', { className: 'login-page' }, card));
}
