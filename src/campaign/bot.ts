import { BattleResult } from '../game/battle';
import { randomStream } from '../game/rng';
import { Side, UnitType } from '../game/types';
import { applyOrders } from './commands';
import {
  armyLoss, attack, corpsAt, corpsOf, endTurn, finishBattle, giveWay, holds, march, mayGiveWay, neighbours, obstacle, other, possibleSupport, pursuit, roomOnRoad, sizeOf,
  RULES, stand, retreat, suppliedRegions, toAct, waysOut, linkBetween,
} from './rules';
import { FULL_STRENGTH } from './hundredDays';
import { Campaign, Corps, CorpsRegiment, Operation, Participant } from './types';

/*
 * A rule-based commander for either side. It has no rules of its own: it tries
 * out orders with the real ones and gives the one that leads to the best
 * position. It considers one order at a time, or one march of several corps, and
 * for the best of them also what the enemy would do next. It plans no further.
 */

// -- guessing how a battle will go -----------------------------------------------

/**
 * What a regiment at full strength adds to its side in battle, and how much of
 * that is left if it arrives late. Fitted to 2,400 battles between bots with
 * random corps. It names the winner of 9 out of 10, far faster than fighting them.
 */
const WORTH: Record<UnitType, number> = { line_infantry: 1, light_infantry: 0.6, cannon: 0.6, hussars: 0.55, chasseurs: 0.4 };
const LATE = { attacker: 0.67, defender: 0.42 };
const chance = (attack: number, defence: number) => (defence <= 0 ? 1 : 1 / (1 + Math.exp(1.15 - 7.7 * Math.log(attack / defence))));

/**
 * Shares of the men lost, from the same battles: the loser gives way at about
 * the same point every time, and the clearer the victory, the cheaper it is.
 */
const LOST_BY_LOSER = 0.41;
const lostByWinner = (likely: number) => Math.min(0.33, 0.34 * ((1 - likely) / likely) ** 0.145);
/** What of that is lost for good. */
const deadOfLoser = (likely: number, ratio: number) =>
  LOST_BY_LOSER * (1 - RULES.recovered.loser) + (1 - LOST_BY_LOSER) * pursuit(ratio * (1 - lostByWinner(likely)), 1 - LOST_BY_LOSER);
const deadOfWinner = (likely: number) => lostByWinner(likely) * (1 - RULES.recovered.winner);

/** Remembers an answer about a corps. Corps are never changed in place, so it stays true. */
const remembered = (ask: (corps: Corps) => number) => {
  const known = new WeakMap<Corps, number>();
  return (corps: Corps) => {
    let answer = known.get(corps);
    if (answer === undefined) known.set(corps, answer = ask(corps));
    return answer;
  };
};
const sumOf = (men: (r: CorpsRegiment) => number) => remembered(corps => corps.regiments.reduce((sum, r) => sum + WORTH[r.type] * men(r) / FULL_STRENGTH[r.type], 0));
const strength = sumOf(r => r.men);
/** What a corps is worth as part of an army. Stragglers count, but less than men who are there. */
const value = sumOf(r => r.men + 0.7 * r.stragglers);
const valueAtStart = sumOf(r => r.full);

const strengthOf = (state: Campaign, who: Participant[], late: number) =>
  who.reduce((sum, p) => sum + strength(corpsOf(state, p.corps)) * (p.from === who[0].from ? 1 : late), 0);

/** The chance that the attacker wins the battle that is about to be fought. */
export const attackerChance = (state: Campaign): number => {
  const { pending } = state;
  if (pending?.kind !== 'battle') throw new Error('There is no battle to judge.');
  return chance(strengthOf(state, pending.attackers, LATE.attacker), strengthOf(state, pending.defenders, LATE.defender));
};

