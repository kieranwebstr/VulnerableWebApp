const { hashPassword } = require('../auth/password');

// All data here is fictional.
const USERS = [
  { username: 'admin', email: 'admin@hackazon.test', password: 'Adm1n-not-guessable-4f9c', role: 'admin' },
  { username: 'alice', email: 'alice@hackazon.test', password: 'alice-demo-pw', role: 'customer' },
  { username: 'bob', email: 'bob@hackazon.test', password: 'bob-demo-pw', role: 'customer' },
];

const PRODUCTS = [
  // Keep ids 1-8 in this order: the seeded orders and reviews below refer to them by position.
  ['Anti-Theft Laptop Backpack', 'Hidden zips, an RFID-blocking pocket and a padded 16-inch laptop sleeve.', 5999, 'Apparel'],
  ['Hacker Hoodie', 'Heavyweight black hoodie with a terminal prompt printed on the back.', 4499, 'Apparel'],
  ['Webcam Privacy Covers (3-pack)', 'Ultra-thin sliding covers that fit most laptops, tablets and monitors.', 899, 'Gadgets'],
  ['Mechanical Keyboard', 'Compact 75% layout with hot-swappable switches.', 8999, 'Electronics'],
  ['USB-C Hub', 'Seven ports including HDMI and an SD card reader.', 4599, 'Electronics'],
  ['Hardware Security Key', 'FIDO2 key for phishing-resistant two-factor login. Works over USB-C and NFC.', 2999, 'Gadgets'],
  ['Smart LED Desk Lamp', 'Dimmable lamp with a warm and a cool light setting.', 3999, 'Home & Office'],
  ['Terminal Error Mug Set', 'Set of four stoneware mugs printed with classic error messages.', 2799, 'Home & Office'],
  ['Break It to Fix It: Practical Web Security', 'A hands-on guide to finding and fixing common web application flaws.', 3499, 'Books'],
  ['Packet Analysis for Beginners', 'Learn to read network traffic with worked, step-by-step examples.', 2999, 'Books'],
  ['Lock Picking Practice Kit', 'Transparent practice locks and a starter tool set for the hobbyist.', 2499, 'Gadgets'],
  ['Debugging Rubber Duck', 'Explain your code to it. It never judges. Includes a tiny sticker pack.', 799, 'Home & Office'],
];

// [username, product names with quantities, status]
const ORDERS = [
  ['alice', [[1, 1], [2, 2]], 'delivered'],
  ['alice', [[4, 1]], 'shipped'],
  ['bob', [[5, 1], [6, 1]], 'processing'],
  ['admin', [[7, 1]], 'delivered'],
];

const REVIEWS = [
  [1, 'alice', 'Great bag, the hidden zips make me feel safe on the train.'],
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
