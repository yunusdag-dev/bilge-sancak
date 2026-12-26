import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  AnswerResult, Difficulty, DuelOutcome, DuelResult, DuelState, FxEvent, GameMode, GameState, Lang, Player,
} from '../types';
import { BANNERS, getBanner } from '../data/banners';
import { REGION_MAP } from '../data/regions';
import { pickQuestion } from '../data/questions';
import {
  CAPITAL_SHIELDS, FORTRESS_COST, INCOME_PER_REGION, JOKERS_PER_PLAYER, MAX_ROUNDS, REWARDS, START_GOLD, speedBonus, streakMultiplier,
} from '../utils/rules';
import { attackableRegions, botAnswer, chooseBotAction, chooseBotCapital } from '../utils/botAI';
import { outcomeKey, t } from '../utils/i18n';
import { applyAudioSettings } from '../utils/sound';
import { music } from '../utils/music';

type Screen = 'menu' | 'game';

interface Store {
  lang: Lang;
  soundOn: boolean; // SFX açık/kapalı
  sfxVolume: number; // 0..1
  musicOn: boolean; // Orta Çağ müziği açık/kapalı
  musicVolume: number; // 0..1
  musicTrack: number; // 0: Han & Parşömen, 1: Sefer Yürüyüşü
  game: GameState | null;
  screen: Screen;
  duel: DuelState | null;
  fx: FxEvent | null;

  setLang: (l: Lang) => void;
  toggleSound: () => void;
  setSfxVolume: (v: number) => void;
  toggleMusic: () => void;
  setMusicVolume: (v: number) => void;
  setMusicTrack: (idx: number) => void;
  goMenu: () => void;
  startGame: (cfg: { mode: GameMode; bannerId: string; botLevel: Difficulty }) => void;
  resumeGame: () => void;
  pickCapital: (regionId: string) => void;
  buildFortress: (regionId: string) => boolean;
  passTurn: () => void;
  beginAttack: (regionId: string) => boolean;
  useJoker: () => boolean;
  answerDuel: (choice: number | null, timeMs: number) => void;
  closeDuel: () => void;
  botAct: () => void;
  clearFx: () => void;
}

let fxCounter = 1;
const mkFx = (kind: FxEvent['kind'], regionId: string, bannerId?: string, fromId?: string): FxEvent => ({
  id: fxCounter++, kind, regionId, bannerId, fromId,
});

export const regionCount = (g: GameState, pid: string) =>
  Object.values(g.regions).filter((r) => r.owner === pid).length;

export const scoreOf = (g: GameState, p: Player) => {
  const rs = Object.values(g.regions).filter((r) => r.owner === p.id);
  return rs.length * 10 + rs.reduce((a, r) => a + r.shields, 0) + Math.floor(p.gold / 100);
};

export function nearestOwnedNeighbor(g: GameState, pid: string, regionId: string): string | null {
  const target = REGION_MAP[regionId];
  if (!target) return null;
  const own = target.neighbors.filter((n) => g.regions[n]?.owner === pid);
  if (!own.length) return null;
  own.sort((a, b) =>
    Math.hypot(REGION_MAP[a].cx - target.cx, REGION_MAP[a].cy - target.cy) -
    Math.hypot(REGION_MAP[b].cx - target.cx, REGION_MAP[b].cy - target.cy));
  return own[0];
}

const pName = (lang: Lang, p: Player | undefined | null) => (p ? getBanner(p.bannerId).name[lang] : t(lang, 'neutral'));
const rName = (lang: Lang, id: string) => REGION_MAP[id]?.name[lang] ?? id;
const pushLog = (g: GameState, line: string) => {
  g.log = [line, ...g.log].slice(0, 30);
};

function finish(g: GameState) {
  g.phase = 'ended';
  const human = g.players.find((p) => !p.isBot)!;
  const alive = g.players.filter((p) => p.alive);
  const ranked = [...alive].sort((a, b) => scoreOf(g, b) - scoreOf(g, a));
  g.winnerId = human.alive && alive.length > 1 ? ranked[0].id : alive.length === 1 ? alive[0].id : ranked[0]?.id ?? null;
}

