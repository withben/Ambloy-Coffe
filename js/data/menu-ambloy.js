/**
 * Daftar menu Ambloy Coffee, disalin dari "Menu Coffee Shop" (PDF).
 * Harga dalam rupiah penuh (13K = 13000).
 * Item dengan satu harga memakai `price`; item dengan ukuran memakai `sizes`.
 */

const K = (n) => n * 1000;
const sized = (m, xl) => [
  { label: 'M', price: K(m) },
  { label: 'XL', price: K(xl) },
];

export const MENU_CATEGORIES = [
  { id: 'coffee', name: 'Coffee' },
  { id: 'non-coffee', name: 'Non Coffee' },
  { id: 'add-ons', name: 'Add-ons' },
  { id: 'snack', name: 'Snack' },
];

export const MENU_ITEMS = [
  // Coffee
  { id: 'americano', category: 'coffee', name: 'Americano', sizes: sized(13, 18) },
  { id: 'americano-yuzu', category: 'coffee', name: 'Americano Yuzu', sizes: sized(15, 20) },
  { id: 'americano-lemon', category: 'coffee', name: 'Americano Lemon', sizes: sized(13, 20) },
  { id: 'vietnam-coffee', category: 'coffee', name: 'Vietnam Coffee', sizes: sized(15, 18) },
  { id: 'dolce-coffee', category: 'coffee', name: 'Dolce Coffee', sizes: sized(15, 20) },
  { id: 'coffee-latte', category: 'coffee', name: 'Coffee Latte', sizes: sized(15, 20) },
  { id: 'aren-latte', category: 'coffee', name: 'Aren Latte', sizes: sized(15, 20) },
  { id: 'vanilla-latte', category: 'coffee', name: 'Vanilla Latte', sizes: sized(15, 20) },
  { id: 'caramel-latte', category: 'coffee', name: 'Caramel Latte', sizes: sized(15, 20) },
  { id: 'salt-caramel-latte', category: 'coffee', name: 'Salt Caramel Latte', sizes: sized(15, 22) },
  { id: 'hazelnuts-latte', category: 'coffee', name: 'Hazelnuts Latte', sizes: sized(17, 22) },
  { id: 'cappuccino', category: 'coffee', name: 'Cappuccino', sizes: sized(15, 20) },
  { id: 'moccacino', category: 'coffee', name: 'Moccacino', sizes: sized(15, 20) },
  { id: 'butterscotch', category: 'coffee', name: 'Butterscotch', sizes: sized(15, 20) },

  { id: 'tubruk', category: 'coffee', name: 'Tubruk', price: K(6) },

  // Non Coffee
  { id: 'lemon-tea', category: 'non-coffee', name: 'Lemon Tea', sizes: sized(13, 18) },
  { id: 'lychee-tea', category: 'non-coffee', name: 'Lychee Tea', sizes: sized(13, 18) },
  { id: 'milk-green-tea', category: 'non-coffee', name: 'Milk Green Tea', sizes: sized(15, 20) },
  { id: 'blue-mojito', category: 'non-coffee', name: 'Blue Mojito', sizes: sized(15, 20) },
  { id: 'watermelon-mojito', category: 'non-coffee', name: 'Watermelon Mojito', sizes: sized(15, 20) },
  { id: 'chocolate', category: 'non-coffee', name: 'Chocolate', sizes: sized(15, 20) },
  { id: 'redvelvet', category: 'non-coffee', name: 'Redvelvet', sizes: sized(15, 20) },
  { id: 'matcha', category: 'non-coffee', name: 'Matcha', sizes: sized(15, 20) },
  { id: 'mineral', category: 'non-coffee', name: 'Mineral', price: K(5) },
  { id: 'es-teh', category: 'non-coffee', name: 'Es Teh', price: K(5) },

  // Add-ons
  { id: 'extra-shot', category: 'add-ons', name: 'Extra Shot', price: K(5) },

  // Snack
  { id: 'mix-platter-a', category: 'snack', name: 'Mix Platter A', price: K(25) },
  { id: 'mix-platter-b', category: 'snack', name: 'Mix Platter B', price: K(35) },
  { id: 'french-fries', category: 'snack', name: 'French Fries', price: K(15) },
  { id: 'sosis', category: 'snack', name: 'Sosis', price: K(15) },
  { id: 'nugget', category: 'snack', name: 'Nugget', price: K(15) },
];
