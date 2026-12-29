/** Açılış filminden sonraki yükleniyor ekranı: filmin baykuşu ana menünün salonunda, komutanlardan önce masada bekler. Altta gerçek ilerleme. */
import { useEffect, useRef, useState } from 'react';
import type { Lang } from '../types';
import { t } from '../utils/i18n';
import { loadGame } from './load';
import loop from './yukleniyor.mp4';
import './studio.css';

const SHOW_MS = 2200; // hızlı telefonda da ekran göz kırpar gibi geçmesin
const FULL_MS = 350; // %100 bir an görünsün
const FADE_MS = 700;
const TIPS = ['loadTip1', 'loadTip2', 'loadTip3', 'loadTip4', 'loadTip5'] as const;

/**
 * Hazır çizilmiş döngü (scripts/yukleniyor). Yerleşimi menünün salonuyla aynıdır (.table-bg):
 * ekran solarken oda yerinde kalır, baykuş gider, komutanlar gelir. Oynamazsa ya da "hareketi azalt" açıksa altındaki aynı resim görünür; film bitmeden yüklenmez.
 */
function View({ go }: { go: boolean }) {
  const [live, setLive] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const [still] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);

  useEffect(() => {
    const v = video.current;
    if (!go || !v) return;
    setLive(false);
    v.muted = true;
    v.src = loop;
    v.play().catch(() => {});
    return () => { v.removeAttribute('src'); v.load(); }; // çözücü hemen boşalsın
  }, [go]);

  return (
    <div className={`loading-view ${go ? 'on' : ''}`}>
      <div className="table-bg">
        <div className="hall owl">{!still && <video ref={video} className={live ? 'on' : ''} muted loop playsInline onPlaying={() => setLive(true)} />}</div>
      </div>
    </div>
  );
}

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
      <View go={go} />
      {/* Arma ve ad ana ekrandakiyle aynı yerde: geçişte yerinden oynamaz */}
      <div className={`loading-name wide-safe flex flex-col items-center px-5 pt-[calc(max(env(safe-area-inset-top),0.75rem)+2.1rem)] text-center wide:flex-row wide:items-start wide:justify-center wide:gap-[clamp(1.25rem,4vw,2.5rem)] wide:pt-12 ${go ? 'on' : ''}`}>
        <div className="flex flex-col items-center wide:min-w-0 wide:flex-1 wide:flex-row wide:justify-center wide:gap-3 wide:text-left">
          <span className="loading-arms h-[6.5rem] shrink-0 wide:h-14 [@media(max-height:700px)]:h-20 wide:[@media(max-height:700px)]:h-14" />
          <div>
            <b className="gilt-title font-display mt-1 block text-[2.6rem] font-extrabold leading-tight tracking-wide wide:mt-0 wide:text-[1.7rem]">{t(lang, 'title')}</b>
            <p className="text-[13px] font-semibold text-amber-50 [text-shadow:0_1px_5px_#000,0_0_12px_#000]">{t(lang, 'tagline')}</p>
          </div>
        </div>
        <i className="hidden wide:block wide:w-[43vw] wide:max-w-sm wide:shrink-0" />
      </div>
      <div className="loading-foot">
        <p>{t(lang, tip)}</p>
        <div className="loading-bar" role="progressbar" aria-label={t(lang, 'loadTitle')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><i style={{ transform: `translateX(${(part - 1) * 100}%)` }} /></div>
        <div className="loading-row"><span>{t(lang, 'loadTitle')}</span><b>%{percent}</b></div>
      </div>
    </div>
  );
}
