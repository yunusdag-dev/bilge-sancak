import confetti from 'canvas-confetti';

const reduce = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Bölge fethi: küçük, renkli patlama. */
export function conquestConfetti(colors: string[]) {
  if (reduce()) return;
  confetti({ particleCount: 60, spread: 70, startVelocity: 35, origin: { y: 0.55 }, colors, scalar: 0.9, disableForReducedMotion: true });
}

/** Başkent düşürme / maç sonu: büyük çok yönlü patlama. */
export function grandConfetti(colors: string[]) {
  if (reduce()) return;
  const end = Date.now() + 1600;
  const frame = () => {
    confetti({ particleCount: 6, angle: 60, spread: 60, origin: { x: 0, y: 0.8 }, colors });
    confetti({ particleCount: 6, angle: 120, spread: 60, origin: { x: 1, y: 0.8 }, colors });
    if (Date.now() < end) requestAnimationFrame(frame);
  };
  frame();
  confetti({ particleCount: 140, spread: 100, startVelocity: 45, origin: { y: 0.5 }, colors });
}
