import { generateUuidV4 } from './utils.js';

const CART_STORAGE_KEY = 'ambloy_pos_cart_v1';

let cartState = loadCartState();
const listeners = new Set();

function freshCart() {
  return {
    clientRef: generateUuidV4(),
    customer: '',
    items: [],
  };
}

function loadCartState() {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return freshCart();
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.items)) return freshCart();
    return {
      clientRef: parsed.clientRef || generateUuidV4(),
      customer: typeof parsed.customer === 'string' ? parsed.customer : '',
      items: parsed.items,
    };
  } catch {
    return freshCart();
  }
}

function persistAndNotify() {
  try {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cartState));
  } catch {
    // Abaikan jika storage penuh
  }
  for (const fn of listeners) fn(cartState);
}

export function subscribeCart(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getCart() {
  return cartState;
}

export function getCartTotals() {
  let count = 0;
  let total = 0;
  for (const it of cartState.items) {
    count += it.qty;
    total += it.price * it.qty;
  }
  return { count, total };
}

export function setCustomer(customer, { notify = true } = {}) {
  cartState = { ...cartState, customer: String(customer || '') };
  try {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cartState));
  } catch {
    // Abaikan jika storage penuh
  }
  if (notify) {
    for (const fn of listeners) fn(cartState);
  }
}

export function addToCart(product, qty = 1, note = '') {
  const cleanNote = String(note || '').trim();
  const amount = Math.max(1, Number(qty) || 1);
  const existingIdx = cartState.items.findIndex(
    (it) => it.product_id === product.id && (it.note || '') === cleanNote
  );

  const nextItems = [...cartState.items];
  if (existingIdx >= 0) {
    nextItems[existingIdx] = {
      ...nextItems[existingIdx],
      qty: nextItems[existingIdx].qty + amount,
    };
  } else {
    nextItems.push({
      key: `${product.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      product_id: product.id,
      name: product.name,
      category: product.category,
      price: product.price,
      qty: amount,
      note: cleanNote,
    });
  }

  cartState = { ...cartState, items: nextItems };
  persistAndNotify();
}

export function updateCartItemQty(itemKey, delta) {
  const nextItems = [];
  for (const it of cartState.items) {
    if (it.key !== itemKey) {
      nextItems.push(it);
      continue;
    }
    const nextQty = it.qty + delta;
    if (nextQty > 0) {
      nextItems.push({ ...it, qty: nextQty });
    }
  }
  cartState = { ...cartState, items: nextItems };
  persistAndNotify();
}

export function updateCartItemNote(itemKey, newNote) {
  const clean = String(newNote || '').trim();
  const nextItems = cartState.items.map((it) =>
    it.key === itemKey ? { ...it, note: clean } : it
  );
  cartState = { ...cartState, items: nextItems };
  persistAndNotify();
}

export function clearCart() {
  cartState = freshCart();
  persistAndNotify();
}
