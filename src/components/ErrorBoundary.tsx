import { Component, type ReactNode } from 'react';
import { useNet } from '../multiplayer/net';
import { useGame } from '../store/useGame';
import { errorReport, noteError } from '../utils/errors';
import { t } from '../utils/i18n';

/** Beklenmedik bir hatada boş ekran yerine menüye dönüş sunar. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean; copied: boolean }> {
  state = { failed: false, copied: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    noteError(error);
    console.error('Oyun hatası', error);
  }

  /** drop: bozuk olan maçı da siler. Arkadaş maçındaki hata bota karşı kayıtlı sefere dokunmaz. */
  recover = (drop: boolean) => {
    const net = useNet.getState();
    const online = !!net.room || !!net.match || net.busy;
    try {
      if (online) { if (drop) net.leave(); else net.suspend(); }
    } catch (e) {
      noteError(e);
      useNet.setState({ room: null, match: null, scenes: [], aside: [], fx: null, realmNotice: null, busy: false });
    }
    useGame.setState({ screen: 'menu', fx: null, realmNotice: null, scenes: [], ...(drop && !online ? { game: null, duel: null } : {}) });
    this.setState({ failed: false, copied: false });
  };

  render() {
    if (!this.state.failed) return this.props.children;
    const lang = useGame.getState().lang;
    const online = !!useNet.getState().match;
    const copy = () => { void navigator.clipboard?.writeText(errorReport()).then(() => this.setState({ copied: true }), () => {}); };
    return (
      <div role="alert" className="sea flex h-[100dvh] flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="font-display text-xl font-extrabold text-amber-100">{t(lang, 'crashTitle')}</p>
        <button onClick={() => this.recover(false)} className="w-full max-w-xs rounded-xl bg-amber-500 py-3 font-bold text-black active:scale-95">{t(lang, 'crashMenu')}</button>
        <button onClick={() => this.recover(true)} className="w-full max-w-xs rounded-xl bg-stone-700 py-3 font-bold text-white active:scale-95">{t(lang, online ? 'crashLeave' : 'crashReset')}</button>
        <button onClick={copy} className="rounded-lg px-4 py-2.5 text-sm font-semibold text-amber-100/80 underline active:scale-95">{t(lang, this.state.copied ? 'crashCopied' : 'crashCopy')}</button>
      </div>
    );
  }
}

/** Ekranın bütünü olmayan parçalar için: bozulursa sessizce kaybolur, oyun sürer. */
export class Quiet extends Component<{ children: ReactNode; onFail?: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) { noteError(error); this.props.onFail?.(); }
  render() { return this.state.failed ? null : this.props.children; }
}
