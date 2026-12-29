/** Motor her hamlede maçı kopyalar; harita ise yalnızca üstünde görünen bir şey değişince yeniden kurulmalıdır. */
import type { GameState } from '../types';

const sameKeys = (a: object, b: object) => {
  const [x, y] = [a as Record<string, unknown>, b as Record<string, unknown>];
  return Object.keys({ ...x, ...y }).every((k) => x[k] === y[k]);
};

/** İki durum haritada aynı mı görünür? Altın, joker, sıra ve sorular haritayı değiştirmez. */
export function sameMap(a: GameState, b: GameState): boolean {
  return a === b || (a.chapter === b.chapter && a.phase === b.phase && a.players.length === b.players.length
    && a.players.every((p, i) => { const q = b.players[i]; return p.id === q.id && p.bannerId === q.bannerId && p.alive === q.alive && p.capitalId === q.capitalId; })
    && Object.keys(b.regions).every((id) => !!a.regions[id] && sameKeys(a.regions[id], b.regions[id])));
}
