import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useGame, nearestOwnedNeighbor } from '../store/useGame';
import { getBanner } from '../data/banners';
import { attackableRegions, thinkDelay } from '../utils/botAI';
import { conquestConfetti, grandConfetti } from '../utils/effects';
import { sfx } from '../utils/sound';
import { MapCanvas } from './MapCanvas';
import { TopBar } from './TopBar';
import { RegionActionPanel } from './RegionActionPanel';
import { DuelModal } from './DuelModal';

/** Harita ekranı: gerçekçi harita + taktik sefer önizlemesi + Orta Çağ sesleri + düello. */
export function MapScreen() {
  const { game, lang, duel, fx, botAct, clearFx } = useGame();
  const [selected, setSelected] = useState<string | null>(null);

  const myTurn = !!game && game.phase === 'play' && game.currentPlayer === 0 && !duel;
  const attackable = useMemo(
    () => (game && myTurn ? attackableRegions(game, 'p0') : []),
    [game, myTurn],
  );

  // Seçili saldırılabilir hedef için canlı sefer önizleme oku
  const previewRoute = useMemo(() => {
    if (!game || !myTurn || !selected || !attackable.includes(selected)) return null;
    const fromId = nearestOwnedNeighbor(game, 'p0', selected);
    if (!fromId) return null;
    return { fromId, toId: selected, color: getBanner(game.players[0].bannerId).accent };
  }, [game, myTurn, selected, attackable]);

  const cur = game?.players[game.currentPlayer];
  useEffect(() => {
    if (!game || game.phase !== 'play' || duel || !cur?.isBot) return;
    const id = setTimeout(botAct, thinkDelay(cur.botLevel ?? 'medium'));
    return () => clearTimeout(id);
  }, [game?.currentPlayer, game?.round, game?.phase, !!duel]); // eslint-disable-line react-hooks/exhaustive-deps

  // Orta Çağ ses efektleri ve konfeti (Saldırı vs Savunma ayrı sesler)
  useEffect(() => {
    if (!fx || !game) return;
    const mine = fx.bannerId === game.players[0].bannerId;
    const colors = fx.bannerId ? [getBanner(fx.bannerId).color, getBanner(fx.bannerId).accent, '#ffd24a'] : ['#ffd24a'];
    switch (fx.kind) {
      case 'attack':
        if (!mine) sfx.attackCharge(); // Oyuncu saldırırken buton zaten attackCharge çalar
        break;
      case 'defend':
        sfx.defendBrace(); // Rakip sana saldırınca kale uyarı çanı + kalkan kilitleme!
        break;
      case 'breach':
        sfx.shieldBreak();
        setTimeout(sfx.crumble, 200);
        break;
      case 'capture':
        sfx.conquer();
        if (mine) conquestConfetti(colors);
        break;
      case 'capital':
        sfx.crumble();
        setTimeout(sfx.fanfare, 320);
        if (mine) grandConfetti(colors);
        break;
      case 'build':
        if (!mine) sfx.build();
        break;
      case 'repel':
        sfx.defendSuccess();
        break;
    }
    const id = setTimeout(clearFx, fx.kind === 'capital' ? 2200 : 1500);
    return () => clearTimeout(id);
  }, [fx?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!game) return null;
  const myCapital = game.players[0].capitalId;

  return (
    <div className="flex h-full flex-col">
      <TopBar />
      <div className="relative min-h-0 flex-1">
        <MapCanvas
          game={game}
          lang={lang}
          selectedId={selected}
          highlight={attackable}
          previewRoute={previewRoute}
          fx={fx}
          focusId={myCapital}
          onSelect={(id) => { if (id) sfx.click(); setSelected(id); }}
        />
        <AnimatePresence mode="wait">
          {game.log[0] && (
            <motion.div key={game.log[0]} initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }}
              className="pointer-events-none absolute left-1/2 top-2 max-w-[92%] -translate-x-1/2 rounded-full border border-amber-700/60 bg-black/75 px-3 py-1 text-center text-[11px] font-semibold text-amber-100 shadow-lg">
              {game.log[0]}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <RegionActionPanel selectedId={selected} attackable={attackable} onDone={() => setSelected(null)} />
      {duel && <DuelModal />}
    </div>
  );
}
