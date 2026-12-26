/**
 * Konfeti: <canvas> KULLANMAZ. Tam ekran canvas, Android WebView'de bütün ekranı bembeyaz bırakıyordu
 * (Honor 400, 0.6.2). Parçalar küçük kutulardır; yalnızca transform ve opacity ile oynatılır.
 */
const reduce = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

interface Burst { count: number; x: number; y: number; angle: number; spread: number; speed: number }

function burst({ count, x, y, angle, spread, speed }: Burst, colors: string[]) {
  if (reduce() || typeof document.body.animate !== 'function') return;
  const box = document.createElement('div');
  box.setAttribute('aria-hidden', 'true');
  box.style.cssText = 'position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:100;contain:strict';
  const unit = Math.min(window.innerWidth, 520);
  for (let i = 0; i < count; i++) {
    const p = document.createElement('i');
    const s = 5 + Math.random() * 5;
    p.style.cssText = `position:absolute;left:${x * 100}%;top:${y * 100}%;width:${s}px;height:${s * 0.6}px;opacity:0;background:${colors[i % colors.length]}`;
    const a = ((angle + (Math.random() - 0.5) * spread) * Math.PI) / 180;
    const d = unit * speed * (0.35 + Math.random() * 0.65);
    const dx = Math.cos(a) * d;
    const up = -Math.sin(a) * d;
    const spin = (Math.random() - 0.5) * 1080;
    box.append(p);
    p.animate([
      { transform: 'translate(0,0)', opacity: 1, easing: 'cubic-bezier(.15,.7,.4,1)' },
      { transform: `translate(${dx * 0.8}px,${up}px) rotate(${spin * 0.5}deg)`, opacity: 1, offset: 0.4, easing: 'cubic-bezier(.5,0,.9,.6)' },
      { transform: `translate(${dx}px,${up + unit * 0.9}px) rotate(${spin}deg)`, opacity: 0 },
    ], { duration: 1300 + Math.random() * 700, fill: 'forwards' });
  }
  document.body.append(box);
  setTimeout(() => box.remove(), 2100);
}

/** Bölge fethi: küçük, renkli patlama. */
export function conquestConfetti(colors: string[]) {
  burst({ count: 36, x: 0.5, y: 0.55, angle: 90, spread: 80, speed: 0.75 }, colors);
}

/** Başkent düşürme / maç sonu: ortadan ve iki yandan büyük patlama. */
export function grandConfetti(colors: string[]) {
  burst({ count: 50, x: 0.5, y: 0.5, angle: 90, spread: 110, speed: 0.95 }, colors);
  for (const wait of [250, 800]) {
    setTimeout(() => {
      burst({ count: 16, x: 0, y: 0.8, angle: 60, spread: 60, speed: 0.95 }, colors);
      burst({ count: 16, x: 1, y: 0.8, angle: 120, spread: 60, speed: 0.95 }, colors);
    }, wait);
  }
}
