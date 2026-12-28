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
    p.style.cssText = `position:absolute;left:${x * 100}%;top:${y * 100}%;width:${s}px;height:${s * (i % 3 ? 0.6 : 1)}px;border-radius:${i % 3 ? 1 : 99}px;opacity:0;background:${colors[i % colors.length]}`;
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
  burst({ count: 56, x: 0.5, y: 0.55, angle: 90, spread: 80, speed: 0.75 }, colors);
}

/** Başkent düşürme / maç sonu: ortadan ve iki yandan büyük patlama. */
export function grandConfetti(colors: string[]) {
  burst({ count: 80, x: 0.5, y: 0.5, angle: 90, spread: 110, speed: 0.95 }, colors);
  for (const wait of [250, 800]) {
    setTimeout(() => {
      burst({ count: 24, x: 0, y: 0.8, angle: 60, spread: 60, speed: 0.95 }, colors);
      burst({ count: 24, x: 1, y: 0.8, angle: 120, spread: 60, speed: 0.95 }, colors);
    }, wait);
  }
}

/** Doğru cevap: şıkkın kenarından savrulan altın kıvılcımlar ve yayılan ışık halkası. */
export function goldenHit(el: Element | null) {
  if (!el || reduce() || typeof document.body.animate !== 'function') return;
  const r = el.getBoundingClientRect();
  const box = document.createElement('div');
  box.setAttribute('aria-hidden', 'true');
  box.style.cssText = 'position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:100;contain:strict';
  const wave = document.createElement('i');
  wave.style.cssText = `position:absolute;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;border-radius:14px;border:4px solid #ffb31a;box-shadow:0 0 26px 4px #ff9d00,inset 0 0 20px #ffc53d`;
  wave.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(1.18,1.9)', opacity: 0 }], { duration: 520, easing: 'cubic-bezier(.1,.7,.3,1)', fill: 'forwards' });
  box.append(wave);
  for (let i = 0; i < 56; i++) {
    const p = document.createElement('i');
    const side = Math.random() * 2 - 1;
    const down = Math.random() < 0.4 ? 1 : -1;
    const long = 9 + Math.random() * 15;
    const angle = Math.atan2(down * (0.5 + Math.random()), side * 1.3);
    const far = 50 + Math.random() * 120;
    p.style.cssText = `position:absolute;left:${r.left + r.width * (0.5 + side * 0.48)}px;top:${down < 0 ? r.top : r.bottom}px;width:${long}px;height:4px;margin:-2px 0 0 ${-long / 2}px;border-radius:9px;opacity:0;background:linear-gradient(90deg,#e8590000,#f07800 45%,#ffc21a 85%,#fff3b0);box-shadow:0 0 6px #ff8c00aa`;
    const [dx, dy, turn] = [Math.cos(angle) * far, Math.sin(angle) * far, `rotate(${angle}rad)`];
    p.animate([
      { transform: `translate(0,0) ${turn} scale(1)`, opacity: 1, easing: 'cubic-bezier(.1,.7,.3,1)' },
      { transform: `translate(${dx}px,${dy}px) ${turn} scale(.9)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${dx * 1.12}px,${dy * 1.12 + 26}px) ${turn} scale(.2)`, opacity: 0 },
    ], { duration: 480 + Math.random() * 380, fill: 'forwards' });
    box.append(p);
  }
  document.body.append(box);
  setTimeout(() => box.remove(), 950);
}

/** Yanlış cevap: şıktan başlayıp kartı yaran çatlaklar ve kısa bir sarsıntı. */
export function shatter(el: Element | null, card: Element | null) {
  if (!el || !card || reduce() || typeof document.body.animate !== 'function') return;
  const c = card.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('viewBox', `0 0 ${c.width} ${c.height}`);
  svg.style.cssText = `position:fixed;left:${c.left}px;top:${c.top}px;width:${c.width}px;height:${c.height}px;pointer-events:none;z-index:100;border-radius:22px;overflow:hidden`;
  const [ox, oy] = [r.left - c.left + r.width * (0.3 + Math.random() * 0.4), r.top - c.top + r.height / 2];
  const line = (d: string, color: string, width: number, shift: number) => {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', d);
    p.setAttribute('fill', 'none');
    p.setAttribute('stroke', color);
    p.setAttribute('stroke-width', String(width));
    p.setAttribute('stroke-linejoin', 'bevel');
    p.setAttribute('pathLength', '1');
    p.setAttribute('stroke-dasharray', '1');
    p.setAttribute('transform', `translate(${shift} ${shift})`);
    svg.append(p);
    p.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 170, easing: 'cubic-bezier(.1,.8,.3,1)', fill: 'both' });
  };
  for (let i = 0; i < 9; i++) {
    let angle = (i / 9) * Math.PI * 2 + Math.random() * 0.5;
    let [x, y] = [ox, oy];
    let d = `M${x} ${y}`;
    let twig = '';
    const steps = 5 + Math.floor(Math.random() * 6);
    for (let k = 0; k < steps; k++) {
      angle += (Math.random() - 0.5) * 1.1;
      const go = 13 + Math.random() * 27;
      x += Math.cos(angle) * go;
      y += Math.sin(angle) * go;
      d += `L${x.toFixed(1)} ${y.toFixed(1)}`;
      if (!twig && k > 1 && Math.random() < 0.6) {
        const side = angle + (Math.random() < 0.5 ? -0.9 : 0.9);
        twig = `M${x} ${y}l${Math.cos(side) * 17} ${Math.sin(side) * 17}l${Math.cos(side + 0.5) * 15} ${Math.sin(side + 0.5) * 15}`;
      }
    }
    line(d, '#fff6dcb0', 1.2, 1.1); // yarığın ışık alan kenarı
    line(d, '#2a0d06d0', 1.8, 0);
    if (twig) line(twig, '#2a0d06c0', 1.1, 0);
  }
  document.body.append(svg);
  svg.animate([{ opacity: 1 }, { opacity: 1, offset: 0.4 }, { opacity: 0 }], { duration: 850, fill: 'forwards' });
  // `translate` ayrı bir özelliktir: kartın kendi açılış hareketini bozmaz
  card.animate([{ translate: '0 0' }, { translate: '-9px 4px' }, { translate: '8px -5px' }, { translate: '-5px 3px' }, { translate: '3px -1px' }, { translate: '0 0' }], { duration: 340 });
  setTimeout(() => svg.remove(), 1100);
}
