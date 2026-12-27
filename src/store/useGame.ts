import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DEFAULT_THEME, type MapThemeId } from '../themes/mapThemes';
import type {
  AnswerResult, Difficulty, DuelJoker, DuelState, Exam, FxEvent, GameLength, GameMode, GameState, JokerKind, Lang, PendingWatch, Tactic,
} from '../types';
import { openStage, resolveBotAttack, startAttack } from '../utils/turn';
import {
  advance, applyResult, build, canBuild, canSettle, computeResult, duelSeconds, markReport, mkFx, newGameState, pName, pushLog, setCapital, raid, spendJoker,
} from '../utils/engine';
import { CHEST_PER_MATCH, JOKER_PRICES, RETREATS, ROUNDS, TIME_JOKER_SECONDS, WEEKLY_CHEST } from '../config/gameBalance';
import { botShop, chooseBotAction, chooseBotCapital } from '../utils/botAI';
import { getBanner } from '../data/banners';
import { t } from '../utils/i18n';
import { applyAudioSettings } from '../utils/sound';
import { music } from '../utils/music';
import { isPlayableDuel, isPlayableGame } from '../utils/save';
import { isUnlocked, newChapterGame, newJourney, readJourney, recordChapter, type Journey } from '../utils/journey';
import { REWARDED_PER_MATCH } from '../ads/policy';

type Screen = 'menu' | 'game' | 'lobby' | 'journey' | 'ranks' | 'friends';
type Chest = Record<DuelJoker, number>;
/** Yolculuğun sorulanları kendi kaydında tutulur (utils/journey.ts). */
const remember = (g: GameState) => (g.chapter ? {} : g.exam ? { seenExam: g.usedQuestionIds } : { seenQuestions: g.usedQuestionIds });
const EMPTY_CHEST: Chest = { fifty: 0, time: 0, swap: 0, double: 0 };
/** Yarım kalan maç: düello ve yolculuk birbirinin kaydını silmez. */
type Kept = Pick<Store, 'game' | 'duel'>;
export type Mode = 'duel' | 'journey';

const unfinished = (g: GameState | null | undefined): g is GameState => !!g && g.phase !== 'ended';
export const modeOf = (g: GameState): Mode => (g.chapter ? 'journey' : 'duel');
/** Bu modun yarım kalan maçı: masada ya da kenarda. */
export const keptGame = (s: Pick<Store, 'game' | 'parked'>, mode: Mode): GameState | null =>
  [s.game, s.parked?.game].find((g): g is GameState => unfinished(g) && modeOf(g) === mode) ?? null;
/** Masadaki maç başka moddansa ve sürüyorsa kenara alınır; aynı modun kenardaki eski maçı düşer. */
const parkFor = (s: Store, mode: Mode): Kept | null =>
  (unfinished(s.game) && modeOf(s.game) !== mode ? { game: s.game, duel: s.duel }
    : s.parked?.game && modeOf(s.parked.game) !== mode ? s.parked : null);

interface Store {
  lang: Lang;
  soundOn: boolean; // SFX açık/kapalı
  sfxVolume: number; // 0..1
  musicOn: boolean; // Orta Çağ müziği açık/kapalı
  musicVolume: number; // 0..1
  musicTrack: number; // music.ts içindeki TRACKS sırası
  activeTheme: MapThemeId; // 3D haritanın teması
  game: GameState | null;
  screen: Screen;
  parked: Kept | null; // diğer modun yarım kalan maçı
  journey: Journey;
  duel: DuelState | null;
  fx: FxEvent | null;
  realmNotice: { playerId: string; realmId: string } | null; // yeni tamamlanan diyar
  watch: PendingWatch | null; // rakibin saldırısı ekranda oynuyor
  chest: Chest; // haftalık ödül jokerleri; yalnızca bota karşı maçta kullanılır
  openedChests: string[]; // açılmış ödüllerin haftaları
  lastExam: Exam | null; // son kurulan maçın sınavı; genel moddaysa null
  seenExam: string[]; // aynısı sınav modu için
  seenQuestions: string[]; // düellolarda sorulanlar, eskiden yeniye; yeni maç aynı soruları baştan sormaz

