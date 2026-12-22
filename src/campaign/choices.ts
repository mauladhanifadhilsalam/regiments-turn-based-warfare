import { attackerChance } from './bot';
import { attack, corpsAt, linkBetween, march, mayGiveWay, neighbours, obstacle, other, possibleSupport, Refusal, stand, toAct, waysOut } from './rules';
import { Campaign, Corps } from './types';

/*
 * What a player can choose from, for a screen to show. It asks the rules what
 * they would say to an order, so it can never offer something they refuse.
 */

/** Why the rules refuse an order, or null if they accept it. */
const refusal = (order: () => unknown): string | null => {
  try {
    order();
    return null;
  } catch (e) {
    if (e instanceof Refusal) return e.message;
    throw e;
  }
};

export interface Move {
  to: string;
  /** 'track' is the first of two turns on a track. */
  kind: 'march' | 'force' | 'track' | 'attack';
  /** Why it is not possible right now, or null. */
  refusal: string | null;
}

/** Everywhere a corps could go next, from where it is, for the side whose turn it is. */
export const movesOf = (state: Campaign, corps: Corps): Move[] => {
  if (!corps.at || state.pending || state.result || corps.side !== state.side || (!corps.marches && !corps.canForce)) return [];
  return neighbours(state, corps.at).map(to => {
    const forced = !corps.marches;
    const track = linkBetween(state, corps.at!, to)!.track && corps.halfway !== to;
    const enemy = corpsAt(state, to, other(corps.side)).length > 0;
    return { to, kind: forced ? 'force' : track ? 'track' : enemy ? 'attack' : 'march', refusal: refusal(() => march(state, corps.id, to, forced)) };
  });
};

/** Whether a corps can still be given an order this turn. */
export const canMove = (state: Campaign, corps: Corps) => movesOf(state, corps).some(m => !m.refusal);

/** Corps that could still join an attack on a region, besides those already chosen. */
export const couldJoin = (state: Campaign, region: string, ids: string[]): Corps[] => state.corps.filter(c =>
  c.side === state.side && !ids.includes(c.id) && c.marches > 0 && c.at && linkBetween(state, c.at, region) && !obstacle(state, c, region)
  && refusal(() => attack(state, region, [...ids, c.id])) === null);

export interface Outlook {
  /** The attacker's chance to win if the enemy stands without help. */
  alone: number;
  /** The same if every corps that can comes to help him, or null if none can. */
  helped: number | null;
  helpers: Corps[];
  /** Whether the enemy can fall back instead of fighting. */
  canFallBack: boolean;
}

/** As many of the corps that could help as the roads allow. */
const everyHelper = (state: Campaign): string[] =>
  possibleSupport(state).reduce<string[]>((ids, c) => (refusal(() => stand(state, [...ids, c.id])) ? ids : [...ids, c.id]), []);

/** The attacker's chance to win if the defender stands with these helpers, or the reason why he cannot. */
export const defence = (state: Campaign, helpers: string[]): number | string =>
  refusal(() => stand(state, helpers)) ?? attackerChance(stand(state, helpers));

/** What an attack promises, or the reason why it cannot be ordered. */
export const outlook = (state: Campaign, region: string, ids: string[]): Outlook | string => {
  const no = refusal(() => attack(state, region, ids));
  if (no) return no;
  const attacked = attack(state, region, ids);
  const helpers = everyHelper(attacked);
  return {
    alone: attackerChance(stand(attacked, [])),
    helped: helpers.length ? attackerChance(stand(attacked, helpers)) : null,
    helpers: helpers.map(id => state.corps.find(c => c.id === id)!),
    canFallBack: mayGiveWay(attacked, region, toAct(attacked)) && waysOut(attacked, region, toAct(attacked)).length > 0,
  };
};
