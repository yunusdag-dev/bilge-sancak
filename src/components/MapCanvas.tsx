import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Castle, Crown, Minus, Plus, LocateFixed, Swords, Shield } from 'lucide-react';
import type { FxEvent, GameState, Lang } from '../types';
import { inPlay } from '../utils/engine';
import { MAP_BACKDROP, MAP_HEIGHT, MAP_LAKES, MAP_RIVERS, MAP_WIDTH, REGIONS, REGION_MAP, SEA_ROUTES } from '../data/regions';
import { getBanner } from '../data/banners';
import { GREAT_CITIES, REALM_MAP } from '../data/realms';
import { t } from '../utils/i18n';

interface View { k: number; x: number; y: number }

export interface MapProps {
  game: GameState;
  lang: Lang;
  selectedId: string | null;
  highlight: string[];
  dimmed?: Set<string> | null; // sıra bendeyken saldıramayacağım yabancı bölgeler
  routes: { fromId: string; toId: string; color: string }[]; // seçili hedefe giden ya da açılan emirlerin okları
  fx: FxEvent | null;
  follow?: boolean; // rakibin seferi kamerayla izlensin mi
  myTurn?: boolean;
  paused?: boolean; // soru penceresi haritayı örtüyor: deniz dursun
  focusId: string | null;
  myBannerId?: string;
  onSelect: (id: string | null) => void;
}

const NEUTRAL_STROKE = '#33281a';
/** Kıyı gölgesi: tüm oynanabilir toprakların altına tek parça çizilir (filtreden çok daha hızlı). */
const ALL_LAND = REGIONS.map((r) => r.d).join('');
const HOME = REGION_MAP.istanbul;
const LABEL_SIZE = 10.5;

/** Üst üste binmeyen bölge adlarını seçer. Öncelik: seçili bölge, büyük şehirler, sonra diğerleri. */
function visibleLabels(lang: Lang, mark: number, selectedId: string | null, chapter?: string): Set<string> {
  const rank = (id: string) => (!inPlay({ chapter }, id) ? 3 : id === selectedId ? 0 : GREAT_CITIES.has(id) ? 1 : 2);
  const placed: { x: number; y: number; w: number }[] = [];
  const shown = new Set<string>();
  for (const r of [...REGIONS].sort((a, b) => rank(a.id) - rank(b.id))) {
    const w = r.name[lang].length * LABEL_SIZE * 0.56 * mark;
    if (placed.some((p) => Math.abs(p.x - r.cx) < (p.w + w) / 2 && Math.abs(p.y - r.cy) < LABEL_SIZE * 1.5 * mark)) continue;
    placed.push({ x: r.cx, y: r.cy, w });
    shown.add(r.id);
  }
  return shown;
}

interface ShapeProps {
  id: string;
  bannerId: string | null;
  shields: number;
  hasFortress: boolean;
  isCapital: boolean;
  breached: boolean;
  selected: boolean;
  highlighted: boolean;
  fxKind: FxEvent['kind'] | null;
  fxId: number;
  showLabel: boolean;
  mark: number; // işaretlerin ölçeği: uzaklaştıkça büyür ki okunabilsin
  lang: Lang;
}

/** Bölgenin zemini. */
const RegionShape = memo(function RegionShape(p: Pick<ShapeProps, 'id' | 'bannerId' | 'highlighted' | 'fxKind' | 'fxId'> & { closed: boolean; dim: boolean }) {
  const r = REGION_MAP[p.id];
  const b = p.bannerId ? getBanner(p.bannerId) : null;
  const fill = p.closed ? '#4a4231' : b ? b.field ?? b.color : REALM_MAP[r.realm].tint;
  const stroke = p.highlighted ? '#ffd24a' : b ? b.ink ?? b.dark : NEUTRAL_STROKE;
  const shake = p.fxKind === 'breach' || p.fxKind === 'capital';

  return (
    <motion.g
      key={p.fxId}
      animate={shake ? { x: [0, -6, 6, -5, 5, -2, 2, 0], y: [0, 2, -2, 2, -1, 1, 0, 0] } : { x: 0, y: 0 }}
      transition={{ duration: 0.55 }}
    >
      <path
        data-rid={p.id}
        d={r.d}
        fill={fill}
        fillOpacity={p.dim ? 0.5 : b ? 0.96 : 1}
        stroke={stroke}
        strokeOpacity={p.dim ? 0.6 : 1}
        strokeWidth={p.highlighted ? 2.8 : 1.6}
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
        style={{
          cursor: 'pointer',
          transition: 'fill 0.35s, fill-opacity 0.25s',
        }}
      />
    </motion.g>
  );
});

