import { afterEach, expect, it, vi } from 'vitest';
import { runJobs, type Job } from './load';

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

it('yüzde ağırlıklara göre ilerler, geriye gitmez ve 1de biter', async () => {
  const seen: number[] = [];
  const jobs: Job[] = [
    { weight: 1, run: () => {} },
    { weight: 3, run: async (tick) => { tick(0.5); tick(0.2); tick(9); } },
  ];
  await runJobs(jobs, (p) => seen.push(p));
  expect(seen).toEqual([0.25, 0.625, 1]);
});

it('bozulan iş açılışı durdurmaz', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const seen: number[] = [];
  await runJobs([{ weight: 1, run: () => { throw new Error('x'); } }, { weight: 1, run: () => Promise.reject(new Error('y')) }], (p) => seen.push(p));
  expect(seen[seen.length - 1]).toBe(1);
});

it('hiç bitmeyen iş süresi dolunca atlanır', async () => {
  vi.useFakeTimers();
  const seen: number[] = [];
  let late: (n: number) => void = () => {};
  const all = runJobs([{ weight: 1, run: (tick) => { late = tick; return new Promise(() => {}); } }, { weight: 1, run: () => {} }], (p) => seen.push(p), 6000);
  await vi.advanceTimersByTimeAsync(6001);
  await all;
  late(0.1); // geç kalan bildirim çubuğu oynatmaz
  expect(seen).toEqual([0.5, 1]);
});
