const { hashPassword } = require('../auth/password');

// All data here is fictional.
const USERS = [
  { username: 'admin', email: 'admin@shop.test', password: 'Adm1n-not-guessable-4f9c', role: 'admin' },
  { username: 'alice', email: 'alice@shop.test', password: 'alice-demo-pw', role: 'customer' },
  { username: 'bob', email: 'bob@shop.test', password: 'bob-demo-pw', role: 'customer' },
];

const PRODUCTS = [
  ['Trail Backpack 30L', 'Lightweight daypack with a padded laptop sleeve.', 5999, 'Outdoors'],
  ['Insulated Bottle', 'Keeps drinks cold for 24 hours or hot for 12.', 2499, 'Outdoors'],
  ['Camping Lantern', 'Rechargeable LED lantern with three brightness modes.', 3499, 'Outdoors'],
  ['Mechanical Keyboard', 'Compact 75% layout with hot-swappable switches.', 8999, 'Tech'],
  ['USB-C Hub', 'Seven ports including HDMI and an SD card reader.', 4599, 'Tech'],
  ['Wireless Mouse', 'Quiet-click ergonomic mouse, 12-month battery.', 2999, 'Tech'],
  ['Desk Lamp', 'Dimmable lamp with a warm and a cool light setting.', 3999, 'Home'],
  ['Ceramic Mug Set', 'Set of four stoneware mugs.', 2799, 'Home'],
];

// [username, product names with quantities, status]
const ORDERS = [
  ['alice', [[1, 1], [2, 2]], 'delivered'],
  ['alice', [[4, 1]], 'shipped'],
  ['bob', [[5, 1], [6, 1]], 'processing'],
  ['admin', [[7, 1]], 'delivered'],
];

const REVIEWS = [
  [1, 'alice', 'Great bag, comfortable on long walks.'],
  [4, 'bob', 'Typing feel is excellent for the price.'],
  [4, 'alice', 'Took a day to get used to the layout, now I love it.'],
];

function isSeeded(db) {
  return db.prepare('SELECT COUNT(*) AS n FROM users').get().n > 0;
}

function seed(db) {
  if (isSeeded(db)) return;

  const insertUser = db.prepare(
    'INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, ?, ?)'
  );
  const insertProduct = db.prepare(
    'INSERT INTO products (name, description, price_cents, category) VALUES (?, ?, ?, ?)'
  );
  const insertOrder = db.prepare(
    'INSERT INTO orders (user_id, status, total_cents) VALUES (?, ?, ?)'
  );
  const insertItem = db.prepare(
    'INSERT INTO order_items (order_id, product_id, quantity) VALUES (?, ?, ?)'
  );
  const insertReview = db.prepare(
    'INSERT INTO reviews (product_id, user_id, body) VALUES (?, ?, ?)'
  );

  db.transaction(() => {
    const userIds = {};
    for (const u of USERS) {
      userIds[u.username] = insertUser.run(u.username, u.email, hashPassword(u.password), u.role)
        .lastInsertRowid;
    }
    for (const p of PRODUCTS) insertProduct.run(...p);

    const priceOf = db.prepare('SELECT price_cents FROM products WHERE id = ?');
    for (const [username, items, status] of ORDERS) {
      const total = items.reduce((sum, [pid, qty]) => sum + priceOf.get(pid).price_cents * qty, 0);
      const orderId = insertOrder.run(userIds[username], status, total).lastInsertRowid;
      for (const [pid, qty] of items) insertItem.run(orderId, pid, qty);
    }
    for (const [pid, username, body] of REVIEWS) insertReview.run(pid, userIds[username], body);
  })();
}

module.exports = { seed };