/** Bölgenin üstündeki işaretler; komşu zeminlerin altında kalmasın diye ayrı katmanda çizilir. */
const RegionMarks = memo(function RegionMarks(p: ShapeProps) {
  const r = REGION_MAP[p.id];
  const b = p.bannerId ? getBanner(p.bannerId) : null;
  const showShield = p.shields > 1 || p.hasFortress || p.isCapital;

  return (
    <g key={p.fxId} pointerEvents="none">
      {p.selected && (
        <path d={r.d} fill="#ffffff" fillOpacity="0.16" stroke="#ffffff" strokeWidth="3" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      )}

      {/* Seçili saldırılabilir hedef için dönen kuşatma halkası */}
      {p.selected && p.highlighted && (
        <circle cx={r.cx} cy={r.cy} r={18} fill="none" stroke="#ffd24a" strokeWidth="2.2" strokeDasharray="6 4" className="march" />
      )}

      <g pointerEvents="none" transform={`translate(${r.cx} ${r.cy}) scale(${p.mark})`}>
        {p.isCapital && (
          <Crown x={-8} y={-29} size={16} color={b?.accent ?? '#ffd24a'} fill={b?.accent ?? '#ffd24a'} strokeWidth={1.5} />
        )}
        {showShield && (
          <g transform="translate(0 -3)">
            <path d="M0,-9 L8,-6 V1.5 Q8,8 0,11 Q-8,8 -8,1.5 V-6 Z" fill={b?.dark ?? '#3d3321'} stroke={b?.accent ?? '#e5d4a1'} strokeWidth="1.3" />
            {p.hasFortress
              ? <Castle x={-5.5} y={-5.5} size={11} color="#fff" strokeWidth={2.2} />
              : <text y="3.5" textAnchor="middle" fontSize="10" fontWeight="800" fill="#fff" fontFamily="Inter, sans-serif">{p.shields}</text>}
          </g>
        )}
        {/* Açık gedik: surda çatlak */}
        {p.breached && (
          <g transform={`translate(${showShield ? 17 : 13} -4)`}>
            <circle r="7" fill="#7f1d1d" stroke="#ffd24a" strokeWidth="1.2" />
            <path d="M1,-5 L-2,-1 L2,1 L-1,5" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
          </g>
        )}
        {!showShield && GREAT_CITIES.has(p.id) && <circle r="3.2" fill="#ffd24a" stroke="#3d2a0c" strokeWidth="1.2" />}
        {p.showLabel && (
          <text y={showShield ? 19 : 14} textAnchor="middle" fontSize={LABEL_SIZE} fontWeight="700" fill="#fff8e7" stroke="#160f09" strokeWidth="2.4" paintOrder="stroke" fontFamily="Inter, sans-serif">
            {r.name[p.lang]}
          </text>
        )}
      </g>

      {/* Kale / Kalkan kırılma çatlağı */}
      {p.fxKind === 'breach' && (
        <motion.path
          key={`c${p.fxId}`}
          d={`M${r.cx - 16},${r.cy - 18} L${r.cx - 4},${r.cy - 3} L${r.cx - 12},${r.cy + 6} L${r.cx + 2},${r.cy + 15} M${r.cx - 4},${r.cy - 3} L${r.cx + 12},${r.cy - 8} L${r.cx + 18},${r.cy + 5}`}
          fill="none"
          stroke="#140c06"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0, opacity: 1 }}
          animate={{ pathLength: 1, opacity: [1, 1, 0] }}
          transition={{ duration: 1.15 }}
          pointerEvents="none"
        />
      )}

      {/* Fetih / İnşa / Savunma halkası */}
      {(p.fxKind === 'capture' || p.fxKind === 'capital' || p.fxKind === 'build' || p.fxKind === 'repel') && (
        <motion.circle
          key={`o${p.fxId}`}
          cx={r.cx}
          cy={r.cy}
          fill="none"
          stroke={p.fxKind === 'repel' ? '#60a5fa' : b?.accent ?? '#ffd24a'}
          strokeWidth="3.5"
          initial={{ r: 5, opacity: 0.95 }}
          animate={{ r: p.fxKind === 'capital' ? 64 : 36, opacity: 0 }}
          transition={{ duration: 0.85 }}
          pointerEvents="none"
        />
      )}
    </g>
  );
});

