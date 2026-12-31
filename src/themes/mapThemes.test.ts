import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_THEME, MAP_THEMES, mapTheme, THEME_IDS } from './mapThemes';
import { BANNERS } from '../data/banners';
import { REALMS } from '../data/realms';
import { regionAt } from '../map3d/geometry';
import { PAPER_CANDLES } from '../map3d/Parchment';
import { INTRO, lifeOf, marches, plantAt } from '../map3d/timing';
import { SOUNDS } from '../utils/samples';
import type { FxEvent, FxKind } from '../types';

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
vi.stubGlobal('window', globalThis);
vi.stubGlobal('document', { documentElement: {}, title: '', hidden: false });
const { useGame } = await import('../store/useGame');

describe('harita temaları', () => {
  it('dört tema eksiksizdir ve bozuk ad varsayılana döner', () => {
    expect(THEME_IDS).toEqual(['parchment', 'war_room', 'imperial_campaign', 'night_siege']);
    for (const id of THEME_IDS) {
      expect(MAP_THEMES[id].id).toBe(id);
      expect(MAP_THEMES[id].name.tr && MAP_THEMES[id].name.en && MAP_THEMES[id].info.tr && MAP_THEMES[id].info.en).toBeTruthy();
    }
    for (const bad of [undefined, null, 'yok', 3]) expect(mapTheme(bad).id).toBe(DEFAULT_THEME);
  });
  it('seçilen tema kayda yazılır', () => {
    expect(useGame.getState().activeTheme).toBe(DEFAULT_THEME);
    useGame.getState().setActiveTheme('night_siege');
    const kept = useGame.persist.getOptions().partialize!(useGame.getState()) as { activeTheme: string };
    expect(kept.activeTheme).toBe('night_siege');
    useGame.getState().setActiveTheme(DEFAULT_THEME);
  });
});

describe('devletlerin haritadaki rengi', () => {
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  /** Gözün gördüğüne yakın renk uzaklığı ("redmean"): 0 aynı, 765 kara ile ak. */
  const far = (a: string, b: string) => { const [p, q] = [rgb(a), rgb(b)]; const m = (p[0] + q[0]) / 2; const d = p.map((v, i) => v - q[i]); return Math.sqrt((2 + m / 256) * d[0] ** 2 + 4 * d[1] ** 2 + (2 + (255 - m) / 256) * d[2] ** 2); };
  it('hiçbir devlet boş toprağa ya da başka bir devlete karışmaz', () => {
    const fields = BANNERS.map((b) => b.field ?? b.color);
    for (const f of fields) {
      expect(far(f, MAP_THEMES.parchment.ground.soft[0]), f).toBeGreaterThan(110);
      for (const m of REALMS) expect(far(f, m.tint), `${f} ${m.id}`).toBeGreaterThan(110);
      for (const o of fields) if (o !== f) expect(far(f, o), `${f} ${o}`).toBeGreaterThan(150);
    }
  });
});

describe('parşömen harita', () => {
  it('mumlar hiçbir bölgeye değmez ve kâğıdın içinde durur', () => {
    expect(PAPER_CANDLES.length).toBeGreaterThan(3);
    for (const [x, y] of PAPER_CANDLES) for (let i = 0; i < 24; i++) for (const r of [0, 12, 26]) {
      expect(regionAt(x + Math.cos((i * Math.PI) / 12) * r, y + Math.sin((i * Math.PI) / 12) * r), `${x},${y}`).toBeNull();
    }
  });
  it('eski varsayılanla gelen oyuncu parşömenle açar, seçim yapmış olanınki korunur', () => {
    const { migrate } = useGame.persist.getOptions();
    const after = (activeTheme: string, v: number) => (migrate!({ activeTheme }, v) as { activeTheme: string }).activeTheme;
    expect(after('imperial_campaign', 8)).toBe('parchment');
    expect(after('night_siege', 8)).toBe('night_siege');
    expect(after('imperial_campaign', 9)).toBe('imperial_campaign');
  });
});

describe('savaş görüntüsü', () => {
  const ev = (kind: FxKind, fromId?: string): FxEvent => ({ id: 1, kind, regionId: 'serbia', fromId, bannerId: 'ottoman' });
  it('fetihte yeniden yürünmez, başkente son hücumda yürünür', () => {
    expect(marches(ev('attack', 'bulgaria'))).toBe(true);
    expect(marches(ev('capture', 'bulgaria'))).toBe(false);
    expect(marches(ev('attack'))).toBe(false);
    expect(plantAt(ev('capital', 'bulgaria'))).toBeGreaterThan(plantAt(ev('capture', 'bulgaria')));
    expect(plantAt(ev('breach', 'bulgaria'))).toBe(-1);
  });
  it('görüntü, soru penceresi açılmadan ya da sancak dikilmeden bitmez', () => {
    for (const kind of Object.keys(INTRO) as FxKind[]) expect(lifeOf(kind)).toBeGreaterThanOrEqual(INTRO[kind]!);
    for (const kind of ['capture', 'capital'] as const) expect(lifeOf(kind)).toBeGreaterThan(plantAt(ev(kind, 'bulgaria')) + 1);
  });
});

describe('oyun dosyaları', () => {
  it('her devletin askeri ve bütün hareketler model dosyasındadır', () => {
    const file = readFileSync('public/models/piyonlar.glb');
    const { nodes, animations } = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString()) as { nodes: { name: string }[]; animations: { name: string }[] };
    for (const b of BANNERS) expect(nodes.some((n) => n.name === b.id), b.id).toBe(true);
    expect(animations.map((a) => a.name).sort()).toEqual(['dur', 'sevin', 'vur', 'yuru']);
  });
  it('listedeki her ses dosyası vardır', () => {
    for (const f of new Set(Object.values(SOUNDS).flat())) expect(existsSync(`public/audio/sfx/${f}.wav`), f).toBe(true);
  });
});
