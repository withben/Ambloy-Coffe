import { STORE_NAME } from './config.js';
import { restoreSession, getAuthState, signOut } from './auth.js';
import { parseHashRoute, navigateTo } from './router.js';
import { renderLoginPage } from './pages/login.js';
import { renderKasirPage } from './pages/kasir.js';
import { renderShiftPage } from './pages/shift.js';
import { renderRiwayatPage } from './pages/riwayat.js';
import { renderStokPage } from './pages/stok.js';
import { renderLaporanPage } from './pages/laporan.js';
import { renderMenuPage } from './pages/menu.js';
import { el, clearNode, showToast, createMenuIcon } from './utils.js';

let activeCleanup = null;
let navDrawerOpen = false;
let navDrawerBackdrop = null;
let navDrawerPanel = null;
let navDrawerKeyBound = false;

function cleanupLegacyTheme() {
  document.documentElement.classList.remove('dark');
  try {
    window.localStorage.removeItem('ambloy_theme_v1');
  } catch {
    // Abaikan jika storage tidak tersedia
  }
}

function getNavItems(auth) {
  const items = [
    { route: 'kasir', label: 'Kasir' },
    { route: 'shift', label: 'Shift' },
    { route: 'riwayat', label: 'Riwayat' },
    { route: 'stok', label: 'Stok' },
  ];
  if (auth.isOwner) {
    items.push({ route: 'laporan', label: 'Laporan' });
    items.push({ route: 'menu', label: 'Menu' });
  }
  return items;
}

function ensureNavDrawerHosts() {
  if (!navDrawerBackdrop) {
    navDrawerBackdrop = el('div', {
      id: 'nav-drawer-backdrop',
      className: 'nav-drawer-backdrop',
      hidden: true,
      onClick: () => closeNavDrawer(),
    });
    document.body.appendChild(navDrawerBackdrop);
  }
  if (!navDrawerPanel) {
    navDrawerPanel = el('aside', {
      id: 'nav-drawer',
      className: 'nav-drawer',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': 'Menu navigasi Ambloy Coffe',
      tabindex: '-1',
    });
    document.body.appendChild(navDrawerPanel);
  }
  if (!navDrawerKeyBound) {
    navDrawerKeyBound = true;
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && navDrawerOpen) {
        const modalRoot = document.getElementById('modal-root');
        if (modalRoot && !modalRoot.hidden) return;
        e.preventDefault();
        closeNavDrawer();
      }
    });
  }
}

function closeNavDrawer() {
  navDrawerOpen = false;
  if (navDrawerBackdrop) navDrawerBackdrop.hidden = true;
  if (navDrawerPanel) navDrawerPanel.classList.remove('is-open');
}

function openNavDrawer() {
  const auth = getAuthState();
  if (!auth.isAuthenticated) return;
  renderNavDrawer();
  navDrawerOpen = true;
  if (navDrawerBackdrop) navDrawerBackdrop.hidden = false;
  if (navDrawerPanel) {
    navDrawerPanel.classList.add('is-open');
    window.requestAnimationFrame(() => navDrawerPanel.focus());
  }
}

function renderNavDrawer() {
  ensureNavDrawerHosts();
  const auth = getAuthState();
  const route = parseHashRoute();

  if (!auth.isAuthenticated || route === 'login') {
    closeNavDrawer();
    clearNode(navDrawerPanel);
    return;
  }

  clearNode(navDrawerPanel);
  const roleLabel = auth.isOwner ? 'Owner' : 'Kasir';
  const navItems = getNavItems(auth);

  const navLinks = navItems.map((item) =>
    el('a', {
      href: `#${item.route}`,
      className: `drawer-nav-link${route === item.route ? ' is-active' : ''}`,
      'aria-current': route === item.route ? 'page' : null,
      onClick: () => closeNavDrawer(),
    }, item.label)
  );

  const logoutBtn = el('button', {
    type: 'button',
    className: 'btn btn-danger-soft btn-block',
    onClick: async () => {
      closeNavDrawer();
      await signOut();
      showToast('Anda telah keluar');
      navigateTo('login');
      renderCurrentRoute();
    },
  }, 'Keluar');

  navDrawerPanel.append(
    el('div', { className: 'drawer-header' }, [
      el('div', {}, [
        el('div', { className: 'drawer-brand' }, STORE_NAME),
        el('div', { className: 'drawer-user' }, `${auth.profile?.name || ''} · ${roleLabel}`),
      ]),
      el('button', {
        type: 'button',
        className: 'btn btn-muted btn-sm',
        onClick: () => closeNavDrawer(),
      }, 'Tutup'),
    ]),
    el('nav', { className: 'drawer-nav', 'aria-label': 'Menu samping' }, navLinks),
    el('div', { className: 'drawer-footer' }, [logoutBtn])
  );
}