  setLang: (l: Lang) => void;
  toggleSound: () => void;
  setSfxVolume: (v: number) => void;
  toggleMusic: () => void;
  setMusicVolume: (v: number) => void;
  setMusicTrack: (idx: number) => void;
  setActiveTheme: (id: MapThemeId) => void;
  goMenu: () => void;
  openLobby: () => void;
  openRanks: () => void;
  openFriends: () => void;
  addChest: (week: string, rank: 1 | 2 | 3) => void;
  takeFromChest: (kind: DuelJoker) => boolean;
  startGame: (cfg: { mode: GameMode; bannerId: string; botLevel: Difficulty; length: GameLength; exam?: Exam }) => void;
  resumeGame: (mode?: Mode) => void; // mod verilmezse son oynanan maç
  openJourney: () => void;
  setJourneyBanner: (bannerId: string) => void;
  startChapter: (id: string) => boolean;
  pickCapital: (regionId: string) => void;
  buildFortress: (regionId: string) => boolean;
  passTurn: () => void;
  beginAttack: (regionId: string, catapult?: boolean) => boolean;
  playJoker: (kind: DuelJoker) => boolean;
  buyJoker: (kind: JokerKind) => boolean;
  rewardJoker: (kind: DuelJoker) => void; // ödüllü reklam izlenince
  answerDuel: (choice: number | null, timeMs: number) => void;
  retreat: () => boolean; // saldırırken soruyu pas geç
  endWatch: () => void;
  closeDuel: (tactic?: Tactic) => void; // tactic yalnızca gedik açan oyuncu için
  botAct: () => void;
  clearFx: () => void;
  clearRealmNotice: () => void;
}

