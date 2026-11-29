const express = require('express');
const { requireLogin } = require('../middleware');

function orderRoutes(config, db) {
  const router = express.Router();

  router.get('/orders', requireLogin, (req, res) => {
    const orders = db
      .prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC')
      .all(res.locals.user.id);
    res.render('orders', { title: 'My orders', orders });
  });

  router.get('/orders/:id', requireLogin, (req, res, next) => {
    const id = Number.parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return next();

    // Ownership is enforced in the query. The IDOR challenge (phase 3) replaces
    // this with a vulnerable/secure pair built on vulns/select.js.
    const order = db
      .prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?')
      .get(id, res.locals.user.id);
    if (!order) return next();

    const items = db
      .prepare(
        `SELECT products.name, products.price_cents, order_items.quantity
         FROM order_items JOIN products ON products.id = order_items.product_id
         WHERE order_items.order_id = ?`
      )
      .all(id);
    res.render('order', { title: `Order #${order.id}`, order, items });
  });

  return router;
}

module.exports = orderRoutes;
