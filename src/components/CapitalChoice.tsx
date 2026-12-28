import { motion } from 'framer-motion';
import { Crown, MapPin } from 'lucide-react';
import type { GameState, Lang } from '../types';
import { sfx } from '../utils/sound';
import { t } from '../utils/i18n';
import { useBack } from '../utils/native';

interface Props {
  game: GameState;
  lang: Lang;
  onAuto: () => void;
  onPick: () => void;
  onBack: () => void;
}

/** Maç başlamadan sorulan soru: başkentleri oyun mu belirlesin, oyuncu kendi mi seçsin? */
export function CapitalChoice({ game, lang, onAuto, onPick, onBack }: Props) {
  useBack(true, onBack);
  const card = 'flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left active:scale-[0.98]';
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-black/60 p-5">
      <motion.div role="dialog" aria-modal="true" aria-labelledby="capital-choice" initial={{ scale: 0.92, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
        className="parchment w-full max-w-sm space-y-2.5 rounded-2xl border-4 border-amber-900 p-4 shadow-2xl">
        <h2 id="capital-choice" className="font-display text-center text-xl font-extrabold">{t(lang, 'whoSettles')}</h2>
        <button className={`${card} bg-red-800 text-white`} onClick={() => { sfx.conquer(); onAuto(); }}>
          <Crown size={22} className="shrink-0" />
          <span><span className="block font-extrabold">{t(lang, 'settleAuto')}</span><span className="block text-xs font-semibold opacity-90">{t(lang, game.chapter ? 'settleAutoChapter' : 'settleAutoInfo')}</span></span>
        </button>
        <button className={`${card} bg-amber-500 text-black`} onClick={() => { sfx.click(); onPick(); }}>
          <MapPin size={22} className="shrink-0" />
          <span><span className="block font-extrabold">{t(lang, 'settleMine')}</span><span className="block text-xs font-semibold opacity-90">{t(lang, 'settleMineInfo')}</span></span>
        </button>
      </motion.div>
    </div>
  );
}
