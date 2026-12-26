import type { Banner } from '../types';

/**
 * 1300-1700 arasında bu haritada hüküm sürmüş altı büyük devlet.
 * Dengeyi `perk` sayılarından ayarlayabilirsin; oyundaki açıklamalar bu sayılardan yazılır.
 * Uzmanlık altını, soru sayısı az olan kategorilerde (spor, genel kültür) bilerek daha yüksektir.
 */
export const BANNERS: Banner[] = [
  {
    id: 'ottoman', name: { tr: 'Osmanlılar', en: 'Ottomans' }, short: { tr: 'Osmanlı', en: 'Ottoman' }, years: '1299–1922', home: 'istanbul', lands: ['aegean', 'bulgaria', 'greece', 'pontus'], track: 0,
    color: '#a81c2b', dark: '#560b14', accent: '#ffd76a', emblem: 'zulfikar',
    perk: { name: { tr: 'Şahi Topları', en: 'Great Bombards' }, category: 'history', categoryBonus: 0.6, joker: 'catapult', jokerEvery: 4 },
  },
  {
    id: 'mamluk', name: { tr: 'Memlükler', en: 'Mamluks' }, short: { tr: 'Memlük', en: 'Mamluk' }, years: '1250–1517', home: 'cairo', lands: ['said'], track: 1,
    color: '#e0a81c', dark: '#6b4a05', accent: '#fff3c4', ink: '#7a1616', emblem: 'cup',
    perk: { name: { tr: 'Baharat Yolu', en: 'Spice Route' }, category: 'science', categoryBonus: 0.6, gold: 50 },
  },
  {
    id: 'safavid', name: { tr: 'Safevîler', en: 'Safavids' }, short: { tr: 'Safevî', en: 'Safavid' }, years: '1501–1736', home: 'isfahan', lands: ['tabriz', 'shiraz'], track: 2,
    color: '#1f7a45', dark: '#0c3b20', accent: '#ffe27a', emblem: 'lionSun',
    perk: { name: { tr: 'Nakkaşhane', en: 'Royal Atelier' }, category: 'art', categoryBonus: 0.35, seconds: 2 },
  },
  {
    id: 'habsburg', name: { tr: 'Habsburglar', en: 'Habsburgs' }, short: { tr: 'Habsburg', en: 'Habsburg' }, years: '1282–1918', home: 'austria', lands: ['bohemia', 'hungary', 'castile', 'benelux'], track: 3,
    color: '#efe8da', dark: '#5d4a3c', accent: '#b3202c', emblem: 'saltire',
    perk: { name: { tr: 'Sınır Kaleleri', en: 'Border Forts' }, category: 'general', categoryBonus: 1, fortDiscount: 100 },
  },
  {
    id: 'france', name: { tr: 'Fransa Krallığı', en: 'Kingdom of France' }, short: { tr: 'Fransa', en: 'France' }, years: '987–1792', home: 'paris', lands: [], track: 4,
    color: '#2447a0', dark: '#10235a', accent: '#ffd76a', emblem: 'lilies',
    perk: { name: { tr: 'Saray Bilginleri', en: 'Court Scholars' }, category: 'sports', categoryBonus: 1, joker: 'swap', jokerEvery: 10 },
  },
  {
    id: 'russia', name: { tr: 'Rus Çarlığı', en: 'Tsardom of Russia' }, short: { tr: 'Rusya', en: 'Russia' }, years: '1547–1721', home: 'moscow', lands: [], track: 5,
    color: '#4aa0c8', dark: '#164860', accent: '#fff1c2', emblem: 'eagle',
    perk: { name: { tr: 'Kara Kış', en: 'Bitter Winter' }, category: 'geography', categoryBonus: 0.6, defenceSeconds: 1 },
  },
];

export const getBanner = (id: string): Banner => BANNERS.find((b) => b.id === id) ?? BANNERS[0];
