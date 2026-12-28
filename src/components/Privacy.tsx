import { useState } from 'react';
import { ShieldCheck, Trash2, X } from 'lucide-react';
import { useGame } from '../store/useGame';
import { showPrivacyOptions, useAds } from '../ads';
import { acknowledge, CONTROLLER, needsAdChoice, informed, setAdConsent, usePrivacy } from '../legal/privacy';
import { adConsentText, notice, NOTICE_DATE } from '../legal/texts';
import { eraseEverything } from '../legal/erase';
import { useBack } from '../utils/native';
import { sfx } from '../utils/sound';
import { t } from '../utils/i18n';

const card = 'parchment flex max-h-full w-full max-w-sm flex-col gap-3 rounded-2xl border-4 border-amber-900 p-4 shadow-2xl wide:max-w-2xl wide:gap-2 wide:overflow-y-auto wide:p-3';
const plain = 'w-full rounded-xl border-2 border-amber-900 bg-amber-50/70 py-3 text-sm font-bold active:scale-95';

function NoticeText() {
  const lang = useGame((s) => s.lang);
  return (
    <div tabIndex={0} className="min-h-0 flex-1 wide:min-h-28 select-text space-y-3 overflow-y-auto rounded-lg bg-amber-50/60 p-3 text-[13px] leading-snug">
      {notice(lang, CONTROLLER).map((s) => (
        <section key={s.h}>
          <h3 className="font-extrabold">{s.h}</h3>
          {s.p.map((p) => <p key={p} className="mt-1">{p}</p>)}
        </section>
      ))}
      <p className="opacity-70">{NOTICE_DATE}</p>
    </div>
  );
}

/** İlk açılış: önce aydınlatma, sonra (18+ ise) ayrı ekranda reklam rızası. Bitince null. */
export function PrivacyGate() {
  const lang = useGame((s) => s.lang);
  const setLang = useGame((s) => s.setLang);
  const p = usePrivacy();
  const [adult, setAdult] = useState<boolean | null>(null);

  return (
    <div className="sea flex h-full items-center justify-center wide-safe px-4 py-[max(env(safe-area-inset-top),1.5rem)] wide:py-2">
      {!informed(p) ? (
        <div className={card}>
          <div className="flex items-center justify-between gap-2">
            <h1 className="font-display text-lg font-extrabold">{t(lang, 'pvTitle')}</h1>
            <button onClick={() => setLang(lang === 'tr' ? 'en' : 'tr')} aria-label={t(lang, 'language')} className="rounded-full bg-amber-900/15 px-3 py-2 text-xs font-bold">{lang.toUpperCase()}</button>
          </div>
          <NoticeText />
          <fieldset>
            <legend className="mb-1 text-sm font-bold">{t(lang, 'pvAge')}</legend>
            <div className="grid grid-cols-2 gap-2">
              {[false, true].map((v) => (
                <button key={String(v)} aria-pressed={adult === v} onClick={() => { sfx.click(); setAdult(v); }}
                  className={`rounded-xl border-2 py-2.5 text-sm font-bold active:scale-95 ${adult === v ? 'border-amber-900 bg-amber-900 text-amber-50' : 'border-amber-900/40 bg-amber-50/70'}`}>
                  {t(lang, v ? 'pvAdult' : 'pvMinor')}
                </button>
              ))}
            </div>
          </fieldset>
          <button disabled={adult === null} onClick={() => { sfx.click(); acknowledge(adult!); }}
            className="w-full rounded-xl bg-red-800 py-3 font-extrabold text-white active:scale-95 disabled:opacity-40">{t(lang, 'pvRead')}</button>
        </div>
      ) : needsAdChoice(p) && (
        <div className={card}>
          <h1 className="font-display text-lg font-extrabold">{t(lang, 'pvAdsTitle')}</h1>
          <p className="text-sm">{t(lang, 'pvAdsIntro')}</p>
          <p className="select-text rounded-lg bg-amber-50/60 p-3 text-sm">{adConsentText[lang]}</p>
          {/* İki seçenek aynı ağırlıkta: rıza özgür iradeyle verilmeli */}
          <button className={plain} onClick={() => { sfx.click(); setAdConsent(true); }}>{t(lang, 'pvAllow')}</button>
          <button className={plain} onClick={() => { sfx.click(); setAdConsent(false); }}>{t(lang, 'pvDeny')}</button>
        </div>
      )}
    </div>
  );
}

