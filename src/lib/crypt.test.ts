import { describe, expect, it } from 'vitest';
import { isSealed, open, seal } from './crypt.ts';

describe('password-protected backups', () => {
  const text = JSON.stringify({ app: 'schlabber', v: 1, data: { entries: Array.from({ length: 3000 }, (_, i) => ({ id: `e${i}`, ml: 250 })) } });
  it('round-trips with the right password', async () => {
    const sealed = await seal(text, 'Katze 123');
    expect(isSealed(sealed)).toBe(true);
    expect(isSealed(text)).toBe(false);
    expect(sealed).not.toContain('e2999');
    expect(await open(sealed, 'Katze 123')).toBe(text);
  });
  it('refuses a wrong password', async () => {
    const sealed = await seal('{"app":"schlabber"}', 'richtig');
    await expect(open(sealed, 'falsch')).rejects.toThrow('password');
  });
});
