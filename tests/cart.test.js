const request = require('supertest');
const { makeApp } = require('./helpers');
const { hashPassword } = require('../src/auth/password');

async function loginAs(app, username, password) {
  const agent = request.agent(app);
  await agent.post('/login').type('form').send({ username, password });
  return agent;
}

const add = (agent, body) => agent.post('/cart/add').type('form').send(body);
const cartRows = (db, username) =>
  db
    .prepare(
      `SELECT cart_items.product_id, cart_items.quantity FROM cart_items
       JOIN users ON users.id = cart_items.user_id WHERE users.username = ? ORDER BY product_id`
    )
    .all(username);

describe('cart: access', () => {
  const { app } = makeApp();

  it('sends anonymous users to the login page', async () => {
    for (const res of [
      await request(app).get('/cart'),
      await request(app).post('/cart/add').type('form').send({ product_id: 1 }),
      await request(app).post('/cart/checkout'),
    ]) {
      expect(res.status).toBe(302);
      expect(res.headers.location).toBe('/login');
    }
  });
});

describe('cart: adding and changing items', () => {
  it('adds a product and shows it in the cart', async () => {
    const { app, db } = makeApp();
    const agent = await loginAs(app, 'alice', 'alice-demo-pw');
    const res = await add(agent, { product_id: 1, quantity: 2 });
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/cart');
    expect(cartRows(db, 'alice')).toEqual([{ product_id: 1, quantity: 2 }]);

    const page = await agent.get('/cart');
    expect(page.status).toBe(200);
    expect(page.text).toContain('Anti-Theft Laptop Backpack');
    expect(page.text).toContain('$119.98');
  });

  it('adds up the quantity when the same product is added twice', async () => {
    const { app, db } = makeApp();
    const agent = await loginAs(app, 'alice', 'alice-demo-pw');
    await add(agent, { product_id: 3, quantity: 1 });
    await add(agent, { product_id: 3, quantity: 4 });
    expect(cartRows(db, 'alice')).toEqual([{ product_id: 3, quantity: 5 }]);
  });

  it('refuses invalid quantities', async () => {
    const { app, db } = makeApp();
    const agent = await loginAs(app, 'alice', 'alice-demo-pw');
    for (const quantity of ['0', '-1', '2.5', '1e3', 'abc', '100', '']) {
      const res = await add(agent, { product_id: 1, quantity });
      expect(res.status).toBe(400);
    }
    expect(cartRows(db, 'alice')).toEqual([]);
  });

  it('refuses a missing or non-numeric product and returns 404 for an unknown one', async () => {
    const { app } = makeApp();
    const agent = await loginAs(app, 'alice', 'alice-demo-pw');
    expect((await add(agent, { quantity: 1 })).status).toBe(400);
    expect((await add(agent, { product_id: 'abc', quantity: 1 })).status).toBe(400);
    expect((await add(agent, { product_id: 9999, quantity: 1 })).status).toBe(404);
  });

  it('updates a quantity, and removes the item when it is set to 0', async () => {
    const { app, db } = makeApp();
    const agent = await loginAs(app, 'alice', 'alice-demo-pw');
    await add(agent, { product_id: 2, quantity: 1 });
    await agent.post('/cart/update').type('form').send({ product_id: 2, quantity: 3 });
    expect(cartRows(db, 'alice')).toEqual([{ product_id: 2, quantity: 3 }]);
    await agent.post('/cart/update').type('form').send({ product_id: 2, quantity: 0 });
    expect(cartRows(db, 'alice')).toEqual([]);
  });

  it('removes an item', async () => {
    const { app, db } = makeApp();
    const agent = await loginAs(app, 'alice', 'alice-demo-pw');
    await add(agent, { product_id: 2, quantity: 1 });
    await add(agent, { product_id: 3, quantity: 1 });
    await agent.post('/cart/remove').type('form').send({ product_id: 2 });
    expect(cartRows(db, 'alice')).toEqual([{ product_id: 3, quantity: 1 }]);
  });

  it('keeps each user\'s cart separate', async () => {
    const { app, db } = makeApp();
    db.prepare('INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, ?, ?)').run(
      'carol',
      'carol@hackazon.test',
      hashPassword('carol-demo-pw'),
      'customer'
    );
    const alice = await loginAs(app, 'alice', 'alice-demo-pw');
    await add(alice, { product_id: 1, quantity: 1 });

    const carol = await loginAs(app, 'carol', 'carol-demo-pw');
    const page = await carol.get('/cart');
    expect(page.text).toContain('Your cart is empty');
    expect(page.text).not.toContain('Anti-Theft Laptop Backpack');
  });
});

describe('cart: checkout', () => {
  it('turns the cart into an order priced from the database, then empties the cart', async () => {
    const { app, db } = makeApp();
    const agent = await loginAs(app, 'alice', 'alice-demo-pw');
    await add(agent, { product_id: 1, quantity: 2 }); // 2 x 59.99
    await add(agent, { product_id: 3, quantity: 1 }); // 1 x 8.99

    const res = await agent.post('/cart/checkout');
    expect(res.status).toBe(302);

    const order = db
      .prepare(
        `SELECT orders.* FROM orders JOIN users ON users.id = orders.user_id
         WHERE users.username = 'alice' ORDER BY orders.id DESC LIMIT 1`
      )
      .get();
    expect(order.total_cents).toBe(2 * 5999 + 899);
    expect(order.status).toBe('processing');
    expect(res.headers.location).toBe(`/orders/${order.id}`);

    const items = db
      .prepare('SELECT product_id, quantity FROM order_items WHERE order_id = ? ORDER BY product_id')
      .all(order.id);
    expect(items).toEqual([
      { product_id: 1, quantity: 2 },
      { product_id: 3, quantity: 1 },
    ]);
    expect(cartRows(db, 'alice')).toEqual([]);

    const detail = await agent.get(`/orders/${order.id}`);
    expect(detail.status).toBe(200);
  });

  it('ignores any price sent by the client', async () => {
    const { app, db } = makeApp();
    const agent = await loginAs(app, 'alice', 'alice-demo-pw');
    await add(agent, { product_id: 1, quantity: 1, price_cents: 1 });
    await agent.post('/cart/checkout').type('form').send({ total_cents: 1, price_cents: 1 });
    const order = db
      .prepare(
        `SELECT orders.total_cents FROM orders JOIN users ON users.id = orders.user_id
         WHERE users.username = 'alice' ORDER BY orders.id DESC LIMIT 1`
      )
      .get();
    expect(order.total_cents).toBe(5999);
  });

  it('does not create an order from an empty cart', async () => {
    const { app, db } = makeApp();
    const agent = await loginAs(app, 'alice', 'alice-demo-pw');
    const before = db.prepare('SELECT COUNT(*) AS n FROM orders').get().n;
    const res = await agent.post('/cart/checkout');
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/cart');
    expect(db.prepare('SELECT COUNT(*) AS n FROM orders').get().n).toBe(before);
  });
});
