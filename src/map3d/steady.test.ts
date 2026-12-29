import { expect, it } from 'vitest';
import { newGameState, setCapital } from '../utils/engine';
import { sameMap } from './steady';

const game = () => { const g = newGameState('1v1', 'ottoman', 'easy', 'short'); setCapital(g, 'p0', 'istanbul', 'tr'); return g; };

it('altın, joker, tur ve sorulan sorular haritayı yeniden kurdurmaz', () => {
  const a = game();
  const b = structuredClone(a);
  b.players[0].gold += 50;
  b.players[0].jokers.fifty += 1;
  b.round += 1;
  b.usedQuestionIds.push('x');
  expect(sameMap(a, b)).toBe(true);
});
it('sahip, kale, gedik, kalkan, elenme ve başkent değişince harita yenilenir', () => {
  const a = game();
  const changes: ((g: ReturnType<typeof game>) => void)[] = [
    (g) => { g.regions.aegean.owner = 'p1'; }, (g) => { g.regions.aegean.hasFortress = true; }, (g) => { g.regions.aegean.breach = 'p0'; },
    (g) => { g.regions.istanbul.shields -= 1; }, (g) => { g.players[1].alive = false; }, (g) => { g.players[1].capitalId = 'paris'; }, (g) => { g.phase = 'ended'; },
  ];
  for (const change of changes) { const b = structuredClone(a); change(b); expect(sameMap(a, b), String(change)).toBe(false); }
});
