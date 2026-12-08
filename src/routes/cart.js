const express = require('express');
const { requireLogin } = require('../middleware');

const MAX_QTY = 99;

// Whole numbers written with digits only, so "-1", "2.5", "1e3" and "abc" are all refused.
function parseQuantity(value, min) {
  const text = String(value ?? '').trim();
  if (!/^\d{1,3}$/.test(text)) return null;
  const n = Number.parseInt(text, 10);
  return n >= min && n <= MAX_QTY ? n : null;
}

function parseId(value) {
  const text = String(value ?? '').trim();
  return /^\d{1,9}$/.test(text) ? Number.parseInt(text, 10) : null;
}

// Plain cart. Everything here is the secure behaviour: the cart belongs to the logged-in
// user, the quantity is validated, and prices are always read from the products table,
// never from the request. Any later cart challenge would be built as a vulnerable/secure
// pair on vulns/select.js, with this code as the secure half.
function cartRoutes(config, db) {
  const router = express.Router();

  const badRequest = (res, message) =>
    res.status(400).render('error', { title: 'Bad request', message });

  const cartFor = (userId) =>
    db
      .prepare(
        `SELECT products.id, products.name, products.category, products.price_cents,
                cart_items.quantity
         FROM cart_items JOIN products ON products.id = cart_items.product_id
         WHERE cart_items.user_id = ? ORDER BY products.id`
      )
      .all(userId);

  router.get('/cart', requireLogin, (req, res) => {
    const items = cartFor(res.locals.user.id);
    const totalCents = items.reduce((sum, i) => sum + i.price_cents * i.quantity, 0);
    res.render('cart', { title: 'Your cart', items, totalCents });
  });

  router.post('/cart/add', requireLogin, (req, res, next) => {
    const productId = parseId(req.body.product_id);
    const quantity = parseQuantity(req.body.quantity ?? '1', 1);
    if (productId === null || quantity === null) {
      return badRequest(res, 'Please choose a valid product and a quantity from 1 to 99.');
    }
    if (!db.prepare('SELECT id FROM products WHERE id = ?').get(productId)) return next();

    db.prepare(
      `INSERT INTO cart_items (user_id, product_id, quantity) VALUES (?, ?, ?)
       ON CONFLICT (user_id, product_id)
       DO UPDATE SET quantity = MIN(quantity + excluded.quantity, ?)`
    ).run(res.locals.user.id, productId, quantity, MAX_QTY);
    res.redirect('/cart');
  });

  router.post('/cart/update', requireLogin, (req, res) => {
    const productId = parseId(req.body.product_id);
    const quantity = parseQuantity(req.body.quantity, 0);
    if (productId === null || quantity === null) {
      return badRequest(res, 'Please enter a quantity from 0 to 99.');
    }
    const userId = res.locals.user.id;
    if (quantity === 0) {
      db.prepare('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?').run(userId, productId);
    } else {
      db.prepare('UPDATE cart_items SET quantity = ? WHERE user_id = ? AND product_id = ?').run(
        quantity,
        userId,
        productId
      );
    }
    res.redirect('/cart');
  });

  router.post('/cart/remove', requireLogin, (req, res) => {
    const productId = parseId(req.body.product_id);
    if (productId === null) return badRequest(res, 'Unknown product.');
    db.prepare('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?').run(
      res.locals.user.id,
      productId
    );
    res.redirect('/cart');
  });

  router.post('/cart/checkout', requireLogin, (req, res) => {
    const userId = res.locals.user.id;

    const orderId = db.transaction(() => {
      const items = cartFor(userId);
      if (items.length === 0) return null;

      // The total is worked out here from the database prices.
      const total = items.reduce((sum, i) => sum + i.price_cents * i.quantity, 0);
      const id = db
        .prepare('INSERT INTO orders (user_id, status, total_cents) VALUES (?, ?, ?)')
        .run(userId, 'processing', total).lastInsertRowid;
      const insertItem = db.prepare(
        'INSERT INTO order_items (order_id, product_id, quantity) VALUES (?, ?, ?)'
      );
      for (const i of items) insertItem.run(id, i.id, i.quantity);
      db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(userId);
      return Number(id);
    })();

    res.redirect(orderId ? `/orders/${orderId}` : '/cart');
  });

  return router;
}

module.exports = cartRoutes;
