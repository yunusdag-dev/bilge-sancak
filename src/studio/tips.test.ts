import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTip, TIPS } from './tips';

const box = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v), removeItem: (k: string) => void box.delete(k) });
beforeEach(() => box.clear());

describe('yükleniyor ekranının tüyoları', () => {
  it('en az 30 farklı tüyo vardır, ikisi de iki dilde dolu', () => {
    expect(TIPS.length).toBeGreaterThanOrEqual(30);
    for (const lang of ['tr', 'en'] as const) {
      expect(new Set(TIPS.map((x) => x[lang])).size).toBe(TIPS.length);
      for (const x of TIPS) { expect(x[lang].length).toBeGreaterThan(15); expect(x[lang].length).toBeLessThan(150); expect(x[lang]).not.toMatch(/undefined|NaN/); }
    }
  });
  it('liste bitmeden hiçbiri tekrar gelmez, yeni tur az önce görülenle başlamaz', () => {
    const seen = Array.from({ length: TIPS.length * 3 }, () => nextTip());
    for (let r = 0; r < 3; r++) expect(new Set(seen.slice(r * TIPS.length, (r + 1) * TIPS.length)).size).toBe(TIPS.length);
    for (let i = 1; i < seen.length; i++) expect(seen[i]).not.toBe(seen[i - 1]);
  });
  it('bozuk kayıtta da geçerli bir tüyo gelir', () => {
    for (const bad of ['', 'null', '[]', '{"queue":[999,-1,"a"]}', '{bozuk']) {
      box.set('bilge-sancak-tuyolar', bad);
      expect(TIPS[nextTip()]).toBeDefined();
    }
  });
});
