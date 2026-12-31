/** "Emin misin?" penceresi: maçtan ana menüye dönerken ve oyundan çıkarken aynı pencere sorar. */
import { create } from 'zustand';
import { motion } from 'framer-motion';
import { DoorOpen, Home } from 'lucide-react';
import type { Lang } from '../types';
import { sfx } from '../utils/sound';
import { t } from '../utils/i18n';
import { useBack } from '../utils/native';

type Kind = 'match' | 'online' | 'game';
const useAsk = create<{ kind: Kind; go: () => void } | { kind: null; go: null }>()(() => ({ kind: null, go: null }));

/** `go`, oyuncu "evet" derse çalışır. */
export const askLeave = (kind: Kind, go: () => void) => { sfx.click(); useAsk.setState({ kind, go }); };
const close = () => useAsk.setState({ kind: null, go: null });

export function LeaveDialog({ lang }: { lang: Lang }) {
  const kind = useAsk((s) => s.kind);
  return kind && <Ask kind={kind} lang={lang} />;
}

function Ask({ kind, lang }: { kind: Kind; lang: Lang }) {
  useBack(true, close); // geri tuşu burada "hayır" demektir
  const quit = kind === 'game';
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-5" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <motion.div role="alertdialog" aria-modal="true" aria-labelledby="leave-title" aria-describedby="leave-info" initial={{ scale: 0.92, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
        className="sheet framed w-full max-w-sm space-y-3 p-4 text-center shadow-2xl">
        <h2 id="leave-title" className="font-display text-xl font-extrabold">{t(lang, quit ? 'quitTitle' : 'leaveTitle')}</h2>
        <p id="leave-info" className="text-sm font-semibold">{t(lang, quit ? 'quitInfo' : kind === 'online' ? 'leaveInfoOnline' : 'leaveInfo')}</p>
        <div className="flex gap-2">
          <button autoFocus onClick={() => { sfx.click(); close(); }} className="gilt gilt-gold flex-1 px-2 py-3 font-extrabold">{t(lang, quit ? 'quitNo' : 'leaveNo')}</button>
          <button onClick={() => { const { go } = useAsk.getState(); sfx.click(); close(); go?.(); }} className="gilt gilt-red flex flex-1 items-center justify-center gap-2 px-2 py-3 font-extrabold">
            {quit ? <DoorOpen size={18} /> : <Home size={18} />} {t(lang, quit ? 'quitYes' : 'leaveYes')}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
