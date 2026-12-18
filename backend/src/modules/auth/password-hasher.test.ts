import { describe, expect, it } from 'vitest';
import { DEFAULT_HASH_PARAMS, PasswordHasher } from './password-hasher.js';

/** Small parameters keep the tests fast. The defaults are checked on their own below. */
const fast = new PasswordHasher({ memoryKiB: 64, passes: 1, parallelism: 1 });

describe('PasswordHasher', () => {
  it('produces a standard PHC string with Argon2id', async () => {
    const hash = await fast.hash('correct horse battery staple');

    expect(hash).toMatch(/^\$argon2id\$v=19\$m=64,t=1,p=1\$[A-Za-z0-9+/]+\$[A-Za-z0-9+/]+$/);
  });

  it('uses the agreed default parameters: 46 MiB, 1 pass, 1 lane', async () => {
    expect(DEFAULT_HASH_PARAMS).toEqual({ memoryKiB: 47_104, passes: 1, parallelism: 1 });

    const hash = await new PasswordHasher().hash('correct horse battery staple');

    expect(hash).toContain('$m=47104,t=1,p=1$');
  });

  it('verifies the right password and rejects a wrong one', async () => {
    const hash = await fast.hash('correct horse battery staple');

    expect(await fast.verify('correct horse battery staple', hash)).toBe(true);
    expect(await fast.verify('correct horse battery stapleX', hash)).toBe(false);
    expect(await fast.verify('', hash)).toBe(false);
  });

  it('uses a different salt every time', async () => {
    const [first, second] = await Promise.all([
      fast.hash('same password'),
      fast.hash('same password'),
    ]);

    expect(first).not.toBe(second);
    expect(await fast.verify('same password', first)).toBe(true);
    expect(await fast.verify('same password', second)).toBe(true);
  });

  it('never stores the password in the hash', async () => {
    expect(await fast.hash('plain-text-marker-value')).not.toContain('plain-text-marker-value');
  });

  it('verifies with the parameters stored in the hash, not the current ones', async () => {
    const weak = await new PasswordHasher({ memoryKiB: 16, passes: 1, parallelism: 1 }).hash(
      'secret value',
    );

    expect(await fast.verify('secret value', weak)).toBe(true);
  });

  it.each([
    ['empty', ''],
    ['not PHC', 'not-a-hash'],
    ['another algorithm', '$argon2i$v=19$m=64,t=1,p=1$c29tZXNhbHRzYWx0$aGFzaGhhc2g'],
    ['missing parts', '$argon2id$v=19$m=64,t=1,p=1$c29tZXNhbHQ'],
    ['bad characters', '$argon2id$v=19$m=64,t=1,p=1$***$***'],
  ])('rejects a malformed hash without throwing: %s', async (_label, hash) => {
    expect(await fast.verify('anything', hash)).toBe(false);
  });

  it.each([
    ['memory above the cap', '$argon2id$v=19$m=999999999,t=1,p=1$c29tZXNhbHRzYWx0$aGFzaGhhc2g'],
    ['too many passes', '$argon2id$v=19$m=64,t=999,p=1$c29tZXNhbHRzYWx0$aGFzaGhhc2g'],
    ['too many lanes', '$argon2id$v=19$m=64,t=1,p=99$c29tZXNhbHRzYWx0$aGFzaGhhc2g'],
    ['zero passes', '$argon2id$v=19$m=64,t=0,p=1$c29tZXNhbHRzYWx0$aGFzaGhhc2g'],
    ['salt that is too short', '$argon2id$v=19$m=64,t=1,p=1$YQ$aGFzaGhhc2g'],
  ])('refuses a hash that asks for abusive resources: %s', async (_label, hash) => {
    const started = performance.now();

    expect(await fast.verify('anything', hash)).toBe(false);
    expect(performance.now() - started).toBeLessThan(500);
  });

  describe('needsRehash', () => {
    it('is false for a hash with the current parameters', async () => {
      expect(fast.needsRehash(await fast.hash('x'))).toBe(false);
    });

    it('is true when memory or passes are lower than the current ones', async () => {
      const strong = new PasswordHasher({ memoryKiB: 128, passes: 2, parallelism: 1 });

      expect(strong.needsRehash(await fast.hash('x'))).toBe(true);
    });

    it('is false for a hash that is stronger than the current parameters', async () => {
      const strong = new PasswordHasher({ memoryKiB: 128, passes: 2, parallelism: 1 });

      expect(fast.needsRehash(await strong.hash('x'))).toBe(false);
    });

    it('is true for a malformed hash', () => {
      expect(fast.needsRehash('garbage')).toBe(true);
    });
  });

  it('verifyDummy resolves without revealing anything', async () => {
    await expect(fast.verifyDummy('whatever')).resolves.toBeUndefined();
  });
});
