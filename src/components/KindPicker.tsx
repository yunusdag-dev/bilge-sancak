import { useState } from 'react';
import { GraduationCap, Landmark, Rocket, type LucideIcon } from 'lucide-react';
import { EXAMS, examOf } from '../data/questions/exam';
import { useGamePick } from '../store/useGame';
import type { Exam, Kind } from '../types';
import { KIND_NAMES, t } from '../utils/i18n';
import { sfx } from '../utils/sound';
import { Seg } from './Seg';

type Mode = 'general' | 'exam' | 'young';
const MODES: [Mode, LucideIcon][] = [['general', Landmark], ['exam', GraduationCap], ['young', Rocket]];
const NAMES = { general: 'modeGeneral', exam: 'modeExam', young: 'modeYoung' } as const;

/**
 * Soru türü: Genel Mod (null), Sınav Modu (KPSS, TYT, AYT açılır) ya da Genç Bilge. Bot maçında, yolculukta ve arkadaş odasında aynıdır.
 * general: Genel Mod seçiliyken altta görünecek açıklama.
 */
export function KindPicker({ value, onChange, general }: { value: Kind | null; onChange: (kind: Kind | null) => void; general?: string }) {
  const { lang, lastExam } = useGamePick('lang', 'lastExam');
  const exam = examOf(value);
  const [pick, setPick] = useState<Exam>(exam ?? examOf(lastExam) ?? 'kpss'); // başka türe geçip dönünce sınav hatırlanır
  const mode: Mode = exam ? 'exam' : value ? 'young' : 'general';
  const subs: Record<Mode, string> = { general: t(lang, 'modeGeneralSub'), exam: EXAMS.map((e) => KIND_NAMES[e][lang]).join(' · '), young: t(lang, 'modeYoungSub') };
  const about = exam ? `${t(lang, `exam_${exam}`)}. ${t(lang, 'examNote')}` : value ? t(lang, 'kind_genc') : general;
  return (
    <div>
      <div className="mb-1 text-xs font-bold opacity-70">{t(lang, 'questionKind')}</div>
      <div className="grid grid-cols-3 gap-1.5">
        {MODES.map(([m, Icon]) => (
          <button key={m} aria-pressed={mode === m} onClick={() => { sfx.click(); onChange(m === 'general' ? null : m === 'exam' ? pick : 'genc'); }}
            className={`flex min-h-[5.25rem] flex-col items-center gap-0.5 rounded-xl border-2 px-1 py-1.5 text-center leading-tight transition active:scale-95 wide:min-h-0 ${mode === m ? 'chosen' : 'border-[#8a5c22]/40 bg-[#fff3d4]/40'}`}>
            <span className="medal flex h-9 w-9 shrink-0 items-center justify-center wide:hidden"><Icon size={17} /></span>
            <span className="text-[13px] font-extrabold">{t(lang, NAMES[m])}</span>
            <span className="text-[10.5px] font-semibold opacity-75">{subs[m]}</span>
          </button>
        ))}
      </div>
      {exam && (
        <div className="mt-2">
          <Seg label={t(lang, 'whichExam')} value={exam} onChange={(v) => { setPick(v as Exam); onChange(v as Exam); }} items={EXAMS.map((e) => [e, KIND_NAMES[e][lang]])} />
        </div>
      )}
      {about && <p role="status" className="mt-1.5 text-xs font-semibold opacity-80">{about}</p>}
    </div>
  );
}
