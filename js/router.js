const VALID_ROUTES = ['login', 'kasir', 'shift', 'riwayat', 'stok', 'laporan', 'menu'];

export function parseHashRoute() {
  const raw = window.location.hash.replace(/^#\/?/, '').trim().toLowerCase();
  return VALID_ROUTES.includes(raw) ? raw : 'kasir';
}

export function navigateTo(route) {
  const target = VALID_ROUTES.includes(route) ? route : 'kasir';
  if (window.location.hash !== `#${target}`) {
    window.location.hash = `#${target}`;
  }
}
