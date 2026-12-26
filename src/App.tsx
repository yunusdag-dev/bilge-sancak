import { useEffect } from 'react';
import { useGame } from './store/useGame';
import { MainMenu } from './components/MainMenu';
import { MapScreen } from './components/MapScreen';
import { EndScreen } from './components/EndScreen';
import { Lobby } from './components/Lobby';
import { getAudioContext, setAudioPaused, setMusicDucked } from './utils/sound';
import { music } from './utils/music';

export default function App() {
  const screen = useGame((s) => s.screen);
  const ended = useGame((s) => s.game?.phase === 'ended');
  const musicOn = useGame((s) => s.musicOn);
  const inDuel = useGame((s) => !!s.duel);

  // Tarayıcı autoplay kuralı: ilk dokunuşta/tıklamada AudioContext'i aç ve Orta Çağ müziğini başlat
  useEffect(() => {
    const unlock = () => {
      getAudioContext();
      if (useGame.getState().musicOn && !music.isRunning()) {
        music.start();
      }
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // Telefonda başka uygulamaya geçilince müzik arkada çalmaya devam etmesin
  useEffect(() => {
    const onVis = () => setAudioPaused(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // Müzik açma/kapama senkronizasyonu
  useEffect(() => {
    if (musicOn) {
      if (getAudioContext()?.state === 'running') music.start();
    } else {
      music.stop();
    }
  }, [musicOn]);

  // Düello sırasında efektlerin net duyulması için müziği yumuşakça kıs (ducking)
  useEffect(() => {
    setMusicDucked(inDuel);
  }, [inDuel]);

  return (
    <div className="mx-auto h-[100dvh] w-full overflow-hidden bg-[#1b1410]">
      {screen === 'menu' ? <MainMenu /> : screen === 'lobby' ? <Lobby /> : ended ? <EndScreen /> : <MapScreen />}
    </div>
  );
}
