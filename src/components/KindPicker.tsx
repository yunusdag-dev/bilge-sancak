import { useState } from 'react';
import { EXAMS } from '../data/questions/exam';
import { useGamePick } from '../store/useGame';
import type { Exam } from '../types';
import { EXAM_NAMES, t } from '../utils/i18n';
import { Seg } from './Seg';

/** Soru türü: genel (null) ya da sınav. Bot maçının ve arkadaş odasının kurulumunda ortaktır. */
export function KindPicker({ value, onChange }: { value: Exam | null; onChange: (exam: Exam | null) => void }) {
  const { lang, lastExam } = useGamePick('lang', 'lastExam');
  const [pick, setPick] = useState<Exam>(value ?? lastExam ?? 'kpss'); // Genel'e geçip dönünce sınav hatırlanır
  return (
    <>
      <Seg label={t(lang, 'questionKind')} value={value ? 'exam' : 'general'} onChange={(v) => onChange(v === 'exam' ? pick : null)}
        items={[['general', t(lang, 'kindGeneral')], ['exam', t(lang, 'kindExam')]]} />
      {value && (
        <div>
          <Seg label={t(lang, 'whichExam')} value={value} onChange={(v) => { setPick(v as Exam); onChange(v as Exam); }} items={EXAMS.map((e) => [e, EXAM_NAMES[e]])} />
          <p className="mt-1 text-xs font-semibold opacity-80">{t(lang, `exam_${value}`)}. {t(lang, 'examNote')}</p>
        </div>
      )}
    </>
  );
}
