/**
 * Açılış filmleri: hazır çizilmiştir, her telefonda aynı görünür, dokununca geçilir.
 * Önce Yolgezer Yazılım imzası, yalnız ilk açılışta ardından oyunun kendi jeneriği (Baykuşun Uçuşu).
 * Film oynamazsa ya da sistemde "hareketi azalt" açıksa aynı sahnenin son karesi gösterilir.
 */
import { useEffect, useRef, useState } from 'react';
import studioFilm from './yolgezer.mp4';
import studioFrame from './yolgezer.webp';
import owlFilm from './baykus.mp4';
import owlFrame from './baykus.webp';
import { markTrailerSeen, trailerSeen } from './firstRun';
import './studio.css';

const STILL_MS = 2400; // sade görünümün süresi
const START_MS = 2500; // bu sürede ilk görüntü gelmezse (bazı telefonlar yalnız sesi çalar) sade görünüme geçilir
// Android, oynamayan videonun üstüne gri bir oynat simgesi koyar; boş kapak bunu önler
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const SPARE_MS = 4800; // film takılırsa bitişinden en çok bu kadar sonra yine de geçilir
const FADE_MS = 500;

// `end`: film burada (saniye) kararmaya başlar; siyah ekranda bekletmeden geçilir
const STUDIO = { film: studioFilm, frame: studioFrame, end: 6.15, label: 'Yolgezer Yazılım. Bir Yunus DAĞ yapımı' };
const OWL = { film: owlFilm, frame: owlFrame, end: 8.45, label: 'Bilge Sancak. Bilgiyle fethet, sancağını dikili tut.' };

/** `volume`: 0-1 arası ses; verilmezse ya da 0 ise film sessiz oynar. */
export function StudioIntro({ onDone, volume }: { onDone: () => void; volume?: () => number }) {
  const [step, setStep] = useState<'studio' | 'owl' | 'done'>('studio');
  const [trailer] = useState(() => !trailerSeen());
  const finish = () => { setStep('done'); onDone(); };
  if (step === 'done') return null;
  return (
    <>
      {trailer && <div className="studio studio-back" />}
      {step === 'studio'
        ? <Film key="studio" {...STUDIO} volume={volume} onDone={() => (trailer ? setStep('owl') : finish())} />
        : <Film key="owl" {...OWL} volume={volume} onDone={() => { markTrailerSeen(); finish(); }} />}
    </>
  );
}

function Film({ film, frame, end, label, onDone, volume }: typeof STUDIO & { onDone: () => void; volume?: () => number }) {
  const video = useRef<HTMLVideoElement>(null);
  const [phase, setPhase] = useState<'film' | 'still' | 'out'>(() => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'still' : 'film'));
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const limit = setTimeout(() => setPhase('out'), end * 1000 + SPARE_MS);
    const v = video.current;
    if (!v) return () => clearTimeout(limit);
    let off = false;
    const still = () => { if (!off) setPhase((p) => (p === 'film' ? 'still' : p)); };
    const loud = volume?.() ?? 0;
    v.volume = Math.min(1, Math.max(0, loud));
    v.muted = !loud;
    // Tarayıcı dokunmadan sesli oynatmıyorsa sessiz dene
    v.play().catch(() => { if (off) return; v.muted = true; v.play().catch(still); });
    let drawn = false;
    if ('requestVideoFrameCallback' in v) v.requestVideoFrameCallback(() => { drawn = true; });
    else (v as HTMLVideoElement).addEventListener('timeupdate', () => { drawn = true; }, { once: true });
    const start = setTimeout(() => { if (!drawn) still(); }, START_MS);
    const onVis = () => { if (document.hidden) v.pause(); else v.play().catch(() => {}); };
    document.addEventListener('visibilitychange', onVis);
    return () => { off = true; clearTimeout(limit); clearTimeout(start); document.removeEventListener('visibilitychange', onVis); v.pause(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (phase === 'film') return;
    if (phase === 'out') video.current?.pause();
    const id = setTimeout(() => {
      if (phase === 'still') return setPhase('out');
      done.current();
    }, phase === 'out' ? FADE_MS : STILL_MS);
    return () => clearTimeout(id);
  }, [phase]);

  return (
    <div className="studio" data-studio={phase} role="img" aria-label={label} onPointerDown={() => setPhase('out')}>
      {phase === 'still' ? <img src={frame} alt="" /> : <video ref={video} src={film} poster={BLANK} playsInline preload="auto" disablePictureInPicture onTimeUpdate={(e) => { if (e.currentTarget.currentTime >= end) setPhase('out'); }} onEnded={() => setPhase('out')} onError={() => setPhase((p) => (p === 'film' ? 'still' : p))} />}
    </div>
  );
}
