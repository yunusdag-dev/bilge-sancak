import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Atom, BookOpen, Brain, Coins, Dna, Feather, FlaskConical, Globe2, Landmark, Lightbulb, Newspaper, Palette, Scale, ScrollText, Trophy, type LucideIcon } from 'lucide-react';
import { useBoard } from '../multiplayer/board';
import { getBanner } from '../data/banners';
import { SUBJECT_CATEGORY } from '../data/questions/exam';
import { expertCategory } from '../utils/engine';
import { FIELD_NAMES, t } from '../utils/i18n';
import { haptic } from '../utils/native';
import { sfx } from '../utils/sound';
import type { DuelState, Field, GameState, Lang, Subject } from '../types';
import { Countdown } from './Countdown';

const ICONS: Record<Field, LucideIcon> = {
  history: ScrollText, geography: Globe2, general: Lightbulb, science: Atom, sports: Trophy, art: Palette,
  tarih: ScrollText, cografya: Globe2, vatandaslik: Scale, guncel: Newspaper, felsefe: Brain, din: BookOpen, edebiyat: Feather, fizik: Atom, kimya: FlaskConical, biyoloji: Dna,
};
/** Önceki düğmeye iki kez dokunan, yerine gelen düğmeye farkında olmadan basmasın. */
export const TAP_GUARD_MS = 350;
/** Süre dolduğunda bağlantı kopuksa seçim gitmez; bağlantı gelene dek yeniden denenir. */
const RETRY_MS = 1500;

export const pickerName = (game: GameState, id: string, lang: Lang) => getBanner(game.players.find((p) => p.id === id)!.bannerId).name[lang];

/** Sorudan önce: alanı seçecek olan düğmeleri ve süresini görür, öteki kimin seçtiğini. */
export function FieldPick({ duel, game, myId, lang, head }: { head: ReactNode; duel: DuelState; game: GameState; myId: string; lang: Lang }) {
  const { pickField } = useBoard();
  const { by, options } = duel.pick!;
  const mine = by === myId;
  const start = useRef(performance.now());
  const [late, setLate] = useState(false);
  const { perk } = getBanner(game.players.find((p) => p.id === myId)!.bannerId);
  const expert = expertCategory(perk, game.exam);

  useEffect(() => {
    if (!late) return;
    pickField(null);
    const id = setInterval(() => pickField(null), RETRY_MS);
    return () => clearInterval(id);
  }, [late]); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (f: Field) => {
    if (!mine || performance.now() - start.current < TAP_GUARD_MS) return;
    if (pickField(f)) { sfx.click(); haptic('pick'); }
  };

  return (
    <>
      <div className="wide:min-w-0 wide:flex-1 wide:overflow-y-auto">
        {head}
        {mine && <Countdown start={start} seconds={duel.seconds} stopped={late} onTimeUp={() => setLate(true)} />}
        <div role="status" className={`mb-3 text-center ${mine ? '' : 'animate-pulse py-2'}`}>
          <p className="font-display text-lg font-extrabold leading-snug">{mine ? t(lang, 'fieldTitle') : t(lang, 'fieldRival', { a: pickerName(game, by, lang) })}</p>
          <p className="text-xs font-semibold">{t(lang, duel.contest ? 'fieldRaceInfo' : mine ? 'fieldDefendInfo' : 'fieldRivalInfo')}</p>
        </div>
      </div>
      {mine && (
        <div className="grid grid-cols-2 content-center gap-2 wide:min-w-0 wide:flex-[1.15] wide:gap-1.5 wide:overflow-y-auto wide:p-0.5">
          {options.map((f) => {
            const Icon = ICONS[f] ?? Landmark;
            return (
              <button key={f} disabled={late} onClick={() => choose(f)}
                className="flex min-h-[3.25rem] items-center gap-2 rounded-xl border-2 border-amber-900/50 bg-amber-50/70 px-2.5 py-2 text-left text-sm font-bold leading-tight active:scale-95 active:bg-amber-200 disabled:opacity-50 wide:min-h-[2.5rem] wide:py-1">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-900 text-amber-100"><Icon size={17} /></span>
                <span className="min-w-0">
                  {FIELD_NAMES[f][lang]}
                  {(SUBJECT_CATEGORY[f as Subject] ?? f) === expert && <span className="flex items-center gap-1 whitespace-nowrap text-xs font-extrabold text-emerald-800"><Coins size={12} /> {t(lang, 'fieldExpert', { n: Math.round(perk.categoryBonus * 100) })}</span>}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}
