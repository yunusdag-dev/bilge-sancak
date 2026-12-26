import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  AnswerResult, Difficulty, DuelJoker, DuelState, FxEvent, GameLength, GameMode, GameState, JokerKind, Lang,
} from '../types';
import { difficultyOf, pickQuestion } from '../data/questions';
import {
  advance, applyResult, attackableRegions, build, canBuild, computeResult, duelSeconds, fireCatapult, mkFx,
  nearestOwnedNeighbor, newGameState, pName, pickDifficulty, pushLog, setCapital, spendJoker,
} from '../utils/engine';
import { JOKER_PRICES, TIME_JOKER_SECONDS } from '../utils/rules';
import { botReply, botShop, chooseBotAction, chooseBotCapital } from '../utils/botAI';
import { getBanner } from '../data/banners';
import { t } from '../utils/i18n';
import { applyAudioSettings } from '../utils/sound';
import { music } from '../utils/music';
import { isPlayableDuel, isPlayableGame } from '../utils/save';

type Screen = 'menu' | 'game' | 'lobby';

interface Store {
  lang: Lang;
  soundOn: boolean; // SFX açık/kapalı
  sfxVolume: number; // 0..1
  musicOn: boolean; // Orta Çağ müziği açık/kapalı
  musicVolume: number; // 0..1
  musicTrack: number; // music.ts içindeki TRACKS sırası
  game: GameState | null;
  screen: Screen;
  duel: DuelState | null;
  fx: FxEvent | null;
  realmNotice: { playerId: string; realmId: string } | null; // yeni tamamlanan diyar

  setLang: (l: Lang) => void;
  toggleSound: () => void;
  setSfxVolume: (v: number) => void;
  toggleMusic: () => void;
  setMusicVolume: (v: number) => void;
  setMusicTrack: (idx: number) => void;
  goMenu: () => void;
  openLobby: () => void;
  startGame: (cfg: { mode: GameMode; bannerId: string; botLevel: Difficulty; length: GameLength }) => void;
  resumeGame: () => void;
  pickCapital: (regionId: string) => void;
  buildFortress: (regionId: string) => boolean;
  passTurn: () => void;
  beginAttack: (regionId: string, catapult?: boolean) => boolean;
  playJoker: (kind: DuelJoker) => boolean;
  buyJoker: (kind: JokerKind) => boolean;
  answerDuel: (choice: number | null, timeMs: number) => void;
  closeDuel: () => void;
  botAct: () => void;
  clearFx: () => void;
  clearRealmNotice: () => void;
}