/** What the campaign would look like after the pending battle if this side won it. */
const suppose = (state: Campaign, winner: Side, likely: number): Campaign => {
  const pending = state.pending as Extract<Campaign['pending'], { kind: 'battle' }>;
  const lost = (side: Side) => (side === winner ? lostByWinner(likely) : LOST_BY_LOSER);
  const regiments = [...pending.attackers, ...pending.defenders].flatMap(p => {
    const corps = corpsOf(state, p.corps);
    return corps.regiments.filter(r => r.men > 0).map(r =>
      ({ ...r, owner: corps.side, left: Math.round(r.men * (1 - lost(corps.side))), fate: 'held' as const }));
  });
  const army = (side: Side) => {
    const own = regiments.filter(r => r.owner === side);
    return { name: '', men: own.reduce((sum, r) => sum + r.men, 0), left: own.reduce((sum, r) => sum + r.left, 0) };
  };
  const result: BattleResult = { winner, ending: 'broke', reason: '', turns: 0, armies: { 1: army(1), 2: army(2) }, regiments };
  return finishBattle(state, result);
};

// -- judging a position ------------------------------------------------------------

/** What a commander cares about, compared with the men and the armies on both sides. */
export interface Character {
  /** The harm that enemy attacks could do next turn. */
  care: number;
  /** The harm that his own attacks could do next turn. */
  hunger: number;
  /** How far the side that has to win still is from its goal. */
  march: number;
  /** How far the corps of the side that has to hold out are from the enemy. */
  gather: number;
}

/** Found by letting about ten characters for each side play each other. These were among the strongest, and make for operations with plenty of fighting. */
const STYLE: Record<'attacks' | 'holds', Character> = {
  attacks: { care: 0.2, hunger: 0.6, march: 10, gather: 0 },
  holds: { care: 1.8, hunger: 2.5, march: 12, gather: 0.2 },
};

/** The commander of a side in a given operation. Everyone is a little different, but the same operation always gets the same two. */
export const characterOf = ({ seed, operation }: Campaign, side: Side): Character => {
  const { next } = randomStream(seed * 31 + side);
  next();
  const style = STYLE[side === operation.holdsOut ? 'holds' : 'attacks'];
  const vary = (n: number) => n * (0.75 + next() * 0.5);
  return { care: vary(style.care), hunger: vary(style.hunger), march: vary(style.march), gather: vary(style.gather) };
};

/** The strongest corps that have room together, given a limit on their regiments. */
const strongest = (corps: Corps[], room: number): Corps[] =>
  corps.length < 2 && !corps.some(c => sizeOf(c) > room) ? corps
    : [...corps].sort((a, b) => strength(b) - strength(a)).filter(c => sizeOf(c) <= room && (room -= sizeOf(c), true));

const distances = new WeakMap<Operation, Map<string, Map<string, number>>>();
/** Marches between two regions by road. */
const distance = (state: Campaign, from: string, to: string): number => {
  let table = distances.get(state.operation);
  if (!table) {
    table = new Map(state.operation.regions.map(({ id }) => {
      const found = new Map([[id, 0]]);
      for (const [at, d] of found) {
        for (const n of neighbours(state, at)) if (!found.has(n) && !linkBetween(state, at, n)!.track) found.set(n, d + 1);
      }
      return [id, found];
    }));
    distances.set(state.operation, table);
  }
  return table.get(from)!.get(to)!;
};

const GOAL = 30;
/** What the foothold is worth on the last turn, and half of it on the first. */
const FOOTHOLD = 24;
/** What an attack is worth that the enemy can still prevent. */
const LATER = 0.4;

/**
 * Whoever loses if nothing happens should take risks, and the other should not.
 * So chances are weighed in terms of winning, not of men: from a position that
 * is not good enough, a gamble is worth more than its average result.
 */
const STAKES = { scale: 12, perTurn: 3 };
const hope = (state: Campaign, side: Side, score: number) => {
  const behind = STAKES.perTurn * (state.turn - 1) * (side === state.operation.holdsOut ? 1 : -1);
  return 1 / (1 + Math.exp(-(score + behind) / STAKES.scale));
};
const scoreOf = (state: Campaign, side: Side, chanceOfWinning: number) => {
  const p = Math.min(1 - 1e-12, Math.max(1e-12, chanceOfWinning));
  const behind = STAKES.perTurn * (state.turn - 1) * (side === state.operation.holdsOut ? 1 : -1);
  return STAKES.scale * Math.log(p / (1 - p)) - behind;
};
/** The value of a battle that is won with a given chance. */
const gamble = (state: Campaign, side: Side, likely: number, won: number, lost: number) =>
  scoreOf(state, side, likely * hope(state, side, won) + (1 - likely) * hope(state, side, lost));

