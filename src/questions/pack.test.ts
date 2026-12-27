import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fetchPack, parsePack } from './pack';

const dir = 'docs/sorular/';
const download = async (url: string) => new Uint8Array(readFileSync(dir + url.split('/').pop())).buffer;

it('yayımlanan paket indirilip doğrulanır; eski sürüm ve bozuk içerik reddedilir', async () => {
  const pack = await fetchPack(0, download);
  expect(pack!.questions.length).toBeGreaterThanOrEqual(600);
  expect(await fetchPack(pack!.v, download)).toBeNull();
  const file = (JSON.parse(readFileSync(dir + 'version.json', 'utf8')) as { file: string }).file;
  const tampered = async (u: string) => (u.endsWith(file) ? new TextEncoder().encode('{"questions":[]}').buffer as ArrayBuffer : download(u));
  expect(await fetchPack(0, tampered)).toBeNull();
  expect(parsePack({ questions: [{ id: 'x' }] }, 2, 1)).toBeNull();
});
