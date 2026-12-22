import { tryBattle } from './resolve';
import { GameState } from './types';

export interface OddsRequest {
  state: GameState;
  /** Which of `count` workers this one is. They share the trials between them. */
  index: number;
  count: number;
}

/** Trials to make at most, how many to report at a time, and when to stop with fewer. */
const BATTLES = 100, PART = 5, LONGEST_MS = 10_000;

/** Estimates how a battle will go without holding up the page. Every message is the `Odds` of some more trials. */
self.onmessage = ({ data: { state, index, count } }: MessageEvent<OddsRequest>) => {
  const start = performance.now();
  for (let from = index * PART; from < BATTLES && performance.now() - start < LONGEST_MS; from += count * PART) {
    self.postMessage(tryBattle(state, PART, from));
  }
};