/** İki bölge arasında kavisli sefer yayı (Quadratic Bezier) hesaplar. */
function arcPath(ax: number, ay: number, bx: number, by: number) {
  const mx = (ax + bx) / 2;
  const my = (ay + by) / 2;
  const dist = Math.hypot(bx - ax, by - ay);
  const lift = Math.min(48, Math.max(18, dist * 0.25));
  const cx = mx;
  const cy = my - lift;
  return { d: `M${ax},${ay} Q${cx},${cy} ${bx},${by}`, cx, cy };
}

/** Haritanın tüm katmanları. Kaydırma ve yakınlaştırma bunu yeniden çalıştırmaz, yalnızca dıştaki <g> taşınır. */
const MapLayers = memo(function MapLayers({ game, lang, selectedId, highlight, dimmed, routes, fx, mark }: Omit<MapProps, 'focusId' | 'onSelect'> & { mark: number }) {
  const hl = new Set(highlight);
  const from = fx?.fromId ? REGION_MAP[fx.fromId] : null;
  const to = fx?.regionId ? REGION_MAP[fx.regionId] : null;
  const fxBanner = fx?.bannerId ? getBanner(fx.bannerId) : null;
  const labels = useMemo(() => visibleLabels(lang, mark, selectedId, game.chapter), [lang, mark, selectedId, game.chapter]);

  const fxArc = from && to ? arcPath(from.cx, from.cy, to.cx, to.cy) : null;
  const camping = fx?.kind === 'march'; // rakibin birliği sorusu bitene dek hedefte bekler

  return (
    <>
      {/* Antik harita enlem/boylam çizgileri */}
      <g stroke="#7cc2d6" strokeOpacity="0.1" strokeWidth="0.8" pointerEvents="none">
        {[200, 400, 600, 800, 1000, 1200, 1400].map((x) => (
          <line key={`v${x}`} x1={x} y1={0} x2={x} y2={MAP_HEIGHT} />
        ))}
        {[200, 400, 600, 800, 1000, 1200, 1400, 1600].map((y) => (
          <line key={`h${y}`} x1={0} y1={y} x2={MAP_WIDTH} y2={y} />
        ))}
      </g>

      {/* Oynanmayan çevre topraklar: harita kenarının dışına doğru devam eder */}
      <g pointerEvents="none" strokeLinejoin="round">
        <path d={ALL_LAND} fill="none" stroke="#7cc2d6" strokeOpacity="0.14" strokeWidth="14" />
        <path d={ALL_LAND} fill="none" stroke="#061218" strokeOpacity="0.55" strokeWidth="5" />
        <path d={MAP_BACKDROP} fill="url(#fadeLand)" />
      </g>

      {/* Deniz geçişleri: kıyısı değmeyen ama komşu sayılan bölgeler */}
      <g pointerEvents="none" stroke="#ffe6a8" strokeOpacity="0.8" strokeWidth="2.4" strokeDasharray="5 4" strokeLinecap="round">
        {SEA_ROUTES.filter((s) => inPlay(game, s.a) && inPlay(game, s.b)).map((s) => (
          <line key={`${s.a}-${s.b}`} x1={s.from[0]} y1={s.from[1]} x2={s.to[0]} y2={s.to[1]} />
        ))}
      </g>

      {/* Gerçek il sınırlarından oluşan oynanabilir bölgeler */}
      <g>
        {REGIONS.map((r) => {
          const s = game.regions[r.id];
          if (!s) return null;
          const owner = game.players.find((p) => p.id === s.owner);
          const isFx = fx?.regionId === r.id;
          return (
            <RegionShape
              key={r.id}
              id={r.id}
              bannerId={owner?.bannerId ?? null}
              highlighted={hl.has(r.id)}
              dim={!!dimmed?.has(r.id)}
              closed={!inPlay(game, r.id)}
              fxKind={isFx ? fx!.kind : null}
              fxId={isFx ? fx!.id : 0}
            />
          );
        })}
      </g>

      <g pointerEvents="none">
        <path d={MAP_RIVERS} fill="none" stroke="url(#fadeRiver)" strokeOpacity="0.55" strokeWidth="1.3" vectorEffect="non-scaling-stroke" />
        <path d={MAP_LAKES} fill="url(#fadeLake)" />
      </g>

      <g>
        {REGIONS.map((r) => {
          const s = game.regions[r.id];
          if (!s || !inPlay(game, r.id)) return null;
          const isFx = fx?.regionId === r.id;
          return (
            <RegionMarks
              key={r.id}
              id={r.id}
              bannerId={game.players.find((p) => p.id === s.owner)?.bannerId ?? null}
              shields={s.shields}
              hasFortress={s.hasFortress}
              isCapital={s.isCapital}
              breached={!!s.breach}
              selected={selectedId === r.id}
              highlighted={hl.has(r.id)}
              fxKind={isFx ? fx!.kind : null}
              fxId={isFx ? fx!.id : 0}
              showLabel={labels.has(r.id)}
              mark={mark}
              lang={lang}
            />
          );
        })}
      </g>

      {/* Fetih bölümünün dışında kalan yerlerin adı: sönük, dokunulmaz */}
      <g pointerEvents="none" opacity="0.55">
        {REGIONS.filter((r) => labels.has(r.id) && !inPlay(game, r.id)).map((r) => (
          <text key={r.id} transform={`translate(${r.cx} ${r.cy}) scale(${mark})`} textAnchor="middle" fontSize={LABEL_SIZE} fontWeight="700" fill="#fff8e7" stroke="#160f09" strokeWidth="2.4" paintOrder="stroke" fontFamily="Inter, sans-serif">
            {r.name[lang]}
          </text>
        ))}
      </g>

      {/* Taktik Saldırı Önizleme Rotası (seçili düşman/tarafsız bölgeye doğru akan kesikli ok) */}
      {routes.map((r) => {
        const [a, b] = [REGION_MAP[r.fromId], REGION_MAP[r.toId]];
        const arc = arcPath(a.cx, a.cy, b.cx, b.cy);
        return (
        <g key={`${r.fromId}>${r.toId}`} pointerEvents="none">
          <path d={arc.d} fill="none" stroke="#00000080" strokeWidth="7.5" strokeLinecap="round" />
          <path
            d={arc.d}
            fill="none"
            stroke={r.color}
            strokeWidth="4.5"
            strokeDasharray="26 5"
            strokeLinecap="round"
            markerEnd="url(#arrowGold)"
            className="march"
          />
        </g>
        );
      })}

      {/* Aktif Saldırı / Savunma Sefer Animasyonu */}
      {fxArc && from && to && fxBanner && (
        <g pointerEvents="none">
          <motion.path
            key={`a${fx!.id}`}
            d={fxArc.d}
            fill="none"
            stroke={fx!.kind === 'defend' ? '#f87171' : fxBanner.accent}
            strokeWidth="4.2"
            strokeLinecap="round"
            markerEnd={fx!.kind === 'defend' ? 'url(#arrowRed)' : 'url(#arrowGold)'}
            initial={{ pathLength: 0, opacity: 1 }}
            animate={{ pathLength: 1, opacity: [1, 1, camping ? 1 : 0] }}
            transition={{ duration: fx!.arrived ? 0 : 1.15 }}
          />
          {/* Yay boyunca ilerleyen ordu/kılıç nişanı */}
          <motion.g
            key={`m${fx!.id}`}
            initial={{ x: from.cx, y: from.cy, scale: 0.6, opacity: 1 }}
            animate={{
              x: [from.cx, fxArc.cx, to.cx],
              y: [from.cy, fxArc.cy, to.cy],
              scale: [0.8, 1.25, 1],
              opacity: [1, 1, camping ? 1 : 0],
            }}
            transition={{ duration: fx!.arrived ? 0 : 0.95, ease: 'easeInOut' }}
          >
            <circle r="11" fill={fxBanner.color} stroke={fxBanner.accent} strokeWidth="2" />
            {fx!.kind === 'defend' ? (
              <Shield x={-6} y={-6} size={12} color="#fff" />
            ) : (
              <Swords x={-6} y={-6} size={12} color="#fff" />
            )}
          </motion.g>
          {/* Çarpışma kıvılcımı */}
          <motion.circle
            key={`h${fx!.id}`}
            cx={to.cx}
            cy={to.cy}
            r="10"
            fill={fx!.kind === 'defend' ? '#f87171' : fxBanner.accent}
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: [0, 2.2, 0], opacity: [0, 0.9, 0] }}
            transition={{ duration: 0.55, delay: 0.65 }}
          />
        </g>
      )}

      {/* Orta Çağ Pusula Gülü (Atlantik köşesinde dekoratif) */}
      <g transform="translate(110 640)" opacity="0.35" pointerEvents="none">
        <circle r="34" fill="none" stroke="#e3b341" strokeWidth="1.2" />
        <circle r="28" fill="none" stroke="#e3b341" strokeWidth="0.6" strokeDasharray="3 3" />
        <polygon points="0,-32 6,-6 32,0 6,6 0,32 -6,6 -32,0 -6,-6" fill="#e3b341" />
        <polygon points="0,-20 4,-4 20,0 4,4 0,20 -4,4 -20,0 -4,-4" fill="#14323f" />
        <text y="-38" textAnchor="middle" fontSize="10" fontWeight="800" fill="#e3b341" fontFamily="Cinzel, serif">N</text>
      </g>
    </>
  );
});