/** Yeni bir soru çeker ve düello aşamasını kurar (botun cevabı dahil). */
function openStage(g: GameState, base: { attackerId: string; regionId: string; fromId: string; stage: number; siege: boolean }): DuelState {
  const { question, resetPool } = pickQuestion(pickDifficulty(g, base.regionId, base.stage), g.usedQuestionIds);
  const att = g.players.find((p) => p.id === base.attackerId)!;
  const def = g.players.find((p) => p.id === g.regions[base.regionId].owner) ?? null;
  const human = [att, def].find((p) => p && !p.isBot) ?? null;
  // Botların kendi savaşları soru havuzunu tüketmez; havuz bitince yalnızca o zorluk sıfırlanır.
  if (human) {
    const kept = resetPool ? g.usedQuestionIds.filter((id) => difficultyOf(id) !== question.difficulty) : g.usedQuestionIds;
    g.usedQuestionIds = [...kept, question.id];
  }
  const bot = [att, def].find((p) => p?.isBot) ?? null;
  return {
    ...base, question, defenderId: def?.id ?? null,
    seconds: duelSeconds(g, (human ?? att).id), removed: [], used: [],
    botId: human ? bot?.id ?? null : null,
    botResult: human && bot ? botReply(g, bot, question) : null,
    result: null,
  };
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
        game: null,
        screen: 'menu',
        duel: null,
        fx: null,
        realmNotice: null,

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
        setMusicTrack: (musicTrack) => {
          music.setTrack(musicTrack);
          set({ musicTrack });
        },
        goMenu: () => set({ screen: 'menu', fx: null }),
        openLobby: () => set({ screen: 'lobby' }),
        startGame: ({ mode, bannerId, botLevel, length }) => {
          get().setMusicTrack(getBanner(bannerId).track); // sefer, seçilen devletin ezgisiyle başlar
          set({ game: newGameState(mode, bannerId, botLevel, length), screen: 'game', duel: null, fx: null, realmNotice: null });
        },
        resumeGame: () => {
          if (get().game && get().game!.phase !== 'ended') set({ screen: 'game', fx: null });
        },

        pickCapital: (regionId) => {
          const lang = get().lang;
          mutate((g) => {
            if (g.phase !== 'pickCapital' || g.regions[regionId]?.owner !== null) return;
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
          if (!attackableRegions(g, att.id).includes(regionId)) return false;
          if (catapult && !fireCatapult(g, att.id, regionId)) return false;

          const base = {
            attackerId: att.id, regionId, stage: 1, siege: g.regions[regionId].hasFortress,
            fromId: nearestOwnedNeighbor(g, att.id, regionId) ?? regionId,
          };
          const owner = g.players.find((p) => p.id === g.regions[regionId].owner);
          if (!att.isBot || (owner && !owner.isBot)) {
            const duel = openStage(g, base);
            set({ game: g, duel, fx: mkFx(att.isBot ? 'defend' : 'attack', regionId, att.bannerId, base.fromId) });
            return true;
          }

          // Yalnızca botlar: kuşatmanın tüm aşamaları tek seferde çözülür.
          const lang = get().lang;
          for (let stage = 1; ; stage++) {
            const duel = openStage(g, { ...base, stage });
            const a = botReply(g, att, duel.question);
            const d = owner ? botReply(g, owner, duel.question) : null;
            const { fx, continues, gained } = applyResult(g, duel, computeResult(g, duel, a, d), lang);
            if (continues) continue;
            advance(g);
            set({ game: g, fx, ...(gained ? { realmNotice: { playerId: att.id, realmId: gained } } : {}) });
            return true;
          }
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
          set({ game: g, duel: next });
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

        answerDuel: (choice, timeMs) => {
          const { duel, game } = get();
          if (!duel || !game || duel.result) return;
          const human: AnswerResult = { correct: choice === duel.question.correctIndex, timeMs, choice };
          const humanAttacks = !game.players.find((p) => p.id === duel.attackerId)!.isBot;
          const att = humanAttacks ? human : duel.botResult!;
          const def = duel.defenderId ? (humanAttacks ? duel.botResult : human) : null;
          set({ duel: { ...duel, choice, result: computeResult(game, duel, att, def) } });
        },

        closeDuel: () => {
          const { duel, game, lang } = get();
          if (!duel?.result || !game) return;
          const g = structuredClone(game);
          const { fx, continues, gained } = applyResult(g, duel, duel.result, lang);
          const next = continues ? openStage(g, { ...duel, stage: duel.stage + 1 }) : null;
          if (!continues) advance(g);
          set({ game: g, duel: next, fx, ...(gained ? { realmNotice: { playerId: duel.attackerId, realmId: gained } } : {}) });
        },

        botAct: () => {
          const g = get().game;
          if (!g || g.phase !== 'play' || get().duel) return;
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
      version: 4,
      // Devletler ve müzik listesi değişti: eski maç açılamaz, dil ve ses ayarları korunur.
      migrate: (old) => ({ ...(old as Partial<Store>), game: null, duel: null, musicTrack: 0 }) as Store,
      merge: (saved, fresh) => {
        const s = { ...fresh, ...(saved as Partial<Store>) };
        const game = isPlayableGame(s.game) ? s.game : null;
        return { ...s, game, duel: game && isPlayableDuel(s.duel, game) ? s.duel : null };
      },
      partialize: (s) => ({
        lang: s.lang,
        soundOn: s.soundOn,
        sfxVolume: s.sfxVolume,
        musicOn: s.musicOn,
        musicVolume: s.musicVolume,
        musicTrack: s.musicTrack,
        game: s.game,
        duel: s.duel,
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

export const hasSavedGame = (g: GameState | null) => !!g && g.phase !== 'ended';
