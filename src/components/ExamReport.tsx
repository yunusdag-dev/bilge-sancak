import { motion } from 'framer-motion';
import { GraduationCap } from 'lucide-react';
import { useBoard } from '../multiplayer/board';
import type { Exam, GameState, Subject } from '../types';
import { EXAM_NAMES, SUBJECT_NAMES, t } from '../utils/i18n';

/** Maç sonu ders karnesi: hangi derste kaç soruda kaç doğru. Eksik dersi görmek kolay olsun diye en zayıf ders üsttedir. */
export function ExamReport({ exam, report }: { exam: Exam; report: NonNullable<GameState['report']> }) {
  const lang = useBoard().lang;
  const rows = (Object.entries(report) as [Subject, [number, number]][]).sort(([, a], [, b]) => a[1] / a[0] - b[1] / b[0] || b[0] - a[0]);
  const asked = rows.reduce((n, [, r]) => n + r[0], 0);
  const right = rows.reduce((n, [, r]) => n + r[1], 0);
  return (
    <section className="parchment w-full max-w-sm rounded-xl border-2 border-amber-900 p-3 text-left">
      <h2 className="flex items-center gap-2 font-extrabold"><GraduationCap size={18} /> {t(lang, 'report', { e: EXAM_NAMES[exam] })}</h2>
      <p className="text-xs font-semibold">{asked ? t(lang, 'reportSum', { n: asked, d: right }) : t(lang, 'reportNone')}</p>
      <ul className="mt-2 space-y-1.5">
        {rows.map(([s, [n, d]]) => (
          <li key={s} className="flex items-center gap-2 text-sm font-bold">
            <span className="w-32 shrink-0">{SUBJECT_NAMES[s][lang]}</span>
            <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-black/20" aria-hidden>
              <motion.span className="block h-full origin-left rounded-full bg-emerald-700" initial={{ scaleX: 0 }} animate={{ scaleX: d / n }} transition={{ delay: 0.5 }} />
            </span>
            <span className="w-10 text-right tabular-nums">{d}/{n}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
