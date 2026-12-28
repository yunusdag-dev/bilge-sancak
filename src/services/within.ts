import { RoomError } from './types';

/** Cevap gelmeyen çevrimiçi iş, oyuncuyu bekleme ekranında bırakmasın. */
export const REQUEST_MS = 12_000; // tek bir istek
export const TASK_MS = 20_000; // oturum yenileme dahil bütün iş

export function within<T>(work: Promise<T>, ms = TASK_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, fail) => { timer = setTimeout(() => fail(new RoomError('offline')), ms); });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}
