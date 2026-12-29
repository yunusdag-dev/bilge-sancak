import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Footprints, Map as MapIcon, Music, Settings, Volume2, VolumeX, X, Swords, Shield, CheckCircle2, XCircle, Vibrate } from 'lucide-react';
import { useGamePick } from '../store/useGame';
import { TRACKS } from '../utils/music';
import { BANNERS } from '../data/banners';
import { BannerBadge } from './Banner';
import { sfx } from '../utils/sound';
import { setMapSettings, useMapSettings } from '../map3d/settings';
import { MAP_THEMES, mapTheme, THEME_IDS } from '../themes/mapThemes';
import { canVibrate, setHaptics, useBack, useHaptics } from '../utils/native';
import { canTurn, setDirection, useDirection, type Direction } from '../utils/direction';
import { Seg } from './Seg';
import { t } from '../utils/i18n';

/** Üst çubuk ve ana menüde kullanılan Ayarlar (harita teması, performans, müzik, ses) butonu + açılır modalı. */
export function AudioSettingsButton() {
  const [open, setOpen] = useState(false);
  useBack(open, () => setOpen(false));
  const {
    lang,
    soundOn,
    sfxVolume,
    musicOn,
    musicVolume,
    musicTrack,
    toggleSound,
    setSfxVolume,
    toggleMusic,
    setMusicVolume,
    setMusicTrack,
    activeTheme: savedTheme,
    setActiveTheme,
  } = useGamePick('lang', 'soundOn', 'sfxVolume', 'musicOn', 'musicVolume', 'musicTrack', 'toggleSound', 'setSfxVolume', 'toggleMusic', 'setMusicVolume', 'setMusicTrack', 'activeTheme', 'setActiveTheme');

  const view = useMapSettings();
  const buzz = useHaptics((h) => h.on);
  const { direction } = useDirection();
  const activeTheme = mapTheme(savedTheme).id;
  const anyOn = soundOn || musicOn;

  return (
    <>
      <button
        onClick={() => {
          sfx.click();
          setOpen(true);
        }}
        aria-label={t(lang, 'audioSettings')}
        className="flex items-center gap-1 rounded-full bg-black/50 p-2 text-amber-100 active:scale-90"
      >
        {anyOn ? <Settings size={16} /> : <VolumeX size={16} className="text-red-300" />}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center wide-safe bg-black/75 px-4"
          >
            <motion.div
              initial={{ scale: 0.9, y: 20, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.9, y: 20, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="parchment max-h-[92dvh] w-full max-w-sm space-y-3 overflow-y-auto rounded-2xl border-4 border-amber-900 p-4 shadow-2xl wide:grid wide:max-w-3xl wide:grid-cols-2 wide:items-start wide:gap-3 wide:space-y-0 wide:p-3"
            >
              <div className="flex items-center justify-between border-b border-amber-900/25 pb-2 wide:col-span-2">
                <h3 className="font-display text-lg font-extrabold">{t(lang, 'audioSettings')}</h3>
                <button
                  onClick={() => { sfx.click(); setOpen(false); }}
                  aria-label={t(lang, 'close')}
                  className="rounded-full bg-amber-900/15 p-1.5 active:scale-90"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Harita görünümü */}
              <div className="space-y-2 rounded-xl border border-amber-900/25 bg-amber-50/50 p-3 wide:row-span-2">
                {canTurn && (
                  <div className="border-b border-amber-900/25 pb-2.5">
                    <Seg label={t(lang, 'direction')} value={direction} onChange={(v) => setDirection(v as Direction)}
                      items={(['portrait', 'landscape', 'auto'] as const).map((d) => [d, t(lang, `dir_${d}`)])} />
                    <p className="mt-1 text-[11px] opacity-80">{t(lang, `dirInfo_${direction}`)}</p>
                  </div>
                )}
                {([['mapView', view.mode !== 'off', () => setMapSettings({ mode: view.mode === 'off' ? 'new' : 'off' })],
                  ['perfMode', view.perf, () => setMapSettings({ perf: !view.perf })]] as const).map(([key, on, flip]) => (
                  <div key={key} className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-sm font-bold"><MapIcon size={16} className="text-amber-900" /> {t(lang, key)}</span>
                    <button onClick={() => { sfx.click(); flip(); }} aria-pressed={on} aria-label={t(lang, key)}
                      className={`rounded-full px-3 py-1 text-xs font-extrabold transition active:scale-95 ${on ? 'bg-emerald-700 text-white' : 'bg-stone-500 text-stone-100'}`}>
                      {on ? t(lang, 'on') : t(lang, 'off')}
                    </button>
                  </div>
                ))}
                <p className="text-[11px] opacity-80">{t(lang, 'perfInfo')}</p>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-sm font-bold"><Footprints size={16} className="shrink-0 text-amber-900" /> {t(lang, 'followRivals')}</span>
                  <button onClick={() => { sfx.click(); setMapSettings({ follow: !view.follow }); }} aria-pressed={view.follow} aria-label={t(lang, 'followRivals')}
                    className={`shrink-0 rounded-full px-3 py-1 text-xs font-extrabold transition active:scale-95 ${view.follow ? 'bg-emerald-700 text-white' : 'bg-stone-500 text-stone-100'}`}>
                    {view.follow ? t(lang, 'on') : t(lang, 'off')}
                  </button>
                </div>
                {view.mode !== 'off' && (
                  <div className="pt-1" role="radiogroup" aria-label={t(lang, 'mapTheme')}>
                    <div className="mb-1 text-[11px] font-bold uppercase opacity-70">{t(lang, 'mapTheme')}</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {THEME_IDS.map((id) => {
                        const { name, info, swatch, paper } = MAP_THEMES[id];
                        const on = activeTheme === id;
                        return (
                          <button key={id} role="radio" aria-checked={on} aria-label={`${name[lang]}: ${info[lang]}`}
                            onClick={() => { sfx.click(); setActiveTheme(id); }}
                            className={`overflow-hidden rounded-lg border-2 text-center transition active:scale-95 ${on ? 'border-amber-900 bg-amber-900 text-amber-50 shadow' : 'border-amber-900/25 bg-amber-900/10'}`}>
                            <svg viewBox="0 0 60 34" className="block w-full" aria-hidden="true">
                              {paper ? (
                                <>
                                  <rect width="60" height="34" fill="#2c1a10" />
                                  <path d="M4 5 L15 3.5 L27 5 L41 3.6 L56 5 L55 13 L56.5 21 L55 30 L42 31 L29 29.8 L17 31 L4.5 30 L5.4 20 L4 12 Z" fill={swatch[1]} />
                                  <path d="M8 9 Q17 7 23 11 T35 10 Q39 15 33 18 T19 21 Q9 19 8 9 Z M40 20 Q47 17 52 22 T44 28 Q38 26 40 20 Z" fill={swatch[0]} stroke="#3a2212" strokeWidth="0.9" />
                                  <path d="M24 24 v-9 h7 l-1.8 2 1.8 2 h-6" fill="#a81c2b" stroke="#3a2414" strokeWidth="0.9" />
                                  <circle cx="48" cy="9.5" r="6.5" fill={swatch[2]} opacity="0.4" />
                                  <path d="M46.6 11 h2.8 v5 h-2.8 Z" fill="#f3e4bd" /><path d="M48 6 q2 3 0 4.6 q-2 -1.6 0 -4.6" fill="#ff9d2e" />
                                </>
                              ) : (
                                <>
                                  <rect width="60" height="34" fill={swatch[0]} />
                                  <path d="M-2 25 L12 15 L23 19 L34 10 L47 14 L62 6 L62 36 L-2 36 Z" fill="#0005" transform="translate(0 2.5)" />
                                  <path d="M-2 25 L12 15 L23 19 L34 10 L47 14 L62 6 L62 36 L-2 36 Z" fill={swatch[1]} />
                                  <circle cx="13" cy="8" r="3.6" fill={swatch[2]} />
                                  <path d="M35 24 v-13 h8 l-2 2.5 2 2.5 h-7" fill="#a81c2b" stroke="#3a2414" strokeWidth="1" />
                                </>
                              )}
                            </svg>
                            <span className="block px-0.5 py-1 text-[11px] font-bold leading-tight">{name[lang]}</span>
                          </button>
                        );
                      })}
                    </div>
                    <p className="mt-1 text-[11px] opacity-80">{MAP_THEMES[activeTheme].info[lang]}</p>
                  </div>
                )}
              </div>

              {/* Orta Çağ Müziği */}
              <div className="space-y-2 rounded-xl border border-amber-900/25 bg-amber-50/50 p-3">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-sm font-bold">
                    <Music size={16} className="text-amber-900" /> {t(lang, 'musicLabel')}
                  </span>
                  <button
                    onClick={() => { sfx.click(); toggleMusic(); }} aria-pressed={musicOn} aria-label={t(lang, 'musicLabel')}
                    className={`rounded-full px-3 py-1 text-xs font-extrabold transition active:scale-95 ${musicOn ? 'bg-emerald-700 text-white' : 'bg-stone-500 text-stone-100'}`}
                  >
                    {musicOn ? t(lang, 'on') : t(lang, 'off')}
                  </button>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(musicVolume * 100)}
                  onChange={(e) => setMusicVolume(Number(e.target.value) / 100)}
                  className="h-2 w-full accent-amber-900"
                />
                {/* Melodi seçimi */}
                <div className="pt-1">
                  <div className="mb-1 text-[11px] font-bold uppercase opacity-70">{t(lang, 'trackLabel')}</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {TRACKS.map((tr) => (
                      <button
                        key={tr.id}
                        onClick={() => { sfx.click(); setMusicTrack(tr.id); }}
                        className={`flex items-center gap-1.5 rounded-lg px-2 py-2 text-left text-xs font-bold transition active:scale-95 ${musicTrack === tr.id ? 'bg-amber-900 text-amber-50 shadow' : 'bg-amber-900/15'}`}
                      >
                        <BannerBadge bannerId={BANNERS.find((b) => b.track === tr.id)!.id} size={20} /> {tr.name[lang]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Savaş & Efekt Sesleri, titreşim */}
              <div className="space-y-2 rounded-xl border border-amber-900/25 bg-amber-50/50 p-3">
                {canVibrate && (
                  <div className="flex items-center justify-between border-b border-amber-900/25 pb-2.5">
                    <span className="flex items-center gap-2 text-sm font-bold"><Vibrate size={16} className="text-amber-900" /> {t(lang, 'haptics')}</span>
                    <button onClick={() => { sfx.click(); setHaptics(!buzz); }} aria-pressed={buzz} aria-label={t(lang, 'haptics')}
                      className={`rounded-full px-3 py-1 text-xs font-extrabold transition active:scale-95 ${buzz ? 'bg-emerald-700 text-white' : 'bg-stone-500 text-stone-100'}`}>
                      {buzz ? t(lang, 'on') : t(lang, 'off')}
                    </button>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-sm font-bold">
                    <Volume2 size={16} className="text-amber-900" /> {t(lang, 'sfxLabel')}
                  </span>
                  <button
                    onClick={() => { toggleSound(); }} aria-pressed={soundOn} aria-label={t(lang, 'sfxLabel')}
                    className={`rounded-full px-3 py-1 text-xs font-extrabold transition active:scale-95 ${soundOn ? 'bg-emerald-700 text-white' : 'bg-stone-500 text-stone-100'}`}
                  >
                    {soundOn ? t(lang, 'on') : t(lang, 'off')}
                  </button>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(sfxVolume * 100)}
                  onChange={(e) => setSfxVolume(Number(e.target.value) / 100)}
                  className="h-2 w-full accent-amber-900"
                />
                {/* Efekt önizleme butonları */}
                <div className="pt-1">
                  <div className="mb-1 text-[11px] font-bold uppercase opacity-70">{t(lang, 'testSfx')}</div>
                  <div className="grid grid-cols-2 gap-1.5 text-xs font-bold">
                    <button onClick={() => sfx.attackCharge()} className="flex items-center justify-center gap-1 rounded-lg bg-red-800/90 py-1.5 text-white active:scale-95">
                      <Swords size={13} /> {t(lang, 'testAttack')}
                    </button>
                    <button onClick={() => sfx.defendBrace()} className="flex items-center justify-center gap-1 rounded-lg bg-sky-900/90 py-1.5 text-white active:scale-95">
                      <Shield size={13} /> {t(lang, 'testDefend')}
                    </button>
                    <button onClick={() => sfx.correct()} className="flex items-center justify-center gap-1 rounded-lg bg-emerald-700/90 py-1.5 text-white active:scale-95">
                      <CheckCircle2 size={13} /> {t(lang, 'testCorrect')}
                    </button>
                    <button onClick={() => sfx.wrong()} className="flex items-center justify-center gap-1 rounded-lg bg-stone-700 py-1.5 text-white active:scale-95">
                      <XCircle size={13} /> {t(lang, 'testWrong')}
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
