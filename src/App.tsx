import { useEffect, useState } from 'react';
import { useGame } from './store/useGame';
import { MainMenu } from './components/MainMenu';
import { MapScreen } from './components/MapScreen';
import { EndScreen } from './components/EndScreen';
import { JourneyScreen } from './components/JourneyScreen';
import { Lobby } from './components/Lobby';
import { RanksScreen } from './components/Ranks';
import { FriendsScreen, InviteToast } from './components/Friends';
import { initFriends } from './multiplayer/friends';
import { initInvites } from './multiplayer/invite';
import { useNet } from './multiplayer/net';
import { duelOf } from './utils/round';
import { checkForPack, loadPack } from './questions/pack';
import { initAds } from './ads';
import { initAuth } from './utils/auth';
import { informed, needsAdChoice, usePrivacy } from './legal/privacy';
import { PrivacyGate } from './components/Privacy';
import { getAudioContext, setAudioPaused, setMusicDucked, wakeAudio } from './utils/sound';
import { music } from './utils/music';
import { plantAt } from './map3d/timing';
import type { FxEvent } from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { StudioIntro } from './studio/StudioIntro';

/** Son fethin sancağı dikiliyor; bitiş ekranı bunu bekler. Harita ekranı olayı kendisi temizler. */
const planting = (fx: FxEvent | null) => !!fx && plantAt(fx) >= 0;

/** Açılışın sesi oyunun ses ayarına uyar; tarayıcı dokunmadan ses açtırmıyorsa sahne sessiz oynar. */
function introSound() {
  const { soundOn, sfxVolume } = useGame.getState();
  const context = soundOn ? getAudioContext() : null;
  return context && { context, volume: sfxVolume };
}

export default function App() {
  const [intro, setIntro] = useState(true); // stüdyo açılışı bitince müzik başlar
  const screen = useGame((s) => s.screen);
  const localEnded = useGame((s) => s.game?.phase === 'ended' && !s.scenes.length && !planting(s.fx)); // son savaş ekranda bitsin
  const netPhase = useNet((s) => s.match?.game.phase ?? null);
  const netWatch = useNet((s) => s.scenes.length > 0 || planting(s.fx));
  const ended = netPhase ? netPhase === 'ended' && !netWatch : localEnded;
  const musicOn = useGame((s) => s.musicOn);
  const localDuel = useGame((s) => !!s.duel || s.scenes[0]?.kind === 'result');
  const netDuel = useNet((s) => !!s.match && (!!duelOf(s.match, `p${s.seat}`) || s.scenes[0]?.kind === 'result'));
  const inDuel = netPhase ? netDuel : localDuel;

  // Soru güncellemesi: yalnızca açılışta ve ana menüdeyken; maç sırasında ağ isteği yok
  // Aydınlatma okunmadan dışarıya hiçbir bağlantı kurulmaz; reklam SDK'sı reklam tercihini de bekler
  const mayConnect = usePrivacy(informed);
  const askAds = usePrivacy(needsAdChoice);
  useEffect(() => { void loadPack(); initInvites(); }, []);
  useEffect(() => { if (mayConnect) { void initAuth(); void checkForPack(); } }, [mayConnect]);
  useEffect(() => initFriends(), []); // kullanıcı adı almamış oyuncuda istek atmaz
  useEffect(() => { if (mayConnect && !askAds) void initAds(); }, [mayConnect, askAds]);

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
    window.addEventListener('focus', wakeAudio);
    window.addEventListener('pointerdown', wakeAudio, { passive: true }); // son çare: ilk dokunuş sesi geri getirir
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', wakeAudio);
      window.removeEventListener('pointerdown', wakeAudio);
    };
  }, []);

  // Müzik açma/kapama senkronizasyonu
  useEffect(() => {
    if (musicOn) {
      if (!intro && getAudioContext()?.state === 'running') music.start();
    } else {
      music.stop();
    }
  }, [musicOn, intro]);

  // Düello sırasında efektlerin net duyulması için müziği yumuşakça kıs (ducking)
  useEffect(() => {
    setMusicDucked(inDuel);
  }, [inDuel]);

  return (
    <div className="mx-auto h-[100dvh] w-full overflow-hidden bg-[#1b1410]">
      <ErrorBoundary>
        {!mayConnect || askAds ? <PrivacyGate /> : screen === 'menu' ? <MainMenu /> : screen === 'journey' ? <JourneyScreen /> : screen === 'ranks' ? <RanksScreen /> : screen === 'friends' ? <FriendsScreen /> : screen === 'lobby' && !netPhase ? <Lobby /> : ended ? <EndScreen /> : <MapScreen />}
      </ErrorBoundary>
      <InviteToast quiet={intro || !mayConnect || askAds || inDuel || !!netPhase} />
      <StudioIntro onDone={() => setIntro(false)} sound={introSound} />
    </div>
  );
}
