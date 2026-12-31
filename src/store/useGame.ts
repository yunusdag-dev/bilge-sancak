import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { useShallow } from 'zustand/react/shallow';
import { DEFAULT_THEME, type MapThemeId } from '../themes/mapThemes';
import type { Difficulty, DuelJoker, DuelState, Field, FxEvent, GameLength, GameMode, GameState, JokerKind, Kind, Lang, Order, Scene, Tactic } from '../types';
import { canSettle, markReport, mkFx, newGameState, setCapital } from '../utils/engine';
import { buy, canOrder, decide, duelOf, forViewer, giveAnswer, giveOrder, giveUp, nextScene, pickField, run, useJoker, type Ctx, type Table } from '../utils/round';
import { CHEST_PER_MATCH, RETREATS, ROUNDS, WEEKLY_CHEST, DUEL_JOKERS, HELP_JOKERS } from '../config/gameBalance';
import { settleRest, toSettle } from '../utils/botAI';
import { getBanner } from '../data/banners';
import { t } from '../utils/i18n';
import { applyAudioSettings } from '../utils/sound';
import { music } from '../utils/music';
import { backToOrders, isPlayableDuel, isPlayableGame } from '../utils/save';
import { isUnlocked, newChapterGame, newJourney, readJourney, recordChapter, type Journey } from '../utils/journey';
import { askedNow, joinSeen, recall, refresh, remember } from '../utils/seen';
import { REWARDED_PER_MATCH } from '../ads/policy';

const ME = 'p0';
type Screen = 'menu' | 'game' | 'lobby' | 'journey' | 'ranks' | 'friends';
type Chest = Record<DuelJoker, number>;
const EMPTY_CHEST: Chest = { fifty: 0, time: 0, swap: 0, double: 0 };
/** Yarım kalan maç: düello ve yolculuk birbirinin kaydını silmez. */
type Kept = Pick<Store, 'game' | 'duel'>;
export type Mode = 'duel' | 'journey';

/** Maça hediye jokerlerle başlatır. */
const withJokers = (g: GameState, gift: DuelJoker | null, more: Partial<Record<DuelJoker, number>> = {}): GameState => {
  for (const k of DUEL_JOKERS) g.players[0].jokers[k] += (gift === k ? 1 : 0) + (more[k] ?? 0);
  return g;
};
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
  scenes: Scene[]; // hesaplanmış ama ekranda henüz oynamamış olaylar, sırayla
  chest: Chest; // haftalık ödül jokerleri; yalnızca bota karşı maçta kullanılır
  gift: DuelJoker | null; // sonraki bot maçı ya da bölüm bu jokerle başlar
  openedChests: string[]; // açılmış ödüllerin haftaları
  lastExam: Kind | null; // son kurulan maçın soru türü; genel moddaysa null
  seenQuestions: string[]; // her modda sorulanlar, eskiden yeniye; yeni maç aynı soruları baştan sormaz (utils/seen.ts)

  noteSeen: (questionId: string) => void; // çevrimiçi maçta önüme gelen soru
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
  earnGift: () => void;
  startGame: (cfg: { mode: GameMode; bannerId: string; botLevel: Difficulty; length: GameLength; exam?: Kind }) => void;
  resumeGame: (mode?: Mode) => void; // mod verilmezse son oynanan maç
  openJourney: () => void;
  setJourneyBanner: (bannerId: string) => void;
  setJourneyExam: (exam: Kind | null) => void;
  startChapter: (id: string, help?: boolean) => boolean; // help: ek jokerlerle (reklam izledi)
  /** Sırası gelenin başkenti: önce benim. rivalsToo: rakiplerinkini de tek tek ben seçeceğim, yoksa gerisi kendiliğinden yerleşir. */
  pickCapital: (regionId: string, rivalsToo?: boolean) => void;
  settleOthers: () => void; // kalanlar kendiliğinden yerleşsin ve maç başlasın
  order: (o: Order) => boolean; // bu turun emri; rakipler de verince hepsi birden açılır
  pickField: (field: Field | null) => boolean; // sorunun alanı; null: süre doldu, oyun belirler
  playJoker: (kind: DuelJoker) => boolean;
  buyJoker: (kind: JokerKind) => boolean;
  rewardJoker: (kind: DuelJoker) => void; // ödüllü reklam izlenince
  answerDuel: (choice: number | null, timeMs: number) => void;
  retreat: () => boolean; // saldırırken soruyu pas geç
  nextScene: () => void; // ekrandaki sahne bitti
  closeDuel: (tactic?: Tactic) => void; // tactic yalnızca gedik açan oyuncu için
  clearFx: () => void;
  clearRealmNotice: () => void;
}