function advance(g: GameState) {
  if (g.phase === 'ended') return;
  const human = g.players.find((p) => !p.isBot)!;
  if (!human.alive || g.players.filter((p) => p.alive).length <= 1) return finish(g);
  let idx = g.currentPlayer;
  do {
    idx = (idx + 1) % g.players.length;
    if (idx === 0) g.round++;
  } while (!g.players[idx].alive);
  if (g.round > g.maxRounds) return finish(g);
  g.currentPlayer = idx;
  const p = g.players[idx];
  p.gold += regionCount(g, p.id) * INCOME_PER_REGION;
}

function pickDifficulty(g: GameState, regionId: string): Difficulty {
  const r = g.regions[regionId];
  const w = r.isCapital || r.hasFortress ? { easy: 0.15, medium: 0.4, hard: 0.45 } : { easy: 0.5, medium: 0.38, hard: 0.12 };
  const x = Math.random();
  return x < w.easy ? 'easy' : x < w.easy + w.medium ? 'medium' : 'hard';
}

function computeResult(
  g: GameState, duel: DuelState, att: AnswerResult, def: AnswerResult | null,
): DuelResult {
  const q = duel.question;
  const attackerWins = att.correct && (!def || !def.correct || att.timeMs < def.timeMs);
  const gold: Record<string, number> = {};
  let streakBonus = 0;

  const award = (pid: string | null, r: AnswerResult | null) => {
    if (!pid || !r?.correct) return;
    const p = g.players.find((x) => x.id === pid);
    const nextStreak = (p?.streak ?? 0) + 1;
    const mult = streakMultiplier(nextStreak);
    const base = REWARDS[q.difficulty] + speedBonus(q.difficulty, r.timeMs);
    const total = Math.round((base * mult) / 5) * 5;
    gold[pid] = total;
    if (pid === 'p0' && mult > 1) streakBonus = total - base;
  };
  award(duel.attackerId, att);
  award(duel.defenderId, def);

  const reg = g.regions[duel.regionId];
  let outcome: DuelOutcome;
  if (!attackerWins) outcome = duel.defenderId ? 'repelled' : 'failed';
  else if (reg.shields > 1) outcome = reg.hasFortress ? 'fortressBroken' : 'shieldDown';
  else outcome = reg.isCapital && duel.defenderId ? 'capitalFell' : 'captured';
  return { outcome, attackerWins, gold, streakBonus };
}

function applyResult(g: GameState, duel: DuelState, res: DuelResult, lang: Lang) {
  const reg = g.regions[duel.regionId];
  const att = g.players.find((p) => p.id === duel.attackerId)!;
  const def = g.players.find((p) => p.id === duel.defenderId) ?? null;

  for (const [pid, amt] of Object.entries(res.gold)) {
    const p = g.players.find((x) => x.id === pid)!;
    p.gold += amt;
    p.streak = (p.streak ?? 0) + 1;
  }
  if (!res.gold[att.id]) att.streak = 0;
  if (def && !res.gold[def.id]) def.streak = 0;

  let fx: FxEvent;
  const rn = rName(lang, duel.regionId);
  switch (res.outcome) {
    case 'fortressBroken':
    case 'shieldDown':
      reg.shields -= 1;
      reg.hasFortress = false;
      fx = mkFx('breach', duel.regionId, att.bannerId, duel.fromId);
      break;
    case 'captured':
    case 'capitalFell': {
      reg.owner = att.id;
      reg.shields = 1;
      reg.hasFortress = false;
      reg.isCapital = false;
      att.conquests = (att.conquests ?? 0) + 1;
      fx = mkFx(res.outcome === 'capitalFell' ? 'capital' : 'capture', duel.regionId, att.bannerId, duel.fromId);
      if (res.outcome === 'capitalFell' && def) {
        def.alive = false;
        for (const r of Object.values(g.regions)) {
          if (r.owner === def.id) Object.assign(r, { owner: null, shields: 1, hasFortress: false, isCapital: false });
        }
        pushLog(g, t(lang, 'log_elim', { d: pName(lang, def) }));
      }
      break;
    }
    default:
      fx = mkFx('repel', duel.regionId, def?.bannerId ?? att.bannerId, duel.fromId);
  }
  pushLog(g, res.attackerWins
    ? t(lang, 'log_attackWin', { a: pName(lang, att), r: rn, o: t(lang, outcomeKey(res.outcome)) })
    : t(lang, 'log_attackFail', { a: pName(lang, att), r: rn }));
  advance(g);
  return fx;
}

