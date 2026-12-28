import { expect, it } from 'vitest';
import { leavesGame } from './leaving';

const menu = { atRoot: true, screen: 'menu', inMatch: false, informed: true };

it('ana menüden çıkınca dönüşte açılış yeniden oynar', () => {
  expect(leavesGame(menu)).toBe(true);
});

it('maçta, maç sonu reklamında, açık pencerede ve aydınlatma ekranında film araya girmez', () => {
  expect(leavesGame({ ...menu, screen: 'game' })).toBe(false);
  expect(leavesGame({ ...menu, inMatch: true })).toBe(false);
  expect(leavesGame({ ...menu, atRoot: false })).toBe(false);
  expect(leavesGame({ ...menu, informed: false })).toBe(false);
});
