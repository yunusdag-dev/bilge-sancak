/**
 * Açılış filmi (Baykuşun Uçuşu): hazır çizilmiştir, her telefonda aynı görünür, dokununca geçilir.
 * Sonunda logo, oyunun adı ve küçük yazıyla "Developed by Yunus DAĞ" belirir.
 * Film oynamazsa ya da sistemde "hareketi azalt" açıksa aynı sahnenin son karesi gösterilir.
 */
import { useEffect, useRef, useState } from 'react';
import owlFilm from './baykus.mp4';
import owlFrame from './baykus.webp';
import './studio.css';

const STILL_MS = 2400; // sade görünümün süresi
const MIN_PAINTS = 45; // ekran bu kadar kez çizilmeden film suçlanmaz
const START_MS = 1800; // bu sürede ilk görüntü gelmezse film bir kez yeniden yüklenir; yine gelmezse (bazı telefonlar yalnız sesi çalar) sade görünüme geçilir
// Android, oynamayan videonun üstüne gri bir oynat simgesi koyar; boş kapak bunu önler
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const SPARE_MS = 4800; // film takılırsa bitişinden en çok bu kadar sonra yine de geçilir
const FADE_MS = 700;

const END_S = 11.7; // görüntü 8,5-10 arası kararır, yazılar ve ses 11,7'ye kadar söner; burada hepsi bitmiş olur
const LABEL = 'Bilge Sancak. Bilgiyle fethet, sancağını dikili tut. Developed by Yunus DAĞ';

/**
 * `volume`: 0-1 arası ses; verilmezse ya da 0 ise film sessiz oynar.
 * `cover`: filmin arkasına menüyü örten karanlık konur ve filmle birlikte açılır. Altında yükleniyor ekranı varsa gerekmez.
 */
export function StudioIntro({ onDone, volume, cover = true }: { onDone: () => void; volume?: () => number; cover?: boolean }) {
  const [over, setOver] = useState(false);
  const [out, setOut] = useState(false);
  return over ? null : (
    <>
      {cover && <div className="studio studio-back" data-studio={out ? 'out' : undefined} />}
      <Film volume={volume} onOut={() => setOut(true)} onDone={() => { setOver(true); onDone(); }} />
    </>
  );
}

function Film({ onDone, onOut, volume }: { onDone: () => void; onOut: () => void; volume?: () => number }) {
  const video = useRef<HTMLVideoElement>(null);
  const [phase, setPhase] = useState<'film' | 'still' | 'out'>(() => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'still' : 'film'));
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    let off = false;
    if (!v.getAttribute('src')) v.src = owlFilm;
    const still = () => { if (!off) setPhase((p) => (p === 'film' ? 'still' : p)); };
    const loud = volume?.() ?? 0;
    v.volume = Math.min(1, Math.max(0, loud));
    v.muted = !loud;
    // Tarayıcı dokunmadan sesli oynatmıyorsa sessiz dene
    const play = () => { v.play().catch((e: unknown) => { if (off || (e as Error)?.name === 'AbortError') return; v.muted = true; v.play().catch(still); }); };
    let limit = 0;
    const fence = () => { clearTimeout(limit); limit = window.setTimeout(() => setPhase('out'), END_S * 1000 + SPARE_MS); };
    fence();
    let drawn = false;
    // Uygulama yeni açılırken ekran birkaç saniye donuk kalabilir, film ise arkada akar: ilk görüntü geç geldiyse baştan başlar
    const onDrawn = () => {
      drawn = true;
      if (off || v.currentTime < 0.8) return;
      v.currentTime = 0;
      fence();
    };
    if ('requestVideoFrameCallback' in v) v.requestVideoFrameCallback(onDrawn);
    else (v as HTMLVideoElement).addEventListener('timeupdate', () => { drawn = true; }, { once: true });
    play();
    // Ekran çizildiği halde filmden görüntü gelmiyorsa sorun filmdedir; donuk ekranın süresi sayılmaz
    let paints = 0;
    let tries = 0;
    let since = performance.now();
    const count = () => {
      if (off || drawn) return;
      paints++;
      if (paints >= MIN_PAINTS && performance.now() - since > START_MS) {
        if (++tries > 1) return still();
        paints = 0;
        since = performance.now();
        v.load();
        play();
      }
      raf = requestAnimationFrame(count);
    };
    let raf = requestAnimationFrame(count);
    const onVis = () => { if (document.hidden) v.pause(); else v.play().catch(() => {}); };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      off = true; cancelAnimationFrame(raf); clearTimeout(limit); document.removeEventListener('visibilitychange', onVis);
      // Çözücü hemen bırakılır: bazı telefonlar ikincisini açamaz, geri dönüşte film hiç başlamaz
      v.pause(); v.removeAttribute('src'); v.load();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (phase === 'film') return;
    if (phase === 'out') { video.current?.pause(); onOut(); }
    const id = setTimeout(() => {
      if (phase === 'still') return setPhase('out');
      done.current();
    }, phase === 'out' ? FADE_MS : STILL_MS);
    return () => clearTimeout(id);
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="studio" data-studio={phase} role="img" aria-label={LABEL} onPointerDown={() => setPhase('out')}>
      {phase === 'still' ? <img src={owlFrame} alt="" /> : <video ref={video} src={owlFilm} poster={BLANK} playsInline preload="auto" disablePictureInPicture onTimeUpdate={(e) => { if (e.currentTarget.currentTime >= END_S) setPhase('out'); }} onEnded={() => setPhase('out')} onError={() => setPhase((p) => (p === 'film' ? 'still' : p))} />}
    </div>
  );
}
