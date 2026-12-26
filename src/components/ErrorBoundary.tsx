import { Component, type ReactNode } from 'react';
import { useGame } from '../store/useGame';
import { t } from '../utils/i18n';

/** Beklenmedik bir hatada boş ekran yerine menüye dönüş sunar. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error('Oyun hatası', error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const lang = useGame.getState().lang;
    const recover = (dropGame: boolean) => {
      useGame.setState({ screen: 'menu', fx: null, realmNotice: null, ...(dropGame ? { game: null, duel: null } : {}) });
      this.setState({ failed: false });
    };
    return (
      <div role="alert" className="sea flex h-full flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="font-display text-xl font-extrabold text-amber-100">{t(lang, 'crashTitle')}</p>
        <button onClick={() => recover(false)} className="w-full max-w-xs rounded-xl bg-amber-500 py-3 font-bold text-black active:scale-95">{t(lang, 'crashMenu')}</button>
        <button onClick={() => recover(true)} className="w-full max-w-xs rounded-xl bg-stone-700 py-3 font-bold text-white active:scale-95">{t(lang, 'crashReset')}</button>
      </div>
    );
  }
}
