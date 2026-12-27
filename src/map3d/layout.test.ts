import fs from 'node:fs';
import { expect, it } from 'vitest';
import { newGameState } from '../utils/engine';
import { GREAT_CITIES } from '../data/realms';
import { getBanner } from '../data/banners';
import { SOUNDS } from '../utils/samples';
import { LANDS, regionAt } from './geometry';
import { buildings } from './layout';

const glb = () => {
  const b = fs.readFileSync('public/models/harita.glb');
  return { size: b.length, json: JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12))) };
};

it('her bölgede sahibinin renginde bir yapı durur; kale, başkent ve gedik görünür', () => {
  const g = newGameState('1v1', 'ottoman', 'easy', 'short');
  Object.assign(g.regions.istanbul, { owner: 'p0', isCapital: true, hasFortress: true });
  Object.assign(g.regions.bulgaria, { owner: 'p0', hasFortress: true });
  g.regions.hungary.breach = 'p0';
  const all = buildings(g);
  const of = (id: string) => all.filter((b) => b.region === id);
  for (const l of LANDS) expect(of(l.id).length, l.id).toBeGreaterThan(0);
  expect(of('istanbul')[0]).toMatchObject({ piece: 'castle', tint: getBanner('ottoman').color });
  expect(of('bulgaria')[0].piece).toBe('tower');
  expect(of('hungary').map((b) => b.piece)).toEqual(expect.arrayContaining(['ruin']));
  for (const id of GREAT_CITIES) if (id !== 'istanbul') expect(['church', 'mosque']).toContain(of(id)[0].piece);
  expect(buildings(g, true).filter((b) => !['ruin', 'tent', 'catapult'].includes(b.piece))).toHaveLength(LANDS.length); // performans modu
  for (const l of LANDS) for (const b of of(l.id).slice(1)) expect(regionAt(b.x, b.y)).toBe(l.id);
});

it('bölüm dışındaki topraklarda bina yoktur', () => {
  const g = { ...newGameState('1v1', 'ottoman', 'easy', 'short'), chapter: 'ortadogu' };
  expect(buildings(g).some((b) => b.region === 'paris')).toBe(false);
  expect(buildings(g).some((b) => b.region === 'baghdad')).toBe(true);
});

it('model dosyası eksiksiz ve telefon için küçüktür', () => {
  const { size, json } = glb();
  const names = json.nodes.map((n: { name: string }) => n.name);
  for (const n of ['castle', 'castle-uzak', 'tower', 'tower-uzak', 'homeA', 'homeB', 'church', 'market', 'windmill', 'ruin', 'tent', 'catapult', 'treeA', 'treeB', 'rock', 'mountainA', 'mountainB', 'mountainC']) expect(names).toContain(n);
  expect(size).toBeLessThan(1_000_000);
  expect(json.images).toBeUndefined();
});

it('ses tablosundaki her dosya vardır', () => {
  for (const f of Object.values(SOUNDS).flat()) expect(fs.existsSync(`public/audio/sfx/${f}.wav`), f).toBe(true);
});