function renderDock() {
  const dock = document.getElementById('app-dock');
  const shell = document.getElementById('app-root');
  if (!dock || !shell) return;

  const auth = getAuthState();
  const route = parseHashRoute();

  if (!auth.isAuthenticated || route === 'login') {
    dock.hidden = true;
    shell.classList.add('no-dock');
    clearNode(dock);
    return;
  }

  dock.hidden = false;
  shell.classList.remove('no-dock');
  clearNode(dock);

  const navLinks = getNavItems(auth).map((item) =>
    el('a', {
      href: `#${item.route}`,
      className: `dock-nav-btn${route === item.route ? ' is-active' : ''}`,
      'aria-current': route === item.route ? 'page' : null,
    }, item.label)
  );

  const userName = auth.profile?.name || 'Pengguna';
  const roleLabel = auth.isOwner ? 'Owner' : 'Kasir';

  const logoutBtn = el('button', {
    type: 'button',
    className: 'btn btn-outline btn-sm',
    onClick: async () => {
      await signOut();
      showToast('Anda telah keluar');
      navigateTo('login');
      renderCurrentRoute();
    },
  }, 'Keluar');

  dock.append(
    el('div', { className: 'dock-left' }, [
      el('a', { href: '#kasir', className: 'dock-brand', 'aria-label': `${STORE_NAME} Coffee, ke halaman Kasir` }, [
        el('img', {
          className: 'dock-brand-logo',
          src: './assets/logo-ambloy.png',
          alt: '',
          width: '720',
          height: '283',
        }),
      ]),
      el('div', { className: 'dock-nav' }, navLinks),
    ]),
    el('div', { className: 'dock-right' }, [
      el('div', { className: 'store-status' }, [
        el('span', { className: `status-dot${auth.isPreview ? ' is-preview' : ''}`, 'aria-hidden': 'true' }),
        el('span', { className: 'store-user' }, userName),
        el('span', { className: 'role-tag' }, auth.isPreview ? `${roleLabel} · Pratinjau` : roleLabel),
      ]),
      logoutBtn,
    ])
  );
}

function buildMobileSubpageHeader(auth) {
  const roleLabel = auth.isOwner ? 'Owner' : 'Kasir';
  const userName = auth.profile?.name || roleLabel;
  return el('div', { className: 'mobile-subpage-bar' }, [
    el('span', { className: 'mobile-subpage-brand' }, [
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
      className: 'mobile-subpage-menu-btn',
      'aria-label': `Buka menu navigasi (${userName}, ${roleLabel})`,
      onClick: () => openNavDrawer(),
    }, [
      el('span', { className: 'account-name' }, userName),
      createMenuIcon(16),
    ]),
  ]);
}

function renderCurrentRoute() {
  const main = document.getElementById('main-content');
  if (!main) return;

  if (typeof activeCleanup === 'function') {
    activeCleanup();
    activeCleanup = null;
  }

  closeNavDrawer();

  const auth = getAuthState();
  let route = parseHashRoute();

  if (!auth.isAuthenticated && route !== 'login') {
    navigateTo('login');
    route = 'login';
  } else if (auth.isAuthenticated && route === 'login') {
    navigateTo('kasir');
    route = 'kasir';
  }

  // Guard halaman khusus owner (F2, F7, Kriteria Penerimaan #2)
  if (auth.isAuthenticated && !auth.isOwner && (route === 'laporan' || route === 'menu')) {
    showToast('Halaman ini khusus untuk Owner.');
    navigateTo('kasir');
    route = 'kasir';
  }

  renderDock();
  renderNavDrawer();

  if (route === 'login') {
    document.title = `Masuk - POS ${STORE_NAME}`;
    renderLoginPage(main, {
      onSuccess: () => {
        navigateTo('kasir');
        renderCurrentRoute();
      },
    });
    return;
  }

  if (route === 'kasir') {
    document.title = `Kasir - POS ${STORE_NAME}`;
    activeCleanup = renderKasirPage(main, { openNavDrawer });
    return;
  }

  clearNode(main);
  const subHeader = buildMobileSubpageHeader(auth);
  const pageHost = el('div', { className: 'subpage-host' });
  main.append(subHeader, pageHost);

  if (route === 'shift') {
    document.title = `Shift - POS ${STORE_NAME}`;
    renderShiftPage(pageHost);
  } else if (route === 'riwayat') {
    document.title = `Riwayat - POS ${STORE_NAME}`;
    renderRiwayatPage(pageHost);
  } else if (route === 'stok') {
    document.title = `Stok Bahan - POS ${STORE_NAME}`;
    renderStokPage(pageHost);
  } else if (route === 'laporan') {
    document.title = `Laporan - POS ${STORE_NAME}`;
    activeCleanup = renderLaporanPage(pageHost);
  } else if (route === 'menu') {
    document.title = `Kelola Menu - POS ${STORE_NAME}`;
    renderMenuPage(pageHost);
  }
}

async function bootstrap() {
  cleanupLegacyTheme();
  await restoreSession();
  window.addEventListener('hashchange', () => renderCurrentRoute());
  renderCurrentRoute();
}

bootstrap();
