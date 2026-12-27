/**
 * Yolgezer Yazılım açılışı (React sarmalayıcısı). Sahne `intro.ts`, ses `sting.ts` içindedir.
 * Dokununca geçilir. WebGL yoksa ya da sistemde "hareketi azalt" açıksa aynı işaret sade biçimde gösterilir.
 */
import { useEffect, useRef, useState } from 'react';
import './studio.css';

const HOLD_MS = 2600; // yazılar çıktıktan sonra
const STILL_MS = 2400; // sade görünümün süresi
const LIMIT_MS = 10000; // sahne ne olursa olsun oyunu bekletemez
const FADE_MS = 500;

export function StudioIntro({ onDone, sound }: { onDone: () => void; sound?: () => { context: AudioContext; volume: number } | null }) {
  const box = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<'road' | 'name' | 'still' | 'out'>('road');
  const [gone, setGone] = useState(false);
  const mute = useRef<() => void>(() => {});
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    let stop = () => {};
    let off = false;
    const still = () => { if (!off) setPhase('still'); };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) still();
    else {
      Promise.all([import('./intro'), import('./sting')]).then(([{ playRoad }, { playSting }]) => {
        if (off || !box.current) return;
        stop = playRoad(box.current, { onReveal: () => setPhase((p) => (p === 'road' ? 'name' : p)) });
        const s = sound?.();
        if (s?.context.state === 'running') mute.current = playSting(s.context, s.volume);
      }).catch(still);
    }
    const limit = setTimeout(() => setPhase('out'), LIMIT_MS);
    return () => { off = true; clearTimeout(limit); stop(); mute.current(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (phase === 'road') return;
    const id = setTimeout(() => {
      if (phase !== 'out') return setPhase('out');
      setGone(true);
      done.current();
    }, phase === 'out' ? FADE_MS : phase === 'still' ? STILL_MS : HOLD_MS);
    return () => clearTimeout(id);
  }, [phase]);

  if (gone) return null;
  return (
    <div className="studio" data-studio={phase} onPointerDown={() => { mute.current(); setPhase('out'); }}>
      <div ref={box} className="studio-road" />
      {phase === 'still' && (
        <svg className="studio-mark" viewBox="0 0 100 124" aria-hidden><path d="M50 120V62M50 62Q48 44 16 6M50 62Q52 44 84 6" /></svg>
      )}
      <div className="studio-text">
        <div className="studio-name" aria-label="Yolgezer">{[...'YOLGEZER'].map((c, i) => <span key={i} style={{ '--i': Math.abs(i - 3.5) } as React.CSSProperties}>{c}</span>)}</div>
        <div className="studio-kind">Yazılım</div>
        <div className="studio-by"><span lang="en">Developed by</span> <b>Yunus Dağ</b></div>
      </div>
    </div>
  );
}
