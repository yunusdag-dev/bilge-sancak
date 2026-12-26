import type { Banner } from '../types';

export const BANNERS: Banner[] = [
  {
    id: 'sun',
    name: { tr: 'Güneş Akıncıları', en: 'Sun Raiders' },
    color: '#8c1c2e', // bordo
    dark: '#4d0d19',
    accent: '#f4c15a',
    emblem: 'sun',
  },
  {
    id: 'sky',
    name: { tr: 'Gök Muhafızları', en: 'Sky Wardens' },
    color: '#1f3a7a', // lacivert
    dark: '#0f2048',
    accent: '#cfe0ff',
    emblem: 'bird',
  },
  {
    id: 'emerald',
    name: { tr: 'Zümrüt Beyliği', en: 'Emerald Principality' },
    color: '#216b3a', // orman yeşili
    dark: '#0f3a1e',
    accent: '#c8f0a8',
    emblem: 'leaf',
  },
  {
    id: 'steppe',
    name: { tr: 'Altın Bozkır', en: 'Golden Steppe' },
    color: '#d58a14', // kehribar
    dark: '#7a4a05',
    accent: '#fff0b8',
    emblem: 'wheat',
  },
];

export const getBanner = (id: string): Banner => BANNERS.find((b) => b.id === id) ?? BANNERS[0];