/** Telefonun yeri dolduysa kayıt yazılamaz ama maç durmaz. */
const disk = createJSONStorage(() => ({
  getItem: (k) => localStorage.getItem(k),
  setItem: (k, v) => { try { localStorage.setItem(k, v); } catch { /* yer yok */ } },
  removeItem: (k) => localStorage.removeItem(k),
}));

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

      /** Tur motorunun (utils/round.ts) bir hamlesi. false: hamle geçersiz, hiçbir şey değişmedi. */
      const play = (fn: (tb: Table, c: Ctx) => boolean): boolean => {
        const { game, duel, lang, scenes, seenQuestions } = get();
        if (!game) return false;
        const tb: Table = structuredClone({ game, duels: duel ? [duel] : [] });
        const c: Ctx = { lang, scenes: [] };
        if (!fn(tb, c)) return false;
        run(tb, c);
        set({ game: tb.game, duel: tb.duels[0] ?? null, scenes: [...scenes, ...forViewer(c.scenes, ME, tb.game)], seenQuestions: remember(seenQuestions, game.usedQuestionIds, tb.game.usedQuestionIds, askedNow(tb.duels[0])) });
        return true;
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
        scenes: [],
        chest: EMPTY_CHEST,
        gift: null,
        openedChests: [],
        seenQuestions: [],
        lastExam: null,

        noteSeen: (id) => {
          const seen = get().seenQuestions;
          if (seen[seen.length - 1] !== id) set({ seenQuestions: joinSeen(seen, [id]) });
        },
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
        goMenu: () => set({ screen: 'menu', fx: null, scenes: [] }),
        openLobby: () => set({ screen: 'lobby' }),
        openRanks: () => set({ screen: 'ranks', fx: null, scenes: [] }),
        openFriends: () => set({ screen: 'friends', fx: null, scenes: [] }),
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
          if (!game || !canOrder(game, ME) || chest[kind] <= 0 || (game.chestJokers ?? 0) >= CHEST_PER_MATCH) return false;
          mutate((g) => {
            g.players[0].jokers[kind] += 1;
            g.chestJokers = (g.chestJokers ?? 0) + 1;
          });
          set({ chest: { ...chest, [kind]: chest[kind] - 1 } });
          return true;
        },
        earnGift: () => {
          const jokers = get().game?.players[0].jokers;
          if (!jokers || get().gift) return;
          set({ gift: [...DUEL_JOKERS].sort((a, b) => jokers[a] - jokers[b])[0] }); // en çok hangisi bittiyse
        },
        startGame: ({ mode, bannerId, botLevel, length, exam }) => {
          get().setMusicTrack(getBanner(bannerId).track); // sefer, seçilen devletin ezgisiyle başlar
          set({ parked: parkFor(get(), 'duel'), game: { ...withJokers(newGameState(mode, bannerId, botLevel, length, exam), get().gift), usedQuestionIds: recall(get().seenQuestions, exam) }, gift: null, lastExam: exam ?? null, screen: 'game', duel: null, fx: null, realmNotice: null, scenes: [] });
        },
        resumeGame: (mode) => {
          const s = get();
          const target = mode ?? (unfinished(s.game) ? modeOf(s.game) : s.parked?.game ? modeOf(s.parked.game) : null);
          if (!target || !keptGame(s, target)) return;
          const swap = !(unfinished(s.game) && modeOf(s.game) === target);
          const back = swap ? s.parked! : s;
          set({ ...refresh(back.game!, back.duel, s.seenQuestions), ...(swap ? { parked: parkFor(s, target), realmNotice: null } : {}), screen: 'game', fx: null, scenes: [] });
        },
        openJourney: () => set({ screen: 'journey', fx: null, scenes: [] }),
        setJourneyBanner: (bannerId) => set({ journey: { ...get().journey, bannerId } }),
        setJourneyExam: (exam) => set({ journey: { ...get().journey, exam } }),
        startChapter: (id, help = false) => {
          const { journey, seenQuestions } = get();
          if (!isUnlocked(journey, id)) return false;
          get().setMusicTrack(getBanner(journey.bannerId).track);
          set({
            parked: parkFor(get(), 'journey'), game: withJokers(newChapterGame(id, journey.bannerId, seenQuestions, journey.exam), get().gift, help ? HELP_JOKERS : {}), gift: null,
            screen: 'game', duel: null, fx: null, realmNotice: null, scenes: [],
          });
          return true;
        },

        pickCapital: (regionId, rivalsToo = false) => {
          const lang = get().lang;
          mutate((g) => {
            const p = g.players[g.currentPlayer];
            if (g.phase !== 'pickCapital' || !canSettle(g, p.id, regionId)) return;
            setCapital(g, p.id, regionId, lang);
            const [next] = toSettle(g);
            if (next && rivalsToo) g.currentPlayer = g.players.indexOf(next);
            else settleRest(g, lang);
            return mkFx('capture', regionId, p.bannerId);
          });
        },
        settleOthers: () => {
          const lang = get().lang;
          mutate((g) => { if (g.phase === 'pickCapital') settleRest(g, lang); });
        },

        order: (o) => play((tb) => giveOrder(tb, ME, o)),
        pickField: (field) => play((tb, c) => pickField(tb, ME, field, c)),
        playJoker: (kind) => play((tb, c) => useJoker(tb, ME, kind, c)),
        buyJoker: (kind) => play((tb) => buy(tb, ME, kind)),

        rewardJoker: (kind) => {
          if (!get().game || (get().game!.adJokers ?? 0) >= REWARDED_PER_MATCH) return;
          mutate((g) => {
            g.players[0].jokers[kind] += 1;
            g.adJokers = (g.adJokers ?? 0) + 1;
          });
        },

        answerDuel: (choice, timeMs) => {
          play((tb, c) => {
            const question = duelOf(tb, ME)?.question;
            if (!question || !giveAnswer(tb, ME, { choice, timeMs, correct: choice === question.correctIndex }, c)) return false;
            markReport(tb.game, question, choice === question.correctIndex);
            return true;
          });
        },
        retreat: () => play((tb, c) => giveUp(tb, ME, c)),
        nextScene: () => set(nextScene(get())),
        closeDuel: (tactic = 'assault') => {
          // Gediği ben açtıysam karar motora gider; sonuç ekranı ondan sonra kapanır
          if (get().duel?.result && !play((tb, c) => decide(tb, ME, tactic, c))) return;
          if (get().scenes[0]?.kind === 'result') set(nextScene(get()));
        },

        clearFx: () => set({ fx: null }),
        clearRealmNotice: () => set({ realmNotice: null }),
      };
    },
    {
      name: 'bilge-sancak-save',
      storage: disk,
      version: 9,
      // Devletler ve müzik listesi değişti: eski maç açılamaz, dil ve ses ayarları korunur.
      // 5: fetih iki aşamalı oldu; maç sürer, yarım kalan soru yeni kurallarla baştan sorulur.
      // 6: geri çekilme hakkı geldi; süren maçta herkes maçın uzunluğuna göre hakkını tam alır.
      // 7: Fetih Yolculuğu; süren düello olduğu gibi kalır, yolculuk baştan başlar.
      // 8: hamleler eş zamanlı oldu; süren maç kaldığı turun emir aşamasından sürer, yarım kalan soru düşer (merge).
      // 9: parşömen harita geldi ve varsayılan oldu; hiç seçim yapmamış (eski varsayılandaki) oyuncu onunla açar, sonra seçtiği kalır.
      migrate: (old, v) => {
        const s = { ...(old as Partial<Store>) };
        if (v < 9 && s.activeTheme === 'imperial_campaign') s.activeTheme = DEFAULT_THEME;
        if (v < 4) return { ...s, game: null, duel: null, musicTrack: 0 } as Store;
        if (v >= 6) return s as Store;
        const len = (['short', 'normal', 'long'] as const).find((l) => ROUNDS[l] === s.game?.maxRounds) ?? 'normal';
        const game = s.game && Array.isArray(s.game.players)
          ? { ...s.game, players: s.game.players.map((p) => ({ ...p, retreats: p.retreats ?? RETREATS[len] })) } : null;
        return { ...s, game, duel: null } as Store;
      },
      merge: (saved, fresh) => {
        const s = { ...fresh, ...(saved as Partial<Store>) };
        const keep = (k: Kept | null | undefined): Kept => {
          const raw = k?.game && typeof k.game === 'object' ? { ...k.game, orders: k.game.orders ?? {} } : null;
          if (!isPlayableGame(raw)) return { game: null, duel: null };
          const duel = isPlayableDuel(k!.duel, raw) ? k!.duel : null;
          return { game: !duel && raw.battles ? backToOrders(raw) : raw, duel };
        };
        // Eski kayıtta yolculuk ve sınav listeleri ayrıydı
        const { seenExam, ...rest } = s as typeof s & { seenExam?: unknown };
        const seenQuestions = joinSeen((s.journey as { seen?: unknown } | undefined)?.seen, seenExam, s.seenQuestions);
        const main = keep(s);
        const side = keep(s.parked);
        // Kenarda yalnızca süren ve masadakinden başka moddan bir maç durabilir
        const parked = unfinished(side.game) && !(main.game && modeOf(main.game) === modeOf(side.game)) ? side : null;
        return { ...rest, ...main, parked, journey: readJourney(s.journey), gift: DUEL_JOKERS.includes(s.gift!) ? s.gift : null, seenQuestions };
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
        gift: s.gift,
        openedChests: s.openedChests,
        seenQuestions: s.seenQuestions,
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

/** Mağazadan yalnız adı verilenler: ekran, kullanmadığı bir şey değişince yeniden çizilmez. */
export const useGamePick = <K extends keyof Store>(...keys: K[]): Pick<Store, K> =>
  useGame(useShallow((s) => Object.fromEntries(keys.map((k) => [k, s[k]])) as Pick<Store, K>));

// Bölüm hangi hamleyle biterse bitsin sonucu burada bir kez işlenir; bitiş ekranına kalsa uygulama kapanınca kaybolurdu
useGame.subscribe((s, prev) => {
  if (s.game !== prev.game && s.game?.chapter && s.game.phase === 'ended' && prev.game?.phase === 'play') {
    useGame.setState({ journey: recordChapter(s.journey, s.game) });
  }
});