export const useGame = create<Store>()(
  persist(
    (set, get) => {
      const mutate = (fn: (g: GameState) => FxEvent | void) => {
        const cur = get().game;
        if (!cur) return;
        const g = structuredClone(cur);
        const fx = fn(g);
        set({ game: g, ...(fx ? { fx } : {}) });
      };

      return {
        lang: 'tr',
        soundOn: true,
        sfxVolume: 0.85,
        musicOn: true,
        musicVolume: 0.45,
        musicTrack: 0,
        activeTheme: DEFAULT_THEME,
        game: null,
        screen: 'menu',
        parked: null,
        journey: newJourney(),
        duel: null,
        fx: null,
        realmNotice: null,
        watch: null,
        chest: EMPTY_CHEST,
        openedChests: [],
        seenQuestions: [],
        seenExam: [],
        lastExam: null,

        setLang: (lang) => {
          set({ lang });
          document.documentElement.lang = lang;
          document.title = t(lang, 'title');
        },
        toggleSound: () => {
          const soundOn = !get().soundOn;
          applyAudioSettings({ sfxOn: soundOn });
          set({ soundOn });
        },
        setSfxVolume: (sfxVolume) => {
          applyAudioSettings({ sfxVol: sfxVolume });
          set({ sfxVolume, soundOn: sfxVolume > 0 });
        },
        toggleMusic: () => {
          const musicOn = !get().musicOn;
          applyAudioSettings({ musicOn });
          if (musicOn) music.start();
          else music.stop();
          set({ musicOn });
        },
        setMusicVolume: (musicVolume) => {
          applyAudioSettings({ musicVol: musicVolume, musicOn: musicVolume > 0 });
          if (musicVolume > 0 && !music.isRunning()) music.start();
          if (musicVolume <= 0) music.stop();
          set({ musicVolume, musicOn: musicVolume > 0 });
        },
        setActiveTheme: (activeTheme) => set({ activeTheme }),
        setMusicTrack: (musicTrack) => {
          music.setTrack(musicTrack);
          set({ musicTrack });
        },
        goMenu: () => set({ screen: 'menu', fx: null, watch: null }),
        openLobby: () => set({ screen: 'lobby' }),
        openRanks: () => set({ screen: 'ranks', fx: null, watch: null }),
        openFriends: () => set({ screen: 'friends', fx: null, watch: null }),
        addChest: (week, rank) => {
          const { chest, openedChests } = get();
          if (openedChests.includes(week)) return;
          const n = WEEKLY_CHEST[rank - 1];
          set({
            chest: { fifty: chest.fifty + n, time: chest.time + n, swap: chest.swap + n, double: chest.double + n },
            openedChests: [...openedChests, week].slice(-20),
          });
        },
        takeFromChest: (kind) => {
          const { game, chest } = get();
          if (!game || game.phase !== 'play' || chest[kind] <= 0 || (game.chestJokers ?? 0) >= CHEST_PER_MATCH) return false;
          mutate((g) => {
            g.players[0].jokers[kind] += 1;
            g.chestJokers = (g.chestJokers ?? 0) + 1;
          });
          set({ chest: { ...chest, [kind]: chest[kind] - 1 } });
          return true;
        },
        startGame: ({ mode, bannerId, botLevel, length, exam }) => {
          get().setMusicTrack(getBanner(bannerId).track); // sefer, seçilen devletin ezgisiyle başlar
          set({ parked: parkFor(get(), 'duel'), game: { ...newGameState(mode, bannerId, botLevel, length, exam), usedQuestionIds: exam ? get().seenExam : get().seenQuestions }, lastExam: exam ?? null, screen: 'game', duel: null, fx: null, realmNotice: null, watch: null });
        },
        resumeGame: (mode) => {
          const s = get();
          const target = mode ?? (unfinished(s.game) ? modeOf(s.game) : s.parked?.game ? modeOf(s.parked.game) : null);
          if (!target || !keptGame(s, target)) return;
          const swap = !(unfinished(s.game) && modeOf(s.game) === target);
          set({ ...(swap ? { ...s.parked!, parked: parkFor(s, target), realmNotice: null } : {}), screen: 'game', fx: null, watch: null });
        },
        openJourney: () => set({ screen: 'journey', fx: null, watch: null }),
        setJourneyBanner: (bannerId) => set({ journey: { ...get().journey, bannerId } }),
        startChapter: (id) => {
          const { journey, lang } = get();
          if (!isUnlocked(journey, id)) return false;
          get().setMusicTrack(getBanner(journey.bannerId).track);
          set({
            parked: parkFor(get(), 'journey'), game: newChapterGame(id, journey.bannerId, journey.seen, lang),
            screen: 'game', duel: null, fx: null, realmNotice: null, watch: null,
          });
          return true;
        },

        pickCapital: (regionId) => {
          const lang = get().lang;
          mutate((g) => {
            if (g.phase !== 'pickCapital' || !canSettle(g, 'p0', regionId)) return;
            setCapital(g, 'p0', regionId, lang);
            for (const bot of g.players.filter((p) => p.isBot)) setCapital(g, bot.id, chooseBotCapital(g, bot), lang);
            g.phase = 'play';
            g.currentPlayer = 0;
            return mkFx('capture', regionId, g.players[0].bannerId);
          });
        },

        buildFortress: (regionId) => {
          const g0 = get().game;
          if (!g0 || get().duel || !canBuild(g0, regionId)) return false;
          mutate((g) => build(g, regionId, get().lang));
          return true;
        },

        passTurn: () => {
          const lang = get().lang;
          if (get().game?.phase !== 'play' || get().duel) return;
          mutate((g) => {
            pushLog(g, t(lang, 'log_pass', { a: pName(lang, g.players[g.currentPlayer]) }));
            advance(g);
          });
        },

        beginAttack: (regionId, catapult = false) => {
          const cur = get().game;
          if (!cur || cur.phase !== 'play' || get().duel) return false;
          const g = structuredClone(cur);
          const att = g.players[g.currentPlayer];
          const base = startAttack(g, att.id, regionId, catapult);
          if (!base) return false;
          const owner = g.players.find((p) => p.id === g.regions[regionId].owner);
          if (!att.isBot || (owner && !owner.isBot)) {
            const duel = openStage(g, base);
            set({ game: g, duel, ...remember(g), fx: mkFx(att.isBot ? 'defend' : 'attack', regionId, att.bannerId, base.fromId) });
            return true;
          }

          // Botun savaşı hemen hesaplanır ve kaydedilir; ekranda sorusu ve düşünme süresi oynarken harita eski halinde bekler
          const { fx, gained, steps } = resolveBotAttack(g, base, get().lang);
          set({
            game: g, fx: null,
            watch: { id: fx.id, attackerId: att.id, regionId, fromId: base.fromId, steps, before: cur, fx, realm: gained ? { playerId: att.id, realmId: gained } : null },
          });
          return true;
        },

        playJoker: (kind) => {
          const { game, duel } = get();
          const me = game?.players.find((p) => !p.isBot);
          if (!game || !duel || duel.result || !me || duel.used.includes(kind)) return false;
          const g = structuredClone(game);
          if (!spendJoker(g, me.id, kind)) return false;
          let next: DuelState = { ...duel, used: [...duel.used, kind] };
          if (kind === 'fifty') {
            const wrong = [0, 1, 2, 3].filter((i) => i !== duel.question.correctIndex).sort(() => Math.random() - 0.5);
            next.removed = wrong.slice(0, 2);
          } else if (kind === 'time') {
            next.seconds += TIME_JOKER_SECONDS;
          } else if (kind === 'swap') {
            // Yeni soru, temiz süre; çift altın hakkı yeni soruya taşınır.
            const { question, botResult } = openStage(g, duel);
            next = { ...next, question, botResult, removed: [], used: next.used.filter((k) => k === 'swap' || k === 'double') };
            next.seconds = duelSeconds(g, me.id);
          }
          set({ game: g, duel: next, ...remember(g) });
          return true;
        },

        buyJoker: (kind) => {
          const { game, duel } = get();
          const me = game?.players[game.currentPlayer];
          if (!game || duel || game.phase !== 'play' || !me || me.isBot || me.gold < JOKER_PRICES[kind]) return false;
          mutate((g) => {
            const p = g.players[g.currentPlayer];
            p.gold -= JOKER_PRICES[kind];
            p.jokers[kind] += 1;
          });
          return true;
        },

        rewardJoker: (kind) => {
          if (!get().game || (get().game!.adJokers ?? 0) >= REWARDED_PER_MATCH) return;
          mutate((g) => {
            g.players[0].jokers[kind] += 1;
            g.adJokers = (g.adJokers ?? 0) + 1;
          });
        },

        answerDuel: (choice, timeMs) => {
          const { duel, game } = get();
          if (!duel || !game || duel.result) return;
          const human: AnswerResult = { correct: choice === duel.question.correctIndex, timeMs, choice };
          const humanAttacks = !game.players.find((p) => p.id === duel.attackerId)!.isBot;
          const att = humanAttacks ? human : duel.botResult!;
          const def = duel.defenderId ? (humanAttacks ? duel.botResult : human) : null;
          const g = structuredClone(game);
          markReport(g, duel.question, human.correct);
          set({ game: g, duel: { ...duel, choice, result: computeResult(game, duel, att, def) } });
        },

        retreat: () => {
          const { duel, game } = get();
          const att = game?.players.find((p) => p.id === duel?.attackerId);
          if (!duel || !game || duel.result || !att || att.isBot || att.retreats <= 0) return false;
          set({ duel: { ...duel, choice: null, result: computeResult(game, duel, { correct: false, timeMs: 0, choice: null, passed: true }, duel.botResult) } });
          return true;
        },

        endWatch: () => {
          const { watch } = get();
          if (watch) set({ watch: null, fx: watch.fx, ...(watch.realm ? { realmNotice: watch.realm } : {}) });
        },

        closeDuel: (tactic = 'assault') => {
          const { duel, game, lang } = get();
          if (!duel?.result || !game) return;
          const g = structuredClone(game);
          const { fx, continues, gained } = applyResult(g, duel, duel.result, lang);
          const mine = !g.players.find((p) => p.id === duel.attackerId)!.isBot && duel.result.outcome === 'breached';
          if (mine && tactic === 'raid') {
            const looted = raid(g, duel, lang);
            advance(g);
            return set({ game: g, duel: null, fx: looted });
          }
          const next = continues ? openStage(g, { ...duel, stage: duel.stage + 1, tactic: mine ? tactic : duel.tactic }) : null;
          if (!continues) advance(g);
          set({ game: g, duel: next, fx, ...remember(g), ...(gained ? { realmNotice: { playerId: duel.attackerId, realmId: gained } } : {}) });
        },

        botAct: () => {
          const g = get().game;
          if (!g || g.phase !== 'play' || get().duel || get().watch) return;
          const bot = g.players[g.currentPlayer];
          if (!bot.isBot) return;
          mutate((s) => botShop(s, s.players[s.currentPlayer]));
          const now = get().game!;
          const act = chooseBotAction(now, now.players[now.currentPlayer]);
          if (act.type === 'build') get().buildFortress(act.regionId);
          else if (act.type === 'attack') get().beginAttack(act.regionId, act.catapult);
          else get().passTurn();
        },

        clearFx: () => set({ fx: null }),
        clearRealmNotice: () => set({ realmNotice: null }),
      };
    },
    {
      name: 'bilge-sancak-save',
      version: 7,
      // Devletler ve müzik listesi değişti: eski maç açılamaz, dil ve ses ayarları korunur.
      // 5: fetih iki aşamalı oldu; maç sürer, yarım kalan soru yeni kurallarla baştan sorulur.
      // 6: geri çekilme hakkı geldi; süren maçta herkes maçın uzunluğuna göre hakkını tam alır.
      // 7: Fetih Yolculuğu; süren düello olduğu gibi kalır, yolculuk baştan başlar.
      migrate: (old, v) => {
        const s = old as Partial<Store>;
        if (v < 4) return { ...s, game: null, duel: null, musicTrack: 0 } as Store;
        if (v === 6) return s as Store;
        const len = (['short', 'normal', 'long'] as const).find((l) => ROUNDS[l] === s.game?.maxRounds) ?? 'normal';
        const game = s.game && Array.isArray(s.game.players)
          ? { ...s.game, players: s.game.players.map((p) => ({ ...p, retreats: p.retreats ?? RETREATS[len] })) } : null;
        return { ...s, game, duel: null } as Store;
      },
      merge: (saved, fresh) => {
        const s = { ...fresh, ...(saved as Partial<Store>) };
        const keep = (k: Kept | null | undefined): Kept => {
          const g = isPlayableGame(k?.game) ? k.game : null;
          return { game: g, duel: g && isPlayableDuel(k!.duel, g) ? k!.duel : null };
        };
        const main = keep(s);
        const side = keep(s.parked);
        // Kenarda yalnızca süren ve masadakinden başka moddan bir maç durabilir
        const parked = unfinished(side.game) && !(main.game && modeOf(main.game) === modeOf(side.game)) ? side : null;
        return { ...s, ...main, parked, journey: readJourney(s.journey), seenQuestions: Array.isArray(s.seenQuestions) ? s.seenQuestions : [], seenExam: Array.isArray(s.seenExam) ? s.seenExam : [] };
      },
      partialize: (s) => ({
        lang: s.lang,
        soundOn: s.soundOn,
        sfxVolume: s.sfxVolume,
        musicOn: s.musicOn,
        musicVolume: s.musicVolume,
        musicTrack: s.musicTrack,
        activeTheme: s.activeTheme,
        game: s.game,
        duel: s.duel,
        parked: s.parked,
        journey: s.journey,
        chest: s.chest,
        openedChests: s.openedChests,
        seenQuestions: s.seenQuestions,
        seenExam: s.seenExam,
        lastExam: s.lastExam,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          applyAudioSettings({
            sfxOn: state.soundOn,
            sfxVol: state.sfxVolume ?? 0.85,
            musicOn: state.musicOn ?? true,
            musicVol: state.musicVolume ?? 0.45,
          });
          music.setTrack(state.musicTrack ?? 0);
          document.documentElement.lang = state.lang;
          document.title = t(state.lang, 'title');
        }
      },
    },
  ),
);

// Bölüm hangi hamleyle biterse bitsin sonucu burada bir kez işlenir; bitiş ekranına kalsa uygulama kapanınca kaybolurdu
useGame.subscribe((s, prev) => {
  if (s.game !== prev.game && s.game?.chapter && s.game.phase === 'ended' && prev.game?.phase === 'play') {
    useGame.setState({ journey: recordChapter(s.journey, s.game) });
  }
});
