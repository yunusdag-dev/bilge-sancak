import { useState } from 'react';
import { ArrowLeft, CircleUserRound, LogOut, X } from 'lucide-react';
import { useGame, useGamePick } from '../store/useGame';
import { PROVIDERS, signIn, signInRequired, signOut, useAuth, type Provider } from '../utils/auth';
import { useBack } from '../utils/native';
import { sfx } from '../utils/sound';
import { t } from '../utils/i18n';

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.2 5.5-4.8 7.2l7.7 6C44.400 38 47 31.800 47 24.600z" />
      <path fill="#FBBC05" d="M10.500 28.600A14.500 14.500 0 0 1 9.800 24c0-1.600.3-3.100.8-4.600l-8-6.200A24 24 0 0 0 0 24c0 3.900.9 7.500 2.600 10.800l7.900-6.200z" />
      <path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.700-6c-2.200 1.500-4.900 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-8 6.200C6.500 42.600 14.600 48 24 48z" />
    </svg>
  );
}
function AppleMark() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
      <path d="M17.050 12.540c-.03-2.850 2.330-4.220 2.440-4.290-1.330-1.940-3.400-2.210-4.130-2.240-1.760-.18-3.440 1.040-4.330 1.040-.89 0-2.270-1.010-3.730-.98-1.920.03-3.690 1.120-4.680 2.830-2 3.460-.51 8.590 1.430 11.400.95 1.380 2.090 2.920 3.570 2.870 1.430-.06 1.970-.93 3.710-.93 1.730 0 2.220.93 3.740.9 1.540-.03 2.520-1.400 3.460-2.790 1.090-1.600 1.540-3.150 1.570-3.230-.03-.02-3.010-1.160-3.050-4.580zM14.200 4.170c.79-.96 1.320-2.290 1.180-3.610-1.140.05-2.510.76-3.330 1.710-.73.85-1.370 2.200-1.200 3.500 1.270.1 2.560-.64 3.350-1.600z" />
    </svg>
  );
}

const STYLE: Record<Provider, string> = {
  google: 'border border-stone-400 bg-white text-stone-800',
  apple: 'border border-black bg-black text-white',
};

function SignInButtons() {
  const lang = useGame((s) => s.lang);
  const { status, error } = useAuth();
  return (
    <>
      {PROVIDERS.map((p) => (
        <button key={p} disabled={status === 'busy'} onClick={() => { sfx.click(); void signIn(p); }}
          className={`flex w-full items-center justify-center gap-2.5 rounded-xl py-3 text-sm font-bold active:scale-95 disabled:opacity-50 ${STYLE[p]}`}>
          {p === 'google' ? <GoogleMark /> : <AppleMark />} {t(lang, p === 'google' ? 'withGoogle' : 'withApple')}
        </button>
      ))}
      {error && <p role="alert" className="text-sm font-bold text-red-800">{t(lang, error === 'cancelled' ? 'signInCancelled' : 'signInFailed')}</p>}
      <p className="text-xs opacity-80">{t(lang, 'signInData')}</p>
    </>
  );
}

/** Çevrimiçi ekranların girişteki kapısı: arkadaş maçı, arkadaşlar ve sıralama üyelik ister. */
export function SignInScreen({ title }: { title: string }) {
  const { lang, goMenu } = useGamePick('lang', 'goMenu');
  const back = () => { sfx.click(); goMenu(); };
  useBack(true, back);
  return (
    <div className="sea flex h-full flex-col items-center justify-center-safe overflow-y-auto wide-safe px-5 py-10 wide:py-3">
      <div className="parchment w-full max-w-sm space-y-3 rounded-2xl border-4 border-amber-900 p-4 shadow-2xl">
        <div className="flex items-center gap-2">
          <button onClick={back} aria-label={t(lang, 'back')} className="rounded-full bg-amber-900/15 p-2.5 active:scale-90"><ArrowLeft size={16} /></button>
          <h2 className="font-display min-w-0 flex-1 text-xl font-extrabold">{title}</h2>
        </div>
        <p className="text-sm font-semibold">{t(lang, 'signInWhy')}</p>
        <SignInButtons />
        <p className="rounded-lg bg-black/8 px-3 py-2 text-xs font-semibold">{t(lang, 'signInNotNeeded')}</p>
      </div>
    </div>
  );
}

/** Ana menüdeki hesap düğmesi ve giriş penceresi. */
export function AccountButton() {
  const lang = useGame((s) => s.lang);
  const { status, name } = useAuth();
  const [open, setOpen] = useState(false);
  const close = () => { sfx.click(); setOpen(false); };
  useBack(open, close);
  if (!signInRequired) return null;

  return (
    <>
      <button onClick={() => { sfx.click(); setOpen(true); }} aria-label={t(lang, 'account')}
        className="flex max-w-40 items-center gap-1.5 rounded-full bg-black/50 px-3 py-2 text-xs font-bold text-amber-100 active:scale-90">
        <CircleUserRound size={16} className="shrink-0" /> <span className="truncate">{status === 'member' ? name : t(lang, 'signIn')}</span>
      </button>
      {open && (
        <div onClick={close} className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4">
          <div role="dialog" aria-label={t(lang, 'account')} onClick={(e) => e.stopPropagation()}
            className="parchment max-h-[96dvh] w-full max-w-sm space-y-3 overflow-y-auto rounded-2xl border-4 border-amber-900 p-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-amber-900/25 pb-2">
              <h2 className="font-display text-lg font-extrabold">{t(lang, 'account')}</h2>
              <button onClick={close} aria-label={t(lang, 'close')} className="rounded-full bg-amber-900/15 p-2 active:scale-90"><X size={16} /></button>
            </div>
            {status === 'member' ? (
              <>
                <p className="text-sm font-semibold">{t(lang, 'signedInAs', { a: name ?? '' })}</p>
                <button onClick={() => { sfx.click(); void signOut(); }} className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-900 py-3 font-bold text-amber-50 active:scale-95">
                  <LogOut size={18} /> {t(lang, 'signOut')}
                </button>
              </>
            ) : (
              <>
                <p className="text-sm">{t(lang, 'signInWhy')}</p>
                <SignInButtons />
                <button onClick={close} className="w-full rounded-xl bg-amber-900/15 py-3 text-sm font-bold active:scale-95">{t(lang, 'signInLater')}</button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
