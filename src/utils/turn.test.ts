import { expect, it } from 'vitest';
import { drawQuestion } from './turn';
import type { GameState } from '../types';

it('doğru cevap aynı harfte üç kez üst üste gelmez, dört harfe de dengeli dağılır', () => {
  const count = [0, 0, 0, 0];
  let g = { usedQuestionIds: [] } as unknown as GameState;
  let last: number[] = [];
  for (let i = 0; i < 4000; i++) {
    if (i % 200 === 0) { g = { usedQuestionIds: [] } as unknown as GameState; last = []; }
    const q = drawQuestion(g, 'medium');
    expect(last[0] === q.correctIndex && last[1] === q.correctIndex).toBe(false);
    last = [...last, q.correctIndex].slice(-2);
    count[q.correctIndex]++;
  }
  for (const n of count) { expect(n).toBeGreaterThan(850); expect(n).toBeLessThan(1150); }
}, 120000);
