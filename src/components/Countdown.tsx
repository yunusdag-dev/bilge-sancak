import { useEffect, useRef, useState } from 'react';
import { Zap } from 'lucide-react';
import { haptic } from '../utils/native';
import { sfx } from '../utils/sound';

/**
 * Geri sayım. Çubuğu her karede React yerine doğrudan boyar: yalnızca GPU'nun taşıdığı bir
 * ölçekleme değişir, soru ekranı saniyede 60 kez yeniden kurulmaz (telefonda ısınma ve ses kesilmesi yapıyordu).
 * start duvar saatiyledir: uygulama arkadayken de işler, dönünce süresi geçmişse hemen dolar.
 */
export function Countdown({ start, seconds, stopped, onTimeUp }: { start: number; seconds: number; stopped: boolean; onTimeUp: () => void }) {
  const bar = useRef<HTMLDivElement>(null);
  const [left, setLeft] = useState(seconds);
  const timeUp = useRef(onTimeUp);
  timeUp.current = onTimeUp;

  useEffect(() => {
    if (stopped) return;
    let raf = 0;
    let last = -1;
    const loop = () => {
      const remain = Math.max(0, seconds - (Date.now() - start) / 1000);
      const pct = remain / seconds;
      if (bar.current) {
        bar.current.style.transform = `scaleX(${pct})`;
        bar.current.style.background = pct > 0.5 ? '#4ade80' : pct > 0.25 ? '#fbbf24' : '#ef4444';
      }
      const s = Math.ceil(remain);
      if (s !== last) {
        if (s > 0 && s <= 3) { sfx.tick(); haptic('tick'); }
        last = s;
        setLeft(s);
      }
      if (remain <= 0) return timeUp.current();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [start, seconds, stopped]);

  return (
    <div className="mb-3 flex items-center gap-2">
      <div className="groove h-3.5 flex-1 overflow-hidden rounded-full border border-[#a8772f] p-px">
        <div ref={bar} className="h-full origin-left rounded-full" />
      </div>
      <span className="flex w-10 items-center justify-end gap-1 text-xs font-extrabold tabular-nums"><Zap size={13} className="text-amber-700" />{left}s</span>
    </div>
  );
}