/**
 * How good a position is for a side, as far as this commander can see. The scale
 * is roughly percent of all the men a side has.
 */
export const judge = (state: Campaign, side: Side, character: Character): number => {
  const { operation, result } = state;
  if (result) return (result.winner === side ? 1 : -1) * (result.level === 'decisive' ? 200 : 120);
  const enemy = other(side);
  let score = 0;

  // What is left of the armies. Men are dearer to the smaller side, and dearer still to an army close to breaking.
  const share = new Map<Side, number>();
  for (const who of [side, enemy]) {
    const sign = who === side ? 1 : -1;
    const total = state.corps.filter(c => c.side === who).reduce((sum, c) => sum + valueAtStart(c), 0);
    // An army that has left the campaign is worth nothing, however many men it still has.
    const corps = state.corps.filter(c => c.side === who && (c.at || c.arrives));
    share.set(who, 100 / total);
    score += sign * corps.reduce((sum, c) => sum + value(c), 0) * share.get(who)!;
    for (const army of operation.armies.filter(a => a.side === who)) {
      const start = state.corps.filter(c => c.army === army.id).reduce((sum, c) => sum + valueAtStart(c), 0);
      score -= sign * 0.6 * start * share.get(who)! * Math.min(1, armyLoss(state, army.id) / RULES.armyBreak) ** 2;
    }
    // Men who are cut off melt away.
    const supplied = suppliedRegions(state, who);
    for (const c of corps) if (c.at && !supplied.has(c.at)) score -= sign * 0.2 * value(c) * share.get(who)!;
  }

  /** What it is worth to a side to take a region, apart from the men who are lost there. */
  const late = (1 + state.turn / operation.turns.length) / 2;
  const prize = (id: string, who: Side) => (id === operation.sides[who].goal ? GOAL : id === operation.foothold ? FOOTHOLD * late : 1);

  /** Whether a corps can do nothing in its next turn: it is worn out by a forced march, or does not know of the war yet. */
  const idle = (c: Corps) => c.tired || (c.surprisedUntil ?? 0) > state.turn + (c.side === state.side ? 1 : 0) || (c.side !== state.side && !c.marches);

  /** What an army could send from one region into another. */
  const fromNextDoor = (army: string, from: string, to: string) => {
    const link = linkBetween(state, from, to)!;
    return strongest(state.corps.filter(c => c.at === from && c.army === army && !idle(c) && (!link.track || c.halfway === to)), RULES.roadCapacity)
      .reduce((sum, c) => sum + strength(c), 0);
  };
  /** The most that attacks on one side's regions could bring the other. */
  const prospects = (attacker: Side): number => {
    const defender = other(attacker);
    const armies = operation.armies.filter(a => a.side === attacker).map(a => a.id);
    const gains = operation.regions.filter(r => state.control[r.id] === defender).map(({ id }) => {
      const around = neighbours(state, id);
      const there = corpsAt(state, id, defender);
      return Math.max(...armies.map(army => {
        const groups = around.map(n => fromNextDoor(army, n, id)).sort((a, b) => b - a);
        if (!groups[0]) return 0;
        if (!there.length) return prize(id, attacker);
        const help = around.reduce((sum, n) => sum + fromNextDoor(there[0].army, n, id), 0);
        const force = groups[0] + LATE.attacker * groups.slice(1).reduce((sum, s) => sum + s, 0);
        const likely = chance(force, there.reduce((sum, c) => sum + strength(c), 0) + LATE.defender * help);
        const men = there.reduce((sum, c) => sum + value(c), 0) * share.get(defender)!;
        const sent = groups.reduce((sum, g) => sum + g, 0);
        const cost = sent * share.get(attacker)!;
        const ratio = sent / (there.reduce((sum, c) => sum + strength(c), 0) + help);
        const trapped = !waysOut(state, id, defender).length;
        const won = men * (trapped ? 1 : deadOfLoser(likely, ratio)) - cost * deadOfWinner(likely) + prize(id, attacker);
        const lost = men * deadOfWinner(1 - likely) - cost * deadOfLoser(1 - likely, 1 / ratio);
        return Math.max(0, likely * won + (1 - likely) * lost);
      }));
    }).sort((a, b) => b - a);
    // An army cannot attack everywhere at once.
    return gains.reduce((sum, g, i) => sum + g * 0.4 ** i, 0);
  };
  // An attack that comes before the other side can react counts for more than one that comes after.
  const soon = (who: Side) => (state.side === who ? LATER : 1);
  score += character.hunger * soon(side) * prospects(side) - character.care * soon(enemy) * prospects(enemy);

  // The side that has to win must get on with it. The other gathers in front of it.
  const attacker = other(operation.holdsOut);
  const { goal } = operation.sides[attacker];
  const leading = state.corps.filter(c => c.side === attacker && c.at);
  if (leading.length) {
    // A forced march only borrows a march from the next turn.
    const ahead = leading.map(c => ({ at: c.at!, to: distance(state, c.at!, goal) + (idle(c) ? 1 : 0), men: value(c) })).sort((a, b) => a.to - b.to);
    const men = ahead.reduce((sum, c) => sum + c.men, 0);
    const mean = ahead.reduce((sum, c) => sum + c.to * c.men, 0) / Math.max(men, 0.1);
    score += (side === attacker ? -1 : 1) * character.march * 2 * late * mean;
    if (holds(state, attacker, operation.foothold)) score += (side === attacker ? 1 : -1) * FOOTHOLD * late;
    const holders = state.corps.filter(c => c.side === operation.holdsOut && c.at);
    const gathering = holders.reduce((sum, c) => sum + value(c) * Math.min(...ahead.map(a => distance(state, c.at!, a.at))), 0);
    score += (side === attacker ? 1 : -1) * character.gather * gathering;
  }
  // Ground, for what it is worth.
  score += operation.regions.reduce((sum, r) => sum + (state.control[r.id] === side ? 0.5 : -0.5), 0);
  return score;
};