export function MapCanvas({ game, lang, selectedId, highlight, dimmed, routes, fx, focusId, onSelect }: MapProps) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 360, h: 560 });
  const [view, setView] = useState<View>({ k: 0.5, x: 0, y: 0 });
  // Parmak saniyede 120'den çok olay üretebilir; hepsi burada birikir, ekrana karede bir kez yansır
  const viewRef = useRef(view);
  const frame = useRef(0);
  const move = useCallback((fn: (v: View) => View) => {
    viewRef.current = fn(viewRef.current);
    frame.current ||= requestAnimationFrame(() => { frame.current = 0; setView(viewRef.current); });
  }, []);
  useEffect(() => {
    setView(viewRef.current);
    return () => { cancelAnimationFrame(frame.current); frame.current = 0; };
  }, []);
  const inited = useRef(false);

  const fitK = Math.min(size.w / MAP_WIDTH, size.h / MAP_HEIGHT);
  const minK = fitK * 0.95;
  const homeK = Math.min(1.1, Math.max(fitK * 1.7, 0.8));

  const clamp = useCallback((v: View, w = size.w, h = size.h): View => {
    const mw = MAP_WIDTH * v.k;
    const mh = MAP_HEIGHT * v.k;
    const m = 90;
    const x = mw + m * 2 <= w ? (w - mw) / 2 : Math.min(m, Math.max(w - mw - m, v.x));
    const y = mh + m * 2 <= h ? (h - mh) / 2 : Math.min(m, Math.max(h - mh - m, v.y));
    return { k: v.k, x, y };
  }, [size.w, size.h]);

  const centerOn = useCallback((mx: number, my: number, k: number) => {
    move(() => clamp({ k, x: size.w / 2 - mx * k, y: size.h / 2 - my * k }));
  }, [clamp, move, size.w, size.h]);

  useLayoutEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  // İlk açılış: haritanın kalbine, İstanbul'a odakla
  useEffect(() => {
    if (inited.current || size.w < 50) return;
    inited.current = true;
    centerOn(HOME.cx, HOME.cy, homeK);
  }, [size, homeK, centerOn]);

  useEffect(() => {
    if (!focusId || !REGION_MAP[focusId]) return;
    const r = REGION_MAP[focusId];
    centerOn(r.cx, r.cy, Math.max(viewRef.current.k, homeK));
  }, [focusId]); // eslint-disable-line react-hooks/exhaustive-deps

  const zoomAt = useCallback((cx: number, cy: number, factor: number) => {
    move((v) => {
      const k = Math.min(5, Math.max(minK, v.k * factor));
      const f = k / v.k;
      return clamp({ k, x: cx - (cx - v.x) * f, y: cy - (cy - v.y) * f });
    });
  }, [clamp, minK, move]);

  const pts = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(0);

  const onPointerDown = (e: React.PointerEvent) => {
    // Sürüklerken düello açılırsa veya bölge yeniden çizilirse parmağın kalktığı bilgisi kaybolmasın
    try { box.current!.setPointerCapture(e.pointerId); } catch { /* parmak çoktan kalkmış */ }
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved.current = pts.current.size === 1 ? 0 : 999;
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const prev = pts.current.get(e.pointerId);
    if (!prev) return;
    const rect = box.current!.getBoundingClientRect();
    if (pts.current.size === 1) {
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      moved.current += Math.abs(dx) + Math.abs(dy);
      if (moved.current > 6) move((v) => clamp({ ...v, x: v.x + dx, y: v.y + dy }));
    } else if (pts.current.size === 2) {
      const others = [...pts.current.entries()].find(([id]) => id !== e.pointerId)![1];
      const d0 = Math.hypot(prev.x - others.x, prev.y - others.y);
      const d1 = Math.hypot(e.clientX - others.x, e.clientY - others.y);
      if (d0 > 0) zoomAt((e.clientX + others.x) / 2 - rect.left, (e.clientY + others.y) / 2 - rect.top, d1 / d0);
    }
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const onPointerUp = (e: React.PointerEvent) => {
    if (!pts.current.has(e.pointerId)) return;
    const wasSingle = pts.current.size === 1;
    pts.current.delete(e.pointerId);
    if (wasSingle && moved.current < 8 && e.type === 'pointerup') {
      const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-rid]') as HTMLElement | null;
      onSelect(el ? el.dataset.rid! : null);
    }
  };
  const onWheel = (e: React.WheelEvent) => {
    const rect = box.current!.getBoundingClientRect();
    zoomAt(e.clientX - rect.left, e.clientY - rect.top, e.deltaY < 0 ? 1.16 : 1 / 1.16);
  };

  // Harita ekran kartında hazır bir resim gibi durur: kaydırmak onu yeniden çizdirmez.
  // Yakınlaştırırken resim büyütülür, parmak durunca yeni ölçekte net olarak çizilir.
  const [drawnK, setDrawnK] = useState(view.k);
  useEffect(() => {
    if (drawnK === view.k) return;
    const id = setTimeout(() => setDrawnK(view.k), 140);
    return () => clearTimeout(id);
  }, [view.k, drawnK]);

  // 0.1'lik adımlar: yakınlaştırma sırasında 81 bölgenin her karede yeniden çizilmesini önler
  const mark = Math.max(0.3, Math.round(12 * Math.pow(view.k, -0.65)) / 10);

  return (
    <div
      ref={box}
      className="sea relative h-full w-full touch-none overflow-hidden"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onLostPointerCapture={onPointerUp}
      onWheel={onWheel}
    >
      {/* Antik deniz paralaks dokusu */}
      <div
        className="pointer-events-none absolute -inset-[52px] opacity-25 will-change-transform"
        style={{
          backgroundImage: 'radial-gradient(circle, #79b8cb 1px, transparent 1.5px)',
          backgroundSize: '52px 52px',
          transform: `translate3d(${(view.x * 0.12) % 52}px, ${(view.y * 0.12) % 52}px, 0)`,
        }}
      />

      <div className="absolute left-0 top-0 origin-top-left will-change-transform"
        style={{ transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.k / drawnK})` }}>
      <svg width={MAP_WIDTH * drawnK} height={MAP_HEIGHT * drawnK} viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`} className="block max-w-none overflow-visible">
        <defs>
          {/* Oynanmayan topraklar uzaklaştıkça denize karışır; haritanın dışında yarım kalmış kıta görünmez */}
          {[['fadeLand', '#4a4231'], ['fadeRiver', '#2f6f86'], ['fadeLake', '#1b4456']].map(([id, color]) => (
            <radialGradient key={id} id={id} gradientUnits="userSpaceOnUse" cx={MAP_WIDTH / 2} cy={MAP_HEIGHT * 0.58} r={MAP_WIDTH * 0.76}>
              <stop offset="0.68" stopColor={color} />
              <stop offset="1" stopColor={color} stopOpacity="0" />
            </radialGradient>
          ))}
          <marker id="arrowGold" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#ffd24a" />
          </marker>
          <marker id="arrowRed" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#f87171" />
          </marker>
        </defs>

        <MapLayers game={game} lang={lang} selectedId={selectedId} highlight={highlight} dimmed={dimmed} routes={routes} fx={fx} mark={mark} />
      </svg>
      </div>

      {/* Kenarlara doğru koyulaşan eski harita havası */}
      <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_70px_20px_rgba(8,18,24,.75)]" />

      {/* Yakınlaştırma & Ortalama kontrolleri */}
      <div className="absolute bottom-3 right-3 flex flex-col gap-2">
        {[
          { icon: <Plus size={18} />, f: () => zoomAt(size.w / 2, size.h / 2, 1.3), l: '+' },
          { icon: <Minus size={18} />, f: () => zoomAt(size.w / 2, size.h / 2, 1 / 1.3), l: '-' },
          { icon: <LocateFixed size={18} />, f: () => centerOn(MAP_WIDTH / 2, MAP_HEIGHT / 2, minK), l: t(lang, 'recenter') },
        ].map((b, i) => (
          <button
            key={i}
            aria-label={b.l}
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            onClick={b.f}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-amber-200/40 bg-black/65 text-amber-100 shadow-lg active:scale-90"
          >
            {b.icon}
          </button>
        ))}
      </div>
    </div>
  );
}
