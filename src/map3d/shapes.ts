/** Kodla çizilen ortak parçalar: gemi, sancak, basit asker. Bir kez üretilir, sonra paylaşılır. */
import { BoxGeometry, ConeGeometry, CylinderGeometry, SphereGeometry, type BufferGeometry } from 'three';
import { join, paint } from './paint';

const once = (make: () => BufferGeometry) => { let g: BufferGeometry | null = null; return () => (g ??= make()); };

/** Asker modeli açılamazsa yürüyen basit asker. */
export const soldierShape = once(() => join([
  paint(new ConeGeometry(1.5, 4.4, 7).translate(0, 2.2, 0), 'team'),
  paint(new SphereGeometry(0.95, 8, 6).translate(0, 4.9, 0), '#e0b48c'),
  paint(new ConeGeometry(1.05, 1.3, 8).translate(0, 5.9, 0), '#8f959c'),
  paint(new CylinderGeometry(0.14, 0.14, 8, 4).translate(1.6, 4.2, 0.4), '#6b4a2b'),
  paint(new ConeGeometry(0.38, 1.1, 4).translate(1.6, 8.6, 0.4), '#c9ced4'),
  paint(new BoxGeometry(1.9, 2.4, 0.35).translate(-0.7, 2.9, 1.5), 'team'),
]));
export const flagShape = once(() => join([
  paint(new CylinderGeometry(0.28, 0.28, 17, 5).translate(0, 8.5, 0), '#5a3b20'),
  paint(new BoxGeometry(0.3, 5.4, 8.4).translate(0, 13.8, -4.3), 'team'),
  paint(new SphereGeometry(0.6, 6, 5).translate(0, 17.2, 0), '#f3c94b'),
]));
export const shipShape = once(() => join([
  paint(new BoxGeometry(6, 3, 14).translate(0, 0.5, 0), '#7a4f2a'),
  paint(new ConeGeometry(4.2, 6, 4, 1).rotateY(Math.PI / 4).rotateX(Math.PI / 2).scale(1, 0.5, 1).translate(0, 0.5, 10), '#7a4f2a'),
  paint(new CylinderGeometry(0.4, 0.4, 16, 5).translate(0, 9, 0), '#5a3b20'),
  paint(new BoxGeometry(11, 8.5, 0.4).translate(0, 11, 0.4), 'team'),
]));
/** Fetihte yere saplanan büyük sancak: taş kaide, altın alem, saçaklı bez. */
export const standardShape = once(() => join([
  paint(new CylinderGeometry(5, 6.4, 2.6, 16).translate(0, 1.3, 0), '#b8ab94'),
  paint(new CylinderGeometry(3.4, 4.2, 1.8, 16).translate(0, 3.4, 0), '#d2c6ad'),
  paint(new CylinderGeometry(0.62, 0.8, 44, 16).translate(0, 22, 0), '#5a3b20'),
  paint(new CylinderGeometry(0.4, 0.4, 19, 6).rotateZ(Math.PI / 2).translate(8.5, 41, 0), '#5a3b20'),
  // Bez, dalgalı üç parçadan
  ...[0, 1, 2].map((i) => paint(new BoxGeometry(5.7, 21 - (i === 1 ? 0 : 2.5), 0.5).rotateY(i === 1 ? -0.16 : 0.16).translate(3.7 + i * 5.5, 30.2 + (i === 1 ? 0 : 1.2), i === 1 ? 0.5 : 0), 'team')),
  paint(new BoxGeometry(17, 1.3, 0.9).translate(9.2, 38.6, 0.2), '#f3c94b'),
  ...[0, 1, 2].map((i) => paint(new ConeGeometry(1.2, 3.2, 6).rotateX(Math.PI).translate(3.7 + i * 5.5, i === 1 ? 18.4 : 20.8, 0.2), '#f3c94b')),
  paint(new SphereGeometry(1.7, 20, 16).translate(0, 45, 0), '#f3c94b'),
  paint(new ConeGeometry(0.9, 3.6, 14).translate(0, 48, 0), '#f3c94b'),
]));