// -- choosing an order -----------------------------------------------------------------

/** The corps that can reach a region, grouped by the road they take, with no more on a road than it can hold. The strongest group and the strongest corps come first. */
const byRoad = (state: Campaign, around: Corps[], region: string): Corps[][] => {
  const roads = new Map([...new Set(around.map(c => c.at!))].map(from =>
    [from, strongest(around.filter(c => c.at === from), roomOnRoad(state, around[0].side, from, region))]));
  const total = (list: Corps[]) => list.reduce((sum, c) => sum + strength(c), 0);
  return [...roads.values()].filter(g => g.length).sort((a, b) => total(b) - total(a));
};

/** One or more orders, and the campaign after them. */
interface Plan {
  orders: string[];
  after: Campaign;
}

/** Every way a side could answer what it has been asked, with the campaign after it. */
const answers = (state: Campaign): [string, Campaign][] => {
  const { pending } = state;
  if (pending?.kind === 'retreat') return pending.options.map(to => [`retreat ${to}`, retreat(state, to)]);
  if (pending?.kind !== 'attack') return [];
  const side = other(pending.attacker);
  const out = (mayGiveWay(state, pending.region, side) ? waysOut(state, pending.region, side) : []).map((to): [string, Campaign] => [`yield ${to}`, giveWay(state, to)]);
  const help = byRoad(state, possibleSupport(state), pending.region).flat().sort((a, b) => strength(b) - strength(a)).map(c => c.id);
  const groups = [[], ...help.map(h => [h]), ...(help.length > 1 ? [help.slice(0, 2)] : []), ...(help.length > 2 ? [help] : [])];
  return [...out, ...groups.map((g): [string, Campaign] => [['stand', ...g].join(' '), stand(state, g)])];
};

/** What a position is worth to a side once all open questions are answered as well as possible. */
const worth = (state: Campaign, side: Side, character: Character): number => {
  const { pending, result } = state;
  if (result || !pending) return judge(state, side, character);
  if (pending.kind === 'battle') {
    const likely = attackerChance(state);
    return gamble(state, side, likely, worth(suppose(state, pending.attacker, likely), side, character),
      worth(suppose(state, other(pending.attacker), 1 - likely), side, character));
  }
  const values = answers(state).map(([, after]) => worth(after, side, character));
  return toAct(state) === side ? Math.max(...values) : Math.min(...values);
};

