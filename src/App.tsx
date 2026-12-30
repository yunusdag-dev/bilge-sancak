import { useEffect, useRef, useState } from 'react';
import { useGame } from './store/useGame';
import { MainMenu } from './components/MainMenu';
import { MapScreen } from './components/MapScreen';
import { EndScreen } from './components/EndScreen';
import { JourneyScreen } from './components/JourneyScreen';
import { Lobby } from './components/Lobby';
import { RanksScreen } from './components/Ranks';
import { FriendsScreen, InviteToast } from './components/Friends';
import { initFriends, useFriends } from './multiplayer/friends';
import { initInvites } from './multiplayer/invite';
import { useNet } from './multiplayer/net';
import { duelOf } from './utils/round';
import { checkForPack } from './questions/pack';
import { initAds } from './ads';
import { initAuth, useAuth } from './utils/auth';
import { useRanks } from './store/useRanks';
import { informed, needsAdChoice, usePrivacy } from './legal/privacy';
import { PrivacyGate } from './components/Privacy';
import { getAudioContext, setAudioPaused, setMusicDucked, wakeAudio } from './utils/sound';
import { music } from './utils/music';
import { plantAt } from './map3d/timing';
import type { FxEvent } from './types';
import { ErrorBoundary, Quiet } from './components/ErrorBoundary';
import { StudioIntro } from './studio/StudioIntro';
import { LoadingScreen } from './studio/LoadingScreen';
import { leavesGame } from './studio/leaving';
import { atRoot } from './utils/native';

/** Son fethin sancağı dikiliyor; bitiş ekranı bunu bekler. Harita ekranı olayı kendisi temizler. */
const planting = (fx: FxEvent | null) => !!fx && plantAt(fx) >= 0;

/** Açılış filminin sesi oyunun ses ayarına uyar; tarayıcı dokunmadan ses açtırmıyorsa film sessiz oynar. */
function introVolume() {
  const { soundOn, sfxVolume } = useGame.getState();
  return soundOn ? sfxVolume : 0;
}

export default function App() {
  const [film, setFilm] = useState(true);
  const [filmed, setFilmed] = useState(false); // ilk film bitti, yükleme başlasın
  const [loading, setLoading] = useState(true); // bir kez yapılır: oyuna geri dönüşte yalnız film oynar
  const intro = film || loading; // ikisi de bitince müzik başlar
  const filming = useRef(intro);
  filming.current = intro;
  const [away, setAway] = useState(false); // ana menüden çıkıldı; dönünce açılış yeniden oynar
  const screen = useGame((s) => s.screen);
  const localEnded = useGame((s) => s.game?.phase === 'ended' && !s.scenes.length && !planting(s.fx)); // son savaş ekranda bitsin
  const netPhase = useNet((s) => s.match?.game.phase ?? null);
  const netWatch = useNet((s) => s.scenes.length > 0 || planting(s.fx));
  const ended = netPhase ? netPhase === 'ended' && !netWatch : localEnded;
  const musicOn = useGame((s) => s.musicOn);
  const lang = useGame((s) => s.lang);
  const localDuel = useGame((s) => !!s.duel || s.scenes[0]?.kind === 'result');
  const netDuel = useNet((s) => !!s.match && (!!duelOf(s.match, `p${s.seat}`) || s.scenes[0]?.kind === 'result'));
  const inDuel = netPhase ? netDuel : localDuel;

  // Soru güncellemesi: yalnızca açılışta ve ana menüdeyken; maç sırasında ağ isteği yok
  // Aydınlatma okunmadan dışarıya hiçbir bağlantı kurulmaz; reklam SDK'sı reklam tercihini de bekler
  const mayConnect = usePrivacy(informed);
  const askAds = usePrivacy(needsAdChoice);
  useEffect(() => initInvites(), []);
  useEffect(() => { if (mayConnect) { void initAuth(); void checkForPack(); } }, [mayConnect]);
  useEffect(() => useAuth.subscribe((now, old) => {
    if ((now.status === 'member') === (old.status === 'member')) return;
    useFriends.setState({ view: null, error: null, note: null, called: {} });
    useRanks.getState().reset();
  }), []);
  useEffect(() => initFriends(), []); // kullanıcı adı almamış oyuncuda istek atmaz
  useEffect(() => { if (mayConnect && !askAds) void initAds(); }, [mayConnect, askAds]);

  // Tarayıcı autoplay kuralı: ilk dokunuşta/tıklamada AudioContext'i aç ve Orta Çağ müziğini başlat
  useEffect(() => {
    const unlock = () => {
      getAudioContext();
      // Film sürerken dokunulduysa müzik filmin sesine karışmaz; film bitince başlar
      if (!filming.current && useGame.getState().musicOn && !music.isRunning()) {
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
    const onVis = () => {
      if (!document.hidden) setAway(false);
      else if (leavesGame({ atRoot: atRoot(), screen: useGame.getState().screen, inMatch: !!useNet.getState().match, informed: informed(usePrivacy.getState()) })) {
        setFilm(true); // müzik de susar
        setAway(true);
      }
      setAudioPaused(document.hidden);
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', wakeAudio);
    window.addEventListener('pointerdown', wakeAudio, { passive: true }); // son çare: ilk dokunuş sesi geri getirir
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', wakeAudio);
      window.removeEventListener('pointerdown', wakeAudio);
    };
  }, []);

  const inMatch = screen === 'game' || !!netPhase;
  useEffect(() => music.setScene(!inMatch ? 'menu' : inDuel ? 'duel' : 'match'), [inMatch, inDuel]);

  // Müzik açma/kapama senkronizasyonu
  useEffect(() => {
    if (musicOn && !intro) {
      if (getAudioContext()?.state === 'running') music.start();
    } else {
      music.stop();
    }
  }, [musicOn, intro]);

  // Düello sırasında efektlerin net duyulması için müziği yumuşakça kıs (ducking)
  useEffect(() => {
    setMusicDucked(inDuel);
  }, [inDuel]);

  const filmOver = () => { setFilmed(true); setFilm(false); };

  return (
    <div className="mx-auto h-[100dvh] w-full overflow-hidden bg-[#1b1410]">
      <ErrorBoundary>
        {!mayConnect || askAds ? <PrivacyGate /> : screen === 'menu' ? <MainMenu hold={intro} /> : screen === 'journey' ? <JourneyScreen /> : screen === 'ranks' ? <RanksScreen /> : screen === 'friends' ? <FriendsScreen /> : screen === 'lobby' && !netPhase ? <Lobby /> : ended ? <EndScreen /> : <MapScreen />}
      </ErrorBoundary>
      <Quiet><InviteToast quiet={intro || !mayConnect || askAds || inDuel || !!netPhase} /></Quiet>
      <Quiet onFail={() => setLoading(false)}><LoadingScreen go={filmed} lang={lang} onDone={() => setLoading(false)} /></Quiet>
      {away ? <div className="studio studio-back" /> : <Quiet onFail={filmOver}><StudioIntro onDone={filmOver} volume={introVolume} cover={!loading} /></Quiet>}
    </div>
  );
}