function newGameState(mode: GameMode, bannerId: string, botLevel: Difficulty): GameState {
  const others = BANNERS.filter((b) => b.id !== bannerId).sort(() => Math.random() - 0.5);
  const botCount = mode === '1v1' ? 1 : 2;
  const mk = (id: string, banner: string, isBot: boolean): Player => ({
    id, bannerId: banner, isBot, botLevel: isBot ? botLevel : undefined, gold: START_GOLD,
    alive: true, capitalId: null, jokers: JOKERS_PER_PLAYER, streak: 0, conquests: 0,
  });
  const players = [mk('p0', bannerId, false), ...others.slice(0, botCount).map((b, i) => mk(`p${i + 1}`, b.id, true))];
  const regions = Object.fromEntries(
    Object.keys(REGION_MAP).map((id) => [id, { owner: null, shields: 1, hasFortress: false, isCapital: false }]),
  );
  return {
    mode, players, regions, currentPlayer: 0, round: 1, maxRounds: MAX_ROUNDS,
    phase: 'pickCapital', winnerId: null, usedQuestionIds: [], log: [],
  };
}

function setCapital(g: GameState, pid: string, regionId: string, lang: Lang) {
  const p = g.players.find((x) => x.id === pid)!;
  Object.assign(g.regions[regionId], { owner: pid, shields: CAPITAL_SHIELDS, isCapital: true, hasFortress: false });
  p.capitalId = regionId;
  pushLog(g, t(lang, 'log_capital', { a: pName(lang, p), r: rName(lang, regionId) }));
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
        goMenu: () => set({ screen: 'menu', duel: null, fx: null }),
        startGame: ({ mode, bannerId, botLevel }) =>
          set({ game: newGameState(mode, bannerId, botLevel), screen: 'game', duel: null, fx: null }),
        resumeGame: () => {
          if (get().game && get().game!.phase !== 'ended') set({ screen: 'game', duel: null, fx: null });
        },

        pickCapital: (regionId) => {
          const lang = get().lang;
          mutate((g) => {
            if (g.phase !== 'pickCapital' || g.regions[regionId]?.owner !== null) return;
            setCapital(g, 'p0', regionId, lang);
            for (const bot of g.players.filter((p) => p.isBot)) setCapital(g, bot.id, chooseBotCapital(g), lang);
            g.phase = 'play';
            g.currentPlayer = 0;
            return mkFx('capture', regionId, g.players[0].bannerId);
          });
        },

        buildFortress: (regionId) => {
          const g0 = get().game;
          if (!g0 || g0.phase !== 'play') return false;
          const p0 = g0.players[g0.currentPlayer];
          const r0 = g0.regions[regionId];
          if (!r0 || r0.owner !== p0.id || r0.hasFortress || p0.gold < FORTRESS_COST) return false;
          const lang = get().lang;
          mutate((g) => {
            const p = g.players[g.currentPlayer];
            const r = g.regions[regionId];
            p.gold -= FORTRESS_COST;
            r.shields += 1;
            r.hasFortress = true;
            pushLog(g, t(lang, 'log_build', { a: pName(lang, p), r: rName(lang, regionId) }));
            const fx = mkFx('build', regionId, p.bannerId);
            advance(g);
            return fx;
          });
          return true;
        },

        passTurn: () => {
          const lang = get().lang;
          mutate((g) => {
            pushLog(g, t(lang, 'log_pass', { a: pName(lang, g.players[g.currentPlayer]) }));
            advance(g);
          });
        },

        beginAttack: (regionId) => {
          const g0 = get().game;
          if (!g0 || g0.phase !== 'play' || get().duel) return false;
          const att = g0.players[g0.currentPlayer];
          if (!attackableRegions(g0, att.id).includes(regionId)) return false;

          const defId = g0.regions[regionId].owner;
          const { question, resetPool } = pickQuestion(pickDifficulty(g0, regionId), g0.usedQuestionIds);
          const fromId = nearestOwnedNeighbor(g0, att.id, regionId) ?? att.capitalId ?? regionId;
          const defender = g0.players.find((p) => p.id === defId) ?? null;
          const humanAttacks = !att.isBot;
          const humanDefends = !!defender && !defender.isBot;
          const humanInvolved = humanAttacks || humanDefends;
          const bot = att.isBot ? att : defender && defender.isBot ? defender : null;

          const used = resetPool ? [question.id] : [...g0.usedQuestionIds, question.id];
          const duel: DuelState = {
            attackerId: att.id, defenderId: defId, regionId, fromId, question,
            botId: humanInvolved ? bot?.id ?? null : null,
            botResult: humanInvolved && bot ? botAnswer(bot.botLevel ?? 'medium', question) : null,
            result: null,
          };

          if (humanInvolved) {
            mutate((g) => { g.usedQuestionIds = used; });
            set({ duel, fx: mkFx(humanDefends ? 'defend' : 'attack', regionId, att.bannerId, fromId) });
            return true;
          }
          const lang = get().lang;
          mutate((g) => {
            g.usedQuestionIds = used;
            const a = botAnswer(att.botLevel ?? 'medium', question);
            const d = defender ? botAnswer(defender.botLevel ?? 'medium', question) : null;
            const res = computeResult(g, duel, a, d);
            return applyResult(g, duel, res, lang);
          });
          return true;
        },

        useJoker: () => {
          const g0 = get().game;
          const me = g0?.players.find((p) => !p.isBot);
          if (!g0 || !me || me.jokers <= 0) return false;
          mutate((g) => { g.players.find((p) => !p.isBot)!.jokers -= 1; });
          return true;
        },

        answerDuel: (choice, timeMs) => {
          const { duel, game } = get();
          if (!duel || !game || duel.result) return;
          const human: AnswerResult = { correct: choice === duel.question.correctIndex, timeMs, choice };
          const humanIsAttacker = game.players.find((p) => p.id === duel.attackerId)!.isBot === false;
          const att = humanIsAttacker ? human : duel.botResult!;
          const def = duel.defenderId ? (humanIsAttacker ? duel.botResult : human) : null;
          set({ duel: { ...duel, result: computeResult(game, duel, att, def) } });
        },

        closeDuel: () => {
          const { duel } = get();
          if (!duel?.result) return;
          const lang = get().lang;
          set({ duel: null });
          mutate((g) => applyResult(g, duel, duel.result!, lang));
        },

        botAct: () => {
          const g = get().game;
          if (!g || g.phase !== 'play' || get().duel) return;
          const bot = g.players[g.currentPlayer];
          if (!bot.isBot) return;
          const act = chooseBotAction(g, bot);
          if (act.type === 'build') get().buildFortress(act.regionId);
          else if (act.type === 'attack') get().beginAttack(act.regionId);
          else get().passTurn();
        },

        clearFx: () => set({ fx: null }),
      };
    },
    {
      name: 'bilge-sancak-save',
      version: 2,
      migrate: () => ({ lang: 'tr' as Lang, soundOn: true, sfxVolume: 0.85, musicOn: true, musicVolume: 0.45, musicTrack: 0, game: null as GameState | null }),
      partialize: (s) => ({
        lang: s.lang,
        soundOn: s.soundOn,
        sfxVolume: s.sfxVolume,
        musicOn: s.musicOn,
        musicVolume: s.musicVolume,
        musicTrack: s.musicTrack,
        game: s.game,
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
