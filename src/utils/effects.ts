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

/** Ekranı bir an kaplayan ışık: yalnız opaklığı oynar. */
function wash(box: HTMLElement, background: string, peak: number, ms: number) {
  const w = document.createElement('i');
  w.style.cssText = `position:absolute;inset:0;opacity:0;background:${background}`;
  w.animate([{ opacity: 0 }, { opacity: peak, offset: 0.14 }, { opacity: 0 }], { duration: ms, easing: 'ease-out', fill: 'forwards' });
  box.append(w);
}

/** Doğru cevap: şıkkın kenarından savrulan altın kıvılcımlar ve yayılan ışık halkası. */
export function goldenHit(el: Element | null) {
  if (!el || reduce() || typeof document.body.animate !== 'function') return;
  const r = el.getBoundingClientRect();
  const box = document.createElement('div');
  box.setAttribute('aria-hidden', 'true');
  box.style.cssText = 'position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:100;contain:strict';
  const [mx, my] = [r.left + r.width / 2, r.top + r.height / 2];
  wash(box, `radial-gradient(circle at ${mx}px ${my}px,#ffd76a66,#ffb52a22 38%,transparent 66%)`, 1, 900);
  // Şıkkın arkasından açılan güneş huzmeleri
  const rays = document.createElement('i');
  const wide = Math.max(r.width * 1.9, 460);
  rays.style.cssText = `position:absolute;left:${mx - wide / 2}px;top:${my - wide / 2}px;width:${wide}px;height:${wide}px;border-radius:50%;opacity:0;background:repeating-conic-gradient(#ffcf5400 0 7deg,#ffd76a88 11deg,#ffcf5400 15deg 24deg);-webkit-mask-image:radial-gradient(#000 12%,transparent 68%);mask-image:radial-gradient(#000 12%,transparent 68%)`;
  rays.animate([{ transform: 'rotate(0) scale(.35)', opacity: 0 }, { transform: 'rotate(16deg) scale(1)', opacity: 0.9, offset: 0.3 }, { transform: 'rotate(38deg) scale(1.12)', opacity: 0 }], { duration: 1050, easing: 'cubic-bezier(.15,.7,.3,1)', fill: 'forwards' });
  box.append(rays);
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
    p.style.cssText = `position:absolute;left:${r.left + r.width * (0.5 + side * 0.48)}px;top:${down < 0 ? r.top : r.bottom}px;width:${long}px;height:4px;margin:-2px 0 0 ${-long / 2}px;border-radius:9px;opacity:0;background:linear-gradient(90deg,#e8590000,#f07800 45%,#ffc21a 85%,#fff3b0)`;
    const [dx, dy, turn] = [Math.cos(angle) * far, Math.sin(angle) * far, `rotate(${angle}rad)`];
    p.animate([
      { transform: `translate(0,0) ${turn} scale(1)`, opacity: 1, easing: 'cubic-bezier(.1,.7,.3,1)' },
      { transform: `translate(${dx}px,${dy}px) ${turn} scale(.9)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${dx * 1.12}px,${dy * 1.12 + 26}px) ${turn} scale(.2)`, opacity: 0 },
    ], { duration: 480 + Math.random() * 380, fill: 'forwards' });
    box.append(p);
  }
  document.body.append(box);
  setTimeout(() => box.remove(), 1150);
}

/** Doğru cevabın ödülü: şıktan havalanan altınlar yay çizip kazanılan altının yazısına düşer. */
export function coinFlight(from: Element | null, to: Element | null) {
  if (!from || !to || reduce() || typeof document.body.animate !== 'function') return;
  const [a, b] = [from.getBoundingClientRect(), to.getBoundingClientRect()];
  const box = document.createElement('div');
  box.setAttribute('aria-hidden', 'true');
  box.style.cssText = 'position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:101;contain:strict';
  for (let i = 0; i < 14; i++) {
    const p = document.createElement('i');
    const x = a.left + a.width * (0.12 + Math.random() * 0.76);
    const y = a.top + a.height / 2;
    p.style.cssText = `position:absolute;left:${x - 9}px;top:${y - 9}px;width:18px;height:18px;border-radius:50%;opacity:0;background:radial-gradient(circle at 35% 30%,#fff3b0,#ffcf3a 38%,#d98a00 78%);box-shadow:inset 0 0 0 2px #a96200,0 1px 3px #0006`;
    const [dx, dy] = [b.left + b.width / 2 - x, b.top + b.height / 2 - y];
    const [sway, up] = [(Math.random() - 0.5) * 90, 45 + Math.random() * 75];
    p.animate([
      { transform: 'translate(0,0) scale(.3) rotateY(0)', opacity: 0, easing: 'cubic-bezier(.15,.7,.4,1)' },
      { transform: `translate(${sway}px,${-up}px) scale(1.1) rotateY(360deg)`, opacity: 1, offset: 0.45, easing: 'cubic-bezier(.6,0,.9,.6)' },
      { transform: `translate(${dx}px,${dy}px) scale(.6) rotateY(900deg)`, opacity: 1, offset: 0.96 },
      { transform: `translate(${dx}px,${dy}px) scale(.2) rotateY(900deg)`, opacity: 0 },
    ], { duration: 720, delay: i * 32, fill: 'both' });
    box.append(p);
  }
  document.body.append(box);
  setTimeout(() => box.remove(), 1300);
}