/** Ana menüdeki Gizlilik düğmesi: metin, reklam tercihi ve veri silme. */
export function PrivacyButton() {
  const lang = useGame((s) => s.lang);
  const p = usePrivacy();
  const ump = useAds((s) => s.privacy);
  const [view, setView] = useState<null | 'home' | 'text' | 'erase'>(null);
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');
  const back = () => { if (state === 'busy') return; sfx.click(); setState('idle'); setView(view === 'home' ? null : 'home'); };
  useBack(!!view, back);

  const erase = async () => {
    setState('busy');
    try { await eraseEverything(); } catch { setState('failed'); }
  };

  return (
    <>
      <button onClick={() => { sfx.click(); setView('home'); }} className="flex items-center gap-1.5 rounded-full bg-black/50 px-3 py-2 text-xs font-bold text-amber-100 active:scale-90">
        <ShieldCheck size={16} /> {t(lang, 'pvMenu')}
      </button>
      {view && (
        <div className="fixed inset-0 z-50 flex items-center justify-center wide-safe bg-black/70 px-4 py-6 wide:py-2">
          <div role="dialog" aria-label={t(lang, 'pvMenu')} className={card}>
            <div className="flex items-center justify-between border-b border-amber-900/25 pb-2">
              <h2 className="font-display text-lg font-extrabold">{t(lang, view === 'text' ? 'pvTitle' : view === 'erase' ? 'pvErase' : 'pvMenu')}</h2>
              <button onClick={back} aria-label={t(lang, 'close')} className="rounded-full bg-amber-900/15 p-2 active:scale-90"><X size={16} /></button>
            </div>
            {view === 'text' && <NoticeText />}
            {view === 'home' && (
              <>
                <button className={plain} onClick={() => { sfx.click(); setView('text'); }}>{t(lang, 'pvTitle')}</button>
                {p.adult ? (
                  <div className="space-y-2 rounded-lg bg-amber-900/10 p-3">
                    <p className="text-sm font-bold">{t(lang, 'pvAdsTitle')}</p>
                    <p className="text-xs">{adConsentText[lang]}</p>
                    <div className="grid grid-cols-2 gap-2">
                      {[true, false].map((v) => (
                        <button key={String(v)} aria-pressed={p.ads === v} onClick={() => { sfx.click(); setAdConsent(v); }}
                          className={`rounded-xl border-2 px-1 py-2 text-xs font-bold active:scale-95 ${p.ads === v ? 'border-amber-900 bg-amber-900 text-amber-50' : 'border-amber-900/40'}`}>
                          {t(lang, v ? 'pvAllow' : 'pvDeny')}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : <p className="rounded-lg bg-amber-900/10 p-3 text-sm">{t(lang, 'pvMinorAds')}</p>}
                {ump && <button className={plain} onClick={() => { sfx.click(); void showPrivacyOptions(); }}>{t(lang, 'adPrivacy')}</button>}
                <button onClick={() => { sfx.click(); setView('erase'); }} className="flex w-full items-center justify-center gap-2 rounded-xl py-2 text-sm font-bold text-red-800 active:scale-95">
                  <Trash2 size={16} /> {t(lang, 'pvErase')}
                </button>
              </>
            )}
            {view === 'erase' && (
              <>
                <p className="text-sm">{t(lang, 'pvEraseWarn')}</p>
                {state === 'failed' && <p role="alert" className="text-sm font-bold text-red-800">{t(lang, 'pvEraseFailed')}</p>}
                <button disabled={state === 'busy'} onClick={() => void erase()} className="w-full rounded-xl bg-red-800 py-3 font-extrabold text-white active:scale-95 disabled:opacity-50">
                  {t(lang, state === 'busy' ? 'pvErasing' : 'pvEraseYes')}
                </button>
                <button disabled={state === 'busy'} className={plain} onClick={back}>{t(lang, 'back')}</button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
