/**
 * Sınav modunun soruları: kendi paketi (sinav.json) ve ana paketten sınava uyan sorular (sinav-etiket.json).
 * Ana pakete katılmaz: genel mod değişmesin. Arkadaş maçında iki telefonun listesi birebir aynı olmalı: soru veya
 * etiket değişince multiplayer/match.ts içindeki PROTO artırılır (match.test.ts parmak iziyle denetler).
 * Yeni soru eklemek için: node scripts/import-exam.mjs parti.txt --yaz
 */
import type { Category, Difficulty, Exam, Question, Subject } from '../../types';
import { EXAM_WEIGHTS } from '../../config/gameBalance';
import { random } from '../../utils/rng';
import { isValid, oldest, questionsAt } from './index';
import own from './sinav.json';
import tags from './sinav-etiket.json';

export const EXAMS: Exam[] = ['kpss', 'tyt', 'ayt'];
/** Dersin oyundaki kategorisi: devlet uzmanlıkları sınav modunda da işlesin. */
export const SUBJECT_CATEGORY: Record<Subject, Category> = {
  tarih: 'history', cografya: 'geography', vatandaslik: 'general', guncel: 'general', felsefe: 'general', din: 'general',
  edebiyat: 'art', fizik: 'science', kimya: 'science', biyoloji: 'science',
};

export type ExamQuestion = Question & { subject: Subject; exams: Exam[] };

const OWN = (own as unknown as ExamQuestion[]).filter((q) => isValid(q) && q.subject in SUBJECT_CATEGORY && q.exams.every((e) => EXAMS.includes(e)));

/** Etiket anahtarı "ders:sınav,sınav", değeri ana paketteki soru kimlikleri. */
const BORROWED = new Map(Object.entries(tags as Record<string, string[]>).flatMap(([key, ids]) => {
  const [subject, exams] = key.split(':');
  return ids.map((id) => [id, { subject: subject as Subject, exams: exams.split(',') as Exam[] }] as const);
}));

/** qv: arkadaş maçında iki telefonun ortak ana paket sürümü. */
export function examQuestions(exam: Exam, qv?: number): ExamQuestion[] {
  const borrowed = questionsAt(qv).filter((q) => BORROWED.has(q.id)).map((q) => ({ ...q, ...BORROWED.get(q.id)! }));
  return [...OWN, ...borrowed].filter((q) => q.exams.includes(exam)).sort((a, b) => (a.id < b.id ? -1 : 1));
}

/**
 * Sınavın sorusu: istenen zorlukta sorulmamışlardan, ders ağırlığına göre. Aynı ders art arda gelmez.
 * O zorluk biterse en eskiden sorulmuş yarısı yeniden karışıma girer; `back` listeden düşecek kimliklerdir.
 */
export function pickExamQuestion(exam: Exam, difficulty: Difficulty, used: string[], qv?: number, only?: Subject): { question: ExamQuestion; back: Set<string> | null } {
  const bank = examQuestions(exam, qv).filter((q) => !only || q.subject === only);
  const byId = new Map(bank.map((q) => [q.id, q]));
  const level = bank.filter((q) => q.difficulty === difficulty);
  const seen = new Set(used);
  let pool = level.filter((q) => !seen.has(q.id));
  let back: Set<string> | null = null;
  if (!pool.length) {
    back = oldest(used, difficulty, (id) => byId.get(id)?.difficulty);
    pool = level.filter((q) => back!.has(q.id));
  }
  const last = byId.get(used[used.length - 1])?.subject;
  const other = pool.filter((q) => q.subject !== last);
  if (other.length) pool = other;

  const weight = EXAM_WEIGHTS[exam];
  const subjects = [...new Set(pool.map((q) => q.subject))];
  let roll = random() * subjects.reduce((sum, s) => sum + (weight[s] ?? 1), 0);
  const subject = subjects.find((s) => (roll -= weight[s] ?? 1) < 0) ?? subjects[subjects.length - 1];
  const picks = pool.filter((q) => q.subject === subject);
  return { question: picks[Math.floor(random() * picks.length)], back };
}
