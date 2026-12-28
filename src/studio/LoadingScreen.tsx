/** Açılış filminden sonraki yükleniyor ekranı: altı devletin savaşı, altta gerçek ilerlemeyi gösteren yüzde. */
import { useEffect, useRef, useState } from 'react';
import type { Lang } from '../types';
import { t } from '../utils/i18n';
import { loadGame } from './load';
import './studio.css';

const SHOW_MS = 2200; // hızlı telefonda da ekran göz kırpar gibi geçmesin
const FULL_MS = 350; // %100 bir an görünsün
const FADE_MS = 700;
const BASE = import.meta.env.BASE_URL;
const TIPS = ['loadTip1', 'loadTip2', 'loadTip3', 'loadTip4', 'loadTip5'] as const;

/** `go`: film bitti, işler başlasın. `onDone`: ekran solmaya başlarken; altında ana menü görünür. */
export function LoadingScreen({ go, lang, onDone }: { go: boolean; lang: Lang; onDone: () => void }) {
  const [part, setPart] = useState(0);
  const [phase, setPhase] = useState<'on' | 'out' | 'gone'>('on');
  const [tip] = useState(() => TIPS[Math.floor(Math.random() * TIPS.length)]);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    if (!go) return;
    let real = 0;
    let off = false;
    const start = performance.now();
    const ids: number[] = [];
    void loadGame((p) => { real = p; }).catch(() => {}).then(() => { real = 1; });
    const timer = window.setInterval(() => {
      const now = Math.min(real, (performance.now() - start) / SHOW_MS);
      setPart(now);
      if (now < 1 || off) return;
      off = true;
      clearInterval(timer);
      ids.push(window.setTimeout(() => {
        setPhase('out');
        done.current();
        ids.push(window.setTimeout(() => setPhase('gone'), FADE_MS));
      }, FULL_MS));
    }, 60);
    return () => { off = true; clearInterval(timer); ids.forEach(clearTimeout); };
  }, [go]);

  if (phase === 'gone') return null;
  const percent = Math.floor(part * 100);
  return (
    <div className="studio loading" data-studio={phase}>
      <picture>
        <source media="(min-aspect-ratio: 1/1)" srcSet={`${BASE}menu/savas-yan.webp`} />
        <img src={`${BASE}menu/savas-dik.webp`} alt="" className={go ? 'on' : ''} />
      </picture>
      <div className="loading-foot">
        <p>{t(lang, tip)}</p>
        <div className="loading-bar" role="progressbar" aria-label={t(lang, 'loadTitle')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><i style={{ transform: `scaleX(${part})` }} /></div>
        <div className="loading-row"><span>{t(lang, 'loadTitle')}</span><b>%{percent}</b></div>
      </div>
    </div>
  );
}