/** Below this chance no commander sends his men into an attack. */
const HOPELESS = 0.1;
/** Whether the defender only has to stand and fight to beat an attack. */
const isHopeless = (state: Campaign) => state.pending?.kind === 'attack'
  && answers(state).some(([, after]) => after.pending?.kind === 'battle' && attackerChance(after) < HOPELESS);

/** The marches and attacks a side could order now. */
const options = (state: Campaign): [string, Campaign][] => {
  const { side } = state;
  const found: [string, Campaign][] = [];
  const attackers = new Map<string, Corps[]>();
  for (const c of state.corps) {
    if (c.side !== side || !c.at) continue;
    const mayForce = !c.marches && c.canForce;
    if (!c.marches && !mayForce) continue;
    for (const to of neighbours(state, c.at)) {
      const occupied = corpsAt(state, to, other(side)).length > 0;
      const track = linkBetween(state, c.at, to)!.track && c.halfway !== to;
      if (occupied && !track) {
        if (c.marches && !obstacle(state, c, to)) attackers.set(to, [...(attackers.get(to) ?? []), c]);
      } else if (c.marches ? track || !obstacle(state, c, to) : !track && !occupied && !obstacle(state, c, to)) {
        found.push([`${c.marches ? 'march' : 'force'} ${c.id} ${to}`, march(state, c.id, to, !c.marches)]);
      }
    }
  }
  for (const [region, around] of attackers) {
    // The strongest road goes first, because its corps start on the field.
    const forces = state.operation.armies.flatMap(({ id }) => {
      const groups = byRoad(state, around.filter(c => c.army === id), region);
      // Corps from several roads together: road by road, because the first one starts on the field.
      let room = RULES.regionCapacity;
      const together = groups.flat().filter(c => sizeOf(c) <= room && (room -= sizeOf(c), true));
      return [together, ...groups, ...groups.flat().map(c => [c])];
    }).filter(g => g.length).map(g => g.map(c => c.id));
    for (const force of new Map(forces.map(f => [f.join(' '), f])).values()) {
      const after = attack(state, region, force);
      if (!isHopeless(after)) found.push([`attack ${region} ${force.join(' ')}`, after]);
    }
  }
  return found;
};

/** Everything that can still march goes towards one region, the nearest corps first. */
const advance = (state: Campaign, goal: string): Plan | null => {
  const orders: string[] = [];
  let after = state;
  const marchers = state.corps.filter(c => c.side === state.side && c.at && c.marches > 0 && c.at !== goal)
    .sort((a, b) => distance(state, a.at!, goal) - distance(state, b.at!, goal) || strength(b) - strength(a));
  for (const { id } of marchers) {
    for (let c = corpsOf(after, id); c.marches > 0 && c.at !== goal; c = corpsOf(after, id)) {
      const from = c.at!, now = after;
      const to = neighbours(now, from).find(n => !linkBetween(now, from, n)!.track && distance(now, n, goal) < distance(now, from, goal)
        && !corpsAt(now, n, other(c.side)).length && !obstacle(now, c, n));
      if (!to) break;
      orders.push(`march ${id} ${to}`);
      after = march(now, id, to, false);
    }
  }
  return orders.length ? { orders, after } : null;
};

/** What the side to act could do next: one order, or a march of several corps together. */
const plans = (state: Campaign): Plan[] => {
  if (state.pending) return answers(state).map(([order, after]) => ({ orders: [order], after }));
  return [
    ...options(state).map(([order, after]) => ({ orders: [order], after })),
    ...state.operation.regions.map(r => advance(state, r.id)).filter(p => p !== null),
  ];
};

/** So many plans get a second look, at what the enemy would do next: the best attacks and the best other orders at first sight. */
const CLOSER_LOOK = 3;

/** The march of everyone who can still move that improves a position most. */
const followUp = (state: Campaign, side: Side, character: Character): Campaign => {
  let best = { after: state, score: judge(state, side, character) };
  for (const { id } of state.operation.regions) {
    const plan = advance(state, id);
    const score = plan ? judge(plan.after, side, character) : -Infinity;
    if (score > best.score) best = { after: plan!.after, score };
  }
  return best.after;
};

