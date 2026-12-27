import { expect, it, vi } from 'vitest';
vi.hoisted(() => {
  const m = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) });
});
const { inviteCode, inviteText, readMe, saveMe } = await import('./invite');

it('yalnızca kendi davet adreslerimizdeki geçerli kod kabul edilir', () => {
  expect(inviteCode('com.bilgesancak.app://katil?k=abc234')).toBe('ABC234');
  expect(inviteCode('https://ornek.github.io/bilge-sancak/katil/?k=ABC234')).toBe('ABC234');
  for (const bad of ['com.bilgesancak.app://giris?code=abc', 'com.bilgesancak.app://giris?k=ABC234', 'com.bilgesancak.app://katil?k=ABC10I', 'com.bilgesancak.app://katil', 'https://ornek.com/?k=ABC234', 'bozuk']) {
    expect(inviteCode(bad), bad).toBeNull();
  }
});

it('davet metni kodu her iki dilde taşır; oyuncu bilgisi hatırlanır', () => {
  for (const l of ['tr', 'en'] as const) expect(inviteText(l, 'ABC234')).toContain('ABC234');
  expect(readMe()).toBeNull();
  saveMe({ name: 'Kara Murat', banner: 'russia' });
  expect(readMe()).toEqual({ name: 'Kara Murat', banner: 'russia' });
});
