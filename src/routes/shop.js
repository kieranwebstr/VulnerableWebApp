const express = require('express');

function shopRoutes(config, db) {
  const router = express.Router();

  router.get('/', (req, res) => {
    const category = typeof req.query.category === 'string' ? req.query.category : '';
    const categories = db
      .prepare('SELECT DISTINCT category FROM products ORDER BY category')
      .all()
      .map((r) => r.category);
    const products = category
      ? db.prepare('SELECT * FROM products WHERE category = ? ORDER BY id').all(category)
      : db.prepare('SELECT * FROM products ORDER BY id').all();
    res.render('home', { title: 'Home', products, categories, category });
  });

  router.get('/search', (req, res) => {
    const q = String(req.query.q || '').slice(0, 100);
    const like = `%${q}%`;
    const products = db
      .prepare('SELECT * FROM products WHERE name LIKE ? OR description LIKE ? ORDER BY id')
      .all(like, like);
    res.render('search', { title: 'Search', q, products });
  });

  router.get('/products/:id', (req, res, next) => {
    const id = Number.parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return next();
    const product = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
    if (!product) return next();
    const reviews = db
      .prepare(
        `SELECT reviews.body, reviews.created_at, users.username
         FROM reviews JOIN users ON users.id = reviews.user_id
         WHERE reviews.product_id = ? ORDER BY reviews.id`
      )
      .all(id);
    res.render('product', { title: product.name, product, reviews });
  });

  return router;
}

module.exports = shopRoutes;
