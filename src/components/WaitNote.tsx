import { useEffect, useState } from 'react';
import { useBoard } from '../multiplayer/board';
import { useNet } from '../multiplayer/net';
import { getBanner } from '../data/banners';
import { t } from '../utils/i18n';
import { askLeave } from './LeaveDialog';

/** Bu kadar saniyeden uzun süren bekleyişte menüye dönme düğmesi çıkar. */
const EXIT_AFTER = 12;

/** Arkadaş maçında kimi, en çok ne kadar beklediğimi söyler: hareketsiz ekran donmuş sanılmasın. */
export function WaitNote({ idle }: { idle: string }) {
  const { game, lang, goMenu, link } = useBoard();
  const [, tick] = useState(0);
  const [from] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(id);
  }, []);
  const queued = useNet((s) => !!s.queued);
  const [worst] = useNet.getState().awaited().sort((a, b) => b.left - a.left);
  const name = worst && game ? getBanner(game.players[worst.seat].bannerId).name[lang] : '';
  const text = link !== 'open' ? t(lang, queued ? 'waitQueued' : 'mpReconnecting')
    : !worst ? idle
      : t(lang, worst.absent ? 'waitAbsent' : worst.late ? 'waitLate' : 'waitThinks', { a: name, n: Math.max(1, worst.left) });
  return (
    <div role="status" className="text-center text-sm font-bold">
      <span className="tabular-nums">{text}</span>
      {(link !== 'open' || worst?.late || worst?.absent) && Date.now() - from > EXIT_AFTER * 1000 && (
        <button type="button" onClick={(e) => { e.stopPropagation(); askLeave('online', goMenu); }} className="gilt gilt-s gilt-iron mx-auto mt-2 block px-4 py-2 text-xs font-bold">{t(lang, 'leaveYes')}</button>
      )}
    </div>
  );
}
