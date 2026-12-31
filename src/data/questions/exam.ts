/**
 * Sınav modunun soruları: kendi paketi (sinav.json) ve ana paketten sınava uyan sorular (sinav-etiket.json).
 * Ana pakete katılmaz: genel mod değişmesin. Arkadaş maçında iki telefonun listesi birebir aynı olmalı: soru veya
 * etiket değişince multiplayer/match.ts içindeki PROTO artırılır (match.test.ts parmak iziyle denetler).
 * Yeni soru eklemek için: node scripts/import-exam.mjs parti.txt --yaz
 */
import type { Category, Difficulty, Exam, Kind, Question, Subject } from '../../types';
import { EXAM_WEIGHTS } from '../../config/gameBalance';
import { bankEdition, bankVersion, isValid, pickFrom, questionsAt, type Picked } from './index';
import own from './sinav.json';
import tags from './sinav-etiket.json';

export const EXAMS: Exam[] = ['kpss', 'tyt', 'ayt'];
/** Genel dışında seçilebilen soru türleri. */
export const KINDS: Kind[] = [...EXAMS, 'genc'];
/** Dersleri ve karnesi olan tür mü? Genç Bilge genel mod gibi kategorilerle oynanır. */
export const examOf = (kind?: Kind | null): Exam | undefined => (kind && kind !== 'genc' ? kind : undefined);
/** Dersin oyundaki kategorisi: devlet uzmanlıkları sınav modunda da işlesin. */
export const SUBJECT_CATEGORY: Record<Subject, Category> = {
  tarih: 'history', cografya: 'geography', vatandaslik: 'general', guncel: 'general', felsefe: 'general', din: 'general',
  edebiyat: 'art', turkce: 'art', matematik: 'science', fizik: 'science', kimya: 'science', biyoloji: 'science',
};

export type ExamQuestion = Question & { subject: Subject; exams: Exam[] };

const OWN = (own as unknown as ExamQuestion[]).filter((q) => isValid(q) && q.subject in SUBJECT_CATEGORY && q.exams.every((e) => EXAMS.includes(e)));

/** Etiket anahtarı "ders:sınav,sınav", değeri ana paketteki soru kimlikleri. */
const BORROWED = new Map(Object.entries(tags as Record<string, string[]>).flatMap(([key, ids]) => {
  const [subject, exams] = key.split(':');
  return ids.map((id) => [id, { subject: subject as Subject, exams: exams.split(',') as Exam[] }] as const);
}));

let cache = { edition: -1, lists: new Map<string, ExamQuestion[]>() };
/** qv: arkadaş maçında iki telefonun ortak ana paket sürümü. */
export function examQuestions(exam: Exam, qv = bankVersion()): ExamQuestion[] {
  if (cache.edition !== bankEdition()) cache = { edition: bankEdition(), lists: new Map() };
  const key = `${exam}${qv}`;
  let list = cache.lists.get(key);
  if (!list) {
    const borrowed = questionsAt(qv).filter((q) => BORROWED.has(q.id)).map((q) => ({ ...q, ...BORROWED.get(q.id)! }));
    list = [...OWN, ...borrowed].filter((q) => q.exams.includes(exam)).sort((a, b) => (a.id < b.id ? -1 : 1));
    cache.lists.set(key, list);
  }
  return list;
}

/** Sınavın sorusu: dersler sınavdaki ağırlığına göre gelir. */
export const pickExamQuestion = (exam: Exam, difficulty: Difficulty, used: string[], qv?: number, only?: Subject): Picked<ExamQuestion> =>
  pickFrom(examQuestions(exam, qv), difficulty, used, { topicOf: (q) => q.subject, weightOf: (s) => EXAM_WEIGHTS[exam][s as Subject] ?? 1, only });
