import { endBattle, shareLost } from './battle';
import { playBotTurn } from './bot';
import { GameState } from './types';

/** A battle without a turn limit that bots cannot settle in this many turns is called a draw. */
const LONGEST = 100;

/**
 * Plays a battle to its end with bots on both sides, from wherever it stands.
 * This is the real battle, not an estimate: watching the same two bots play it
 * from the same position ends in exactly the same way.
 */
export const autoResolve = (state: GameState): GameState => {
  while (state.winner === null) {
    state = state.turn > LONGEST ? endBattle(state, { winner: 'draw', ending: 'time' }) : playBotTurn(state);
  }
  return state;
};

/** How a battle went in a number of trials. */
export interface Odds {
  battles: number;
  wins: { 1: number; 2: number };
  draws: number;
  /** Average share of its men that each side lost, from 0 to 1. */
  lost: { 1: number; 2: number };
}

/**
 * Fights the battle several times from where it stands, each time with other
 * dice and other generals. `from` is the number of trials done before, so that
 * a long estimate can be made in parts and added up with `addOdds`.
 */
export const tryBattle = (state: GameState, battles: number, from = 0): Odds => {
  const odds: Odds = { battles, wins: { 1: 0, 2: 0 }, draws: 0, lost: { 1: 0, 2: 0 } };
  for (let i = from; i < from + battles; i++) {
    const seed = (state.seed + (i + 1) * 104729) >>> 0;
    const end = autoResolve({ ...state, seed, rng: seed });
    if (end.winner === 'draw') odds.draws++;
    else odds.wins[end.winner as 1 | 2]++;
    for (const side of [1, 2] as const) odds.lost[side] += shareLost(end, side) / battles;
  }
  return odds;
};

export const addOdds = (a: Odds, b: Odds): Odds => {
  const battles = a.battles + b.battles;
  const lost = (side: 1 | 2) => (a.lost[side] * a.battles + b.lost[side] * b.battles) / battles;
  return { battles, wins: { 1: a.wins[1] + b.wins[1], 2: a.wins[2] + b.wins[2] }, draws: a.draws + b.draws, lost: { 1: lost(1), 2: lost(2) } };
};
