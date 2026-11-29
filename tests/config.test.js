const { loadConfig, assertSafeBind } = require('../src/config');
const { choose } = require('../src/vulns/select');

describe('bind guard', () => {
  it('allows loopback addresses', () => {
    for (const host of ['127.0.0.1', '::1', 'localhost']) {
      expect(() => assertSafeBind(loadConfig({ HOST: host }))).not.toThrow();
    }
  });

  it('defaults to loopback', () => {
    expect(loadConfig({}).host).toBe('127.0.0.1');
  });

  it('refuses a network-reachable address', () => {
    expect(() => assertSafeBind(loadConfig({ HOST: '0.0.0.0' }))).toThrow(/Refusing to bind/);
  });

  it('allows a non-loopback address only with the explicit override', () => {
    const config = loadConfig({ HOST: '0.0.0.0', ALLOW_NON_LOOPBACK: '1' });
    expect(() => assertSafeBind(config)).not.toThrow();
  });
});

describe('secure-mode switch', () => {
  const impls = { vulnerable: () => 'vulnerable', secure: () => 'secure' };

  it('defaults to the vulnerable implementation', () => {
    expect(choose(loadConfig({}), impls)()).toBe('vulnerable');
  });

  it('selects the secure implementation when SECURE_MODE=true', () => {
    expect(choose(loadConfig({ SECURE_MODE: 'true' }), impls)()).toBe('secure');
  });

  it('only treats the exact string "true" as secure mode', () => {
    expect(choose(loadConfig({ SECURE_MODE: '1' }), impls)()).toBe('vulnerable');
  });

  it('requires both implementations', () => {
    expect(() => choose(loadConfig({}), { vulnerable: () => {} })).toThrow();
  });
});