/** Yanlış cevabın darbesi: gökten şıkka inen yıldırım, kenarları saran kızıllık ve karttan dökülen kırıklar. */
function strike(x: number, y: number) {
  const box = document.createElement('div');
  box.setAttribute('aria-hidden', 'true');
  box.style.cssText = 'position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:99;contain:strict';
  wash(box, 'radial-gradient(ellipse at center,transparent 38%,#7a0a0ab0 78%,#3a0303e6)', 1, 900);
  wash(box, `radial-gradient(circle at ${x}px ${y}px,#e8f0ffb0,#9db8ff30 30%,transparent 60%)`, 0.8, 260);
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('width', '100%');
  svg.setAttribute('height', '100%');
  svg.style.cssText = 'position:absolute;inset:0;opacity:0';
  const top = x + (Math.random() - 0.5) * 150;
  let d = `M${top.toFixed(1)} -10`;
  const fork: string[] = [];
  for (let k = 1; k <= 11; k++) {
    const [px, py] = [top + (x - top) * (k / 11) + (k < 11 ? (Math.random() - 0.5) * 46 : 0), (y * k) / 11];
    d += `L${px.toFixed(1)} ${py.toFixed(1)}`;
    if (k === 4 || k === 7) { const s = Math.random() < 0.5 ? -1 : 1; fork.push(`M${px} ${py}l${s * 26} ${y * 0.07}l${s * 9} ${y * 0.05}l${s * 24} ${y * 0.06}`); }
  }
  for (const [path, color, width] of [[d, '#7fa4ff66', 11], [d, '#cfe0ff', 4.5], [d, '#fff', 2], ...fork.map((f) => [f, '#dbe7ff', 1.8])] as [string, string, number][]) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', path);
    p.setAttribute('fill', 'none');
    p.setAttribute('stroke', color);
    p.setAttribute('stroke-width', String(width));
    p.setAttribute('stroke-linejoin', 'round');
    svg.append(p);
  }
  svg.animate([{ opacity: 0 }, { opacity: 1, offset: 0.06 }, { opacity: 0.85, offset: 0.4 }, { opacity: 0 }], { duration: 420, fill: 'forwards' });
  box.append(svg);
  for (let i = 0; i < 22; i++) {
    const p = document.createElement('i');
    const s = 7 + Math.random() * 13;
    const side = Math.random() * 2 - 1;
    p.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:${s}px;height:${s}px;opacity:0;background:${['#e9d6a8', '#cbb079', '#7a2318', '#3a1a10'][i % 4]};clip-path:polygon(${i % 2 ? '10% 0,100% 35%,40% 100%' : '0 20%,80% 0,100% 80%,30% 100%'})`;
    const [dx, up, spin] = [side * (40 + Math.random() * 150), 30 + Math.random() * 90, (Math.random() - 0.5) * 900];
    p.animate([
      { transform: 'translate(0,0)', opacity: 1, easing: 'cubic-bezier(.15,.7,.4,1)' },
      { transform: `translate(${dx * 0.65}px,${-up}px) rotate(${spin * 0.4}deg)`, opacity: 1, offset: 0.32, easing: 'cubic-bezier(.5,0,.9,.6)' },
      { transform: `translate(${dx}px,${190 + Math.random() * 160}px) rotate(${spin}deg)`, opacity: 0 },
    ], { duration: 760 + Math.random() * 380, fill: 'forwards' });
    box.append(p);
  }
  document.body.append(box);
  setTimeout(() => box.remove(), 1250);
}

/** Yanlış cevap: yıldırımın düştüğü şıktan başlayıp kartı yaran çatlaklar ve sert bir sarsıntı. */
export function shatter(el: Element | null, card: Element | null) {
  if (!el || !card || reduce() || typeof document.body.animate !== 'function') return;
  const c = card.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('viewBox', `0 0 ${c.width} ${c.height}`);
  svg.style.cssText = `position:fixed;left:${c.left}px;top:${c.top}px;width:${c.width}px;height:${c.height}px;pointer-events:none;z-index:100;border-radius:22px;overflow:hidden`;
  const [ox, oy] = [r.left - c.left + r.width * (0.3 + Math.random() * 0.4), r.top - c.top + r.height / 2];
  strike(c.left + ox, r.top + r.height / 2);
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
  card.animate([{ translate: '0 0' }, { translate: '-13px 7px' }, { translate: '12px -8px' }, { translate: '-9px 5px' }, { translate: '6px -3px' }, { translate: '-3px 1px' }, { translate: '0 0' }], { duration: 440 });
  setTimeout(() => svg.remove(), 1100);
}
