import type { Banner } from '../types';

/**
 * 1300-1700 arasında bu haritada hüküm sürmüş altı büyük devlet.
 * Dengeyi `perk` sayılarından ayarlayabilirsin; oyundaki açıklamalar bu sayılardan yazılır.
 * `vassals`, haritadaki başlangıç farkını kapatır: az toprakla başlayan devlet ilk fetihlerinde hızlı büyür.
 * Sayılar sırayla 2, 3, 4, 5 ve 6 kişilik maç içindir. Boş harita toprağı bol olana, dolu harita arkası boş olana yarar; tek ayar hepsine uymaz.
 * Altın ve uzmanlık üstünlüğü kazananı pek değiştirmez; dengeyi `lands` ve `vassals` belirler.
 * Sayılar bot maçlarıyla seçildi; değiştirince `npm run denge` ile kazanma oranlarına yeniden bak.
 * Uzmanlık altını, soru sayısı az olan kategorilerde (spor, genel kültür) bilerek daha yüksektir.
 */
export const BANNERS: Banner[] = [
  {
    id: 'ottoman', name: { tr: 'Osmanlılar', en: 'Ottomans' }, short: { tr: 'Osmanlı', en: 'Ottoman' }, years: '1299–1922', home: 'istanbul', lands: ['bursa', 'bulgaria', 'greece', 'aydin'], track: 0,
    color: '#a81c2b', dark: '#560b14', accent: '#ffd76a',
    perk: { name: { tr: 'Şahi Topları', en: 'Great Bombards' }, category: 'history', categoryBonus: 0.6, joker: 'catapult', jokerEvery: 4, defenceSeconds: 0.7, vassals: [0, 6, 7, 9, 10] },
  },
  {
    id: 'mamluk', name: { tr: 'Memlükler', en: 'Mamluks' }, short: { tr: 'Memlük', en: 'Mamluk' }, years: '1250–1517', home: 'cairo', lands: ['jerusalem'], duelLands: ['jerusalem', 'said'], track: 1,
    color: '#e0a81c', dark: '#6b4a05', accent: '#fff3c4', field: '#f2b010',
    perk: { name: { tr: 'Baharat Yolu', en: 'Spice Route' }, category: 'science', categoryBonus: 0.6, gold: 10, vassals: [0, 5, 6, 2, 0] },
  },
  {
    id: 'safavid', name: { tr: 'Safevîler', en: 'Safavids' }, short: { tr: 'Safevî', en: 'Safavid' }, years: '1501–1736', home: 'isfahan', lands: ['tabriz', 'shiraz'], track: 2,
    color: '#1f7a45', dark: '#0c3b20', accent: '#ffe27a',
    perk: { name: { tr: 'Nakkaşhane', en: 'Royal Atelier' }, category: 'art', categoryBonus: 0.25, seconds: 1, vassals: [0, 5, 6, 9, 2] },
  },
  {
    id: 'habsburg', name: { tr: 'Habsburglar', en: 'Habsburgs' }, short: { tr: 'Habsburg', en: 'Habsburg' }, years: '1282–1918', home: 'austria', lands: ['hungary', 'castile', 'naples'], duelLands: ['hungary'], track: 3,
    color: '#efe8da', dark: '#5d4a3c', accent: '#b3202c', field: '#fbf6ff', ink: '#a01525',
    perk: { name: { tr: 'Sınır Kaleleri', en: 'Border Forts' }, category: 'general', categoryBonus: 1, fortDiscount: 125, defenceSeconds: 0.9, vassals: [0, 0, 0, 4, 10] },
  },
  {
    id: 'france', name: { tr: 'Fransa Krallığı', en: 'Kingdom of France' }, short: { tr: 'Fransa', en: 'France' }, years: '987–1792', home: 'paris', lands: ['aquitaine'], track: 4,
    color: '#2447a0', dark: '#10235a', accent: '#ffd76a',
    perk: { name: { tr: 'Saray Bilginleri', en: 'Court Scholars' }, category: 'sports', categoryBonus: 1.5, joker: 'swap', jokerEvery: 12, defenceSeconds: 0.5, vassals: [0, 3, 2, 0, 3] },
  },
  {
    id: 'russia', name: { tr: 'Rus Çarlığı', en: 'Tsardom of Russia' }, short: { tr: 'Rusya', en: 'Russia' }, years: '1547–1721', home: 'moscow', lands: [], duelLands: ['belarus'], track: 5,
    color: '#4aa0c8', dark: '#164860', accent: '#fff1c2',
    perk: { name: { tr: 'Kara Kış', en: 'Bitter Winter' }, category: 'geography', categoryBonus: 0.25, defenceSeconds: 0.1, vassals: [0, 7, 7, 6, 3] },
  },
];

export const getBanner = (id: string): Banner => BANNERS.find((b) => b.id === id) ?? BANNERS[0];

/** Bu kadar oyunculu maçta devletin ata toprakları. */
export const landsFor = (b: Banner, players: number) => (players === 2 && b.duelLands) || b.lands;
