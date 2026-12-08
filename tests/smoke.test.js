const request = require('supertest');
const { makeApp } = require('./helpers');

async function loginAs(app, username, password) {
  const agent = request.agent(app);
  const res = await agent.post('/login').type('form').send({ username, password });
  return { agent, res };
}

describe('shop pages', () => {
  const { app } = makeApp();

  it('lists products on the home page', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.text).toContain('Anti-Theft Laptop Backpack');
  });

  it('shows a product with its reviews', async () => {
    const res = await request(app).get('/products/4');
    expect(res.status).toBe(200);
    expect(res.text).toContain('Mechanical Keyboard');
    expect(res.text).toContain('Typing feel is excellent');
  });

  it('searches products', async () => {
    const res = await request(app).get('/search').query({ q: 'keyboard' });
    expect(res.status).toBe(200);
    expect(res.text).toContain('Mechanical Keyboard');
    expect(res.text).not.toContain('Hacker Hoodie');
  });

  it('filters products by category', async () => {
    const res = await request(app).get('/').query({ category: 'Books' });
    expect(res.status).toBe(200);
    expect(res.text).toContain('Packet Analysis for Beginners');
    expect(res.text).not.toContain('Hacker Hoodie');
  });

  it('serves the stylesheet', async () => {
    const res = await request(app).get('/style.css');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/css');
  });

  it('returns 404 for unknown products', async () => {
    expect((await request(app).get('/products/9999')).status).toBe(404);
    expect((await request(app).get('/products/abc')).status).toBe(404);
  });

  it('shows the training-app banner on every page', async () => {
    const res = await request(app).get('/');
    expect(res.text).toContain('Intentionally vulnerable training app');
  });
});

describe('login', () => {
  const { app } = makeApp();

  it('accepts valid credentials', async () => {
    const { res } = await loginAs(app, 'alice', 'alice-demo-pw');
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/');
  });

  it('rejects a wrong password', async () => {
    const { res } = await loginAs(app, 'alice', 'wrong');
    expect(res.status).toBe(401);
  });

  it('rejects an unknown user', async () => {
    const { res } = await loginAs(app, 'nobody', 'whatever');
    expect(res.status).toBe(401);
  });
});

describe('orders', () => {
  const { app, db } = makeApp();
  const idFor = (username) =>
    db
      .prepare('SELECT orders.id FROM orders JOIN users ON users.id = orders.user_id WHERE username = ?')
      .get(username).id;

  it('redirects anonymous users to the login page', async () => {
    const res = await request(app).get('/orders');
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/login');
  });

  it('shows a user their own order', async () => {
    const { agent } = await loginAs(app, 'alice', 'alice-demo-pw');
    const res = await agent.get(`/orders/${idFor('alice')}`);
    expect(res.status).toBe(200);
  });

  it("does not show another user's order", async () => {
    const { agent } = await loginAs(app, 'alice', 'alice-demo-pw');
    const res = await agent.get(`/orders/${idFor('bob')}`);
    expect(res.status).toBe(404);
  });
});