/** What a position is worth to a side after it has moved up everyone else and the enemy has given his best answer. */
const worthAfterReply = (state: Campaign, side: Side, character: Character): number => {
  const { pending, result } = state;
  if (result) return judge(state, side, character);
  if (pending?.kind === 'battle') {
    const likely = attackerChance(state);
    return gamble(state, side, likely, worthAfterReply(suppose(state, pending.attacker, likely), side, character),
      worthAfterReply(suppose(state, other(pending.attacker), 1 - likely), side, character));
  }
  if (pending) {
    const best = answers(state).map(([, after]) => ({ after, score: worth(after, toAct(state), character) })).sort((a, b) => b.score - a.score)[0];
    return worthAfterReply(best.after, side, character);
  }
  if (state.side === side) state = followUp(state, side, character);
  const theirs = state.side === side ? endTurn(state) : state;
  if (theirs.result) return judge(theirs, side, character);
  const enemy = other(side);
  let best = { after: theirs, score: judge(theirs, enemy, character) };
  for (const { after } of plans(theirs)) {
    const score = worth(after, enemy, character);
    if (score > best.score) best = { after, score };
  }
  return worth(best.after, side, character);
};

/**
 * Up to this many points a commander adds to a plan because he happens to like
 * it. Without it, every operation would be played in nearly the same way. The
 * same operation still gives him the same whims.
 */
export const WHIM = { points: 2 };
const whim = (state: Campaign, orders: string[]) => {
  // A forced march always has a price, so it takes a better reason than a whim.
  if (orders[0].startsWith('force')) return 0;
  let mark = state.seed * 31 + state.dispatches.length;
  for (const letter of orders.join()) mark = (mark * 33 + letter.charCodeAt(0)) >>> 0;
  return randomStream(mark).next() * WHIM.points;
};

/** Every plan with its score, best first. Doing nothing wins a tie. */
export const weigh = (state: Campaign, character = characterOf(state, toAct(state)), closer = CLOSER_LOOK): { orders: string[]; score: number }[] => {
  const side = toAct(state);
  const known = new Set<string>();
  const all = plans(state).filter(p => !known.has(p.orders.join()) && known.add(p.orders.join()))
    .map(p => ({ ...p, score: worth(p.after, side, character) }));
  if (!state.pending) all.push({ orders: ['end'], after: state, score: judge(state, side, character) + 0.05 });
  all.sort((a, b) => b.score - a.score);
  if (closer < 2) return all;
  // At first sight an attack often looks worse than it is, so some of them always get a second look.
  const isAttack = (p: Plan) => p.after.pending !== null;
  const near = state.pending ? all.slice(0, closer) : [
    ...all.filter(isAttack).slice(0, closer), ...all.filter(p => !isAttack(p) && p.orders[0] !== 'end').slice(0, closer), all.find(p => p.orders[0] === 'end')!];
  // After any other order the rest can still march, but "end" means that nobody does.
  return near.map(p => ({ ...p, score: p.orders[0] === 'end' ? worthAfterReply(endTurn(state), side, character) + 0.05 : worthAfterReply(p.after, side, character) }))
    .map(p => ({ ...p, score: p.score + whim(state, p.orders) }))
    .sort((a, b) => b.score - a.score);
};

/**
 * Gives orders for the side that has to act, one at a time, until it is the other
 * side's turn to speak. Pass the campaign back in after each order.
 */
export function* giveOrders(state: Campaign, character?: Character, closer?: number): Generator<string, void, Campaign> {
  const side = toAct(state);
  while (!state.result && toAct(state) === side) {
    const orders = state.pending?.kind === 'battle' ? ['auto'] : weigh(state, character, closer)[0].orders;
    for (const order of orders) state = yield order;
    if (orders[0] === 'end') return;
  }
}

/** Plays an operation to its end with bots on both sides. */
export const playOut = (state: Campaign, each?: (order: string, state: Campaign) => void, styles?: { [side in Side]: { character?: Character; closer?: number } }): Campaign => {
  while (!state.result) {
    const style = styles?.[toAct(state)];
    const speaker = giveOrders(state, style?.character, style?.closer);
    for (let step = speaker.next(); step.done !== true; step = speaker.next(state)) {
      const answer = applyOrders(state, step.value);
      if (answer.error) throw new Error(`The bot was refused "${step.value}": ${answer.error}`);
      state = answer.state;
      each?.(step.value, state);
    }
  }
  return state;
};
