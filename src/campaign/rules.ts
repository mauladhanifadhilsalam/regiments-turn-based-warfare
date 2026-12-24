import { BattleResult, BattleSetup, createBattle } from '../game/battle';
import { randomStream } from '../game/rng';
import { BattleTerms, Point, Reserve, Side } from '../game/types';
import { approach, CENTER, deploy, drawGround, gate, muster, opposite } from './field';
import { HUNDRED_DAYS, orderOfBattle, START_CONTROL } from './hundredDays';
import { Campaign, Corps, CorpsRegiment, Link, Operation, Participant, Pending, Region } from './types';

/** The numbers of the campaign, all in one place so that they can be tuned. */
export const RULES = {
  /** Regiments of one side that can use the same link in a turn: two full corps. */
  roadCapacity: 16,
  /** Regiments of one side that can live in a region: three full corps. More can crowd together only after a retreat. */
  regionCapacity: 24,
  /** Regiments of one side that start on the battlefield. The rest are in reserve. */
  deployed: 13,
  /** Battle turn on which regiments come on that did not fit on the field. */
  overflowArrives: 2,
  /** Battle turn on which corps from neighbouring regions come on. */
  supportArrives: 4,
  /** Turns the attacker has to win a battle, and how long he has to hold the objective. */
  battleTurns: 10,
  holdTurns: 3,
  /** An army gives way in battle once it has lost this share of its men, and in the campaign once it has lost it for good. */
  battleBreak: 0.4,
  armyBreak: 0.35,
  /** Share of the men lost in battle who come back later. */
  recovered: { winner: 0.6, loser: 0.2 },
  /**
   * The beaten side leaves prisoners behind: this share of its last men for each
   * time the winner outnumbers it. Without it, a corps could attack an army ten
   * times its size, cost it more men than it has itself, and walk away.
   */
  pursuit: { share: 0.1, atMost: 0.5 },
  /** Share of the men who fall behind on a forced march, when giving way to an attack, and each turn without supply. */
  forcedMarch: 0.1,
  givingWay: 0.1,
  noSupply: 0.1,
  /** A corps with less than this share of its men is dispersed. */
  dispersed: 0.25,
};

/** The share of a beaten side's last men that a winner with this many men takes prisoner. */
export const pursuit = (winner: number, loser: number) => Math.min(RULES.pursuit.atMost, RULES.pursuit.share * winner / Math.max(1, loser));

/** Thrown when an order is not possible. The message says why. */
export class Refusal extends Error {}
const refuse = (why: string): never => { throw new Refusal(why); };

export const other = (side: Side): Side => (side === 1 ? 2 : 1);
export const listed = (items: string[], word = 'and') =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} ${word} ${items[items.length - 1]}`;

// -- looking things up ---------------------------------------------------------

export const regionOf = (state: Campaign, id: string): Region => state.operation.regions.find(r => r.id === id)!;
export const corpsOf = (state: Campaign, id: string): Corps => state.corps.find(c => c.id === id)!;
export const corpsAt = (state: Campaign, region: string, side?: Side) =>
  state.corps.filter(c => c.at === region && (!side || c.side === side));
export const sideName = (state: Campaign, side: Side) => state.operation.sides[side].name;
/** The name as it stands in the middle of a sentence: "the French". */
export const nameOf = (state: Campaign, side: Side) => sideName(state, side).replace(/^The /, 'the ');
export const turnName = (state: Campaign) => state.operation.turns[state.turn - 1];

const networks = new WeakMap<Operation, Map<string, Map<string, Link>>>();
/** For every region, the regions next to it and the links that lead there. Worked out once, because a bot asks all the time. */
const linksFrom = ({ operation }: Campaign, region: string): Map<string, Link> => {
  let network = networks.get(operation);
  if (!network) {
    network = new Map(operation.regions.map(({ id }) => [id, new Map(operation.links.filter(l => l.between.includes(id))
      .map(l => [l.between.find(r => r !== id)!, l]))]));
    networks.set(operation, network);
  }
  return network.get(region)!;
};
export const linkBetween = (state: Campaign, a: string, b: string): Link | undefined => linksFrom(state, a).get(b);
/** Regions next to a region, by road or track. */
export const neighbours = (state: Campaign, region: string): string[] => [...linksFrom(state, region).keys()];

/** The regiments of a corps that still have men. */
export const sizeOf = (corps: Corps) => corps.regiments.filter(r => r.men > 0).length;
export const menReady = (corps: Corps) => corps.regiments.reduce((sum, r) => sum + r.men, 0);
export const stragglersOf = (corps: Corps) => corps.regiments.reduce((sum, r) => sum + r.stragglers, 0);
export const menAtStart = (corps: Corps) => corps.regiments.reduce((sum, r) => sum + r.full, 0);

/** The share of its men that an army has lost for good. */
export const armyLoss = (state: Campaign, army: string) => {
  const all = state.corps.filter(c => c.army === army);
  const full = all.reduce((sum, c) => sum + menAtStart(c), 0);
  return 1 - all.reduce((sum, c) => sum + menReady(c) + stragglersOf(c), 0) / full;
};
export const isArmyBroken = (state: Campaign, army: string) => armyLoss(state, army) >= RULES.armyBreak;

/** The regions that can be supplied from a depot, by road and through friendly ground. */
export const suppliedRegions = (state: Campaign, side: Side): Set<string> => {
  const reached = new Set(state.operation.regions.filter(r => r.depot === side && state.control[r.id] === side).map(r => r.id));
  for (const from of reached) {
    for (const [to, { track }] of linksFrom(state, from)) {
      if (!track && state.control[to] === side) reached.add(to); // a Set also visits what is added on the way
    }
  }
  return reached;
};

/** Whether a side holds a region with at least one corps, and can supply it. */
export const holds = (state: Campaign, side: Side, region: string) =>
  state.control[region] === side && corpsAt(state, region, side).length > 0 && suppliedRegions(state, side).has(region);

/** The side that has to give the next order, which during a battle is not always the side whose turn it is. */
export const toAct = ({ pending, side }: Campaign): Side =>
  pending?.kind === 'attack' ? other(pending.attacker) : pending?.kind === 'retreat' ? pending.side : side;

// -- changing things -----------------------------------------------------------

export const createCampaign = (seed: number): Campaign => {
  const operation = HUNDRED_DAYS;
  const state: Campaign = {
    operation,
    seed,
    rng: seed,
    turn: 1,
    side: operation.firstSide,
    corps: orderOfBattle(),
    control: { ...START_CONTROL },
    traffic: {},
    pending: null,
    battles: [],
    dispatches: [`${operation.turns[0]}.`],
    result: null,
  };
  return state;
};

const report = (state: Campaign, text: string): Campaign => ({ ...state, dispatches: [...state.dispatches, text] });
const change = (state: Campaign, ids: string[], edit: (corps: Corps) => Partial<Corps>): Campaign =>
  ({ ...state, corps: state.corps.map(c => (ids.includes(c.id) ? { ...c, ...edit(c) } : c)) });
const everyRegiment = (corps: Corps, edit: (r: CorpsRegiment) => CorpsRegiment) => ({ regiments: corps.regiments.map(edit) });

/** Moves a share of every regiment's men to its stragglers. */
const fallBehind = (share: number) => (r: CorpsRegiment): CorpsRegiment => {
  const men = Math.round(r.men * share);
  return { ...r, men: r.men - men, stragglers: r.stragglers + men };
};

/** How many more regiments of a side a region can feed. */
const roomIn = (state: Campaign, region: string, side: Side) => RULES.regionCapacity - corpsAt(state, region, side).reduce((sum, c) => sum + sizeOf(c), 0);
const trafficKey = (side: Side, a: string, b: string) => `${side}:${[a, b].sort().join('-')}`;
export const roomOnRoad = (state: Campaign, side: Side, a: string, b: string) => RULES.roadCapacity - (state.traffic[trafficKey(side, a, b)] ?? 0);
const useRoad = (state: Campaign, corps: Corps, to: string): Campaign => {
  const key = trafficKey(corps.side, corps.at!, to);
  return { ...state, traffic: { ...state.traffic, [key]: (state.traffic[key] ?? 0) + sizeOf(corps) } };
};

/** Why a corps cannot step into a region next to it right now, or null if it can. */
export const obstacle = (state: Campaign, corps: Corps, to: string, onlyToHelp = false): string | null => {
  if (!corps.at) return `${corps.name} is not on the map.`;
  const link = linkBetween(state, corps.at, to);
  if (corps.at === to) return `${corps.name} is already in ${regionOf(state, to).name}.`;
  if (!link) return `${regionOf(state, to).name} is not next to ${regionOf(state, corps.at).name}. From there you can go to ${listed(neighbours(state, corps.at).map(r => regionOf(state, r).name), 'or')}.`;
  if (link.track && corps.halfway !== to) return `The way to ${regionOf(state, to).name} is a track. ${corps.name} first has to march for a turn to get half way.`;
  if (!onlyToHelp && roomIn(state, to, corps.side) < sizeOf(corps)) return `${regionOf(state, to).name} cannot feed ${corps.name} as well: no more than ${RULES.regionCapacity} regiments can live there.`;
  if (roomOnRoad(state, corps.side, corps.at, to) < sizeOf(corps)) return `The road from ${regionOf(state, corps.at).name} to ${regionOf(state, to).name} has no room for ${corps.name}: only ${RULES.roadCapacity} regiments can use it in a turn.`;
  return null;
};

const requireNothingPending = ({ pending }: Campaign) => {
  if (pending) refuse(pending.kind === 'battle' ? 'A battle has to be fought first. Use auto.' : 'An attack has to be answered first.');
};

/** Marches a corps to the next region. Ground held by the enemy is attacked. */
export const march = (state: Campaign, id: string, to: string, forced: boolean): Campaign => {
  requireNothingPending(state);
  const corps = corpsOf(state, id);
  const target = regionOf(state, to);
  if (forced) {
    if (corps.cavalry) refuse('Cavalry already marches two regions and cannot be forced further.');
    if (corps.marches > 0) refuse(`${corps.name} has not marched yet. Use march first.`);
    if (!corps.canForce) refuse(`${corps.name} cannot march any further this turn.`);
    if (corpsAt(state, to, other(corps.side)).length) refuse('A corps cannot attack at the end of a forced march.');
  } else if (corps.marches < 1) {
    refuse(`${corps.name} cannot march any further this turn.`);
  }
  if (corps.at && linkBetween(state, corps.at, to)?.track && corps.halfway !== to) {
    if (forced) refuse('A track cannot be taken by forced march.');
    return report(change(state, [id], () => ({ halfway: to, marches: 0, busy: true })),
      `${corps.name} takes the track to ${target.name} and will be there next turn if the march is ordered again.`);
  }
  const problem = obstacle(state, corps, to);
  if (problem) refuse(problem);
  if (corpsAt(state, to, other(corps.side)).length) return attack(state, to, [id]);

  const from = corps.at!;
  const next = change(useRoad(state, corps, to), [id], c => ({
    at: to,
    halfway: null,
    busy: true,
    ...(forced ? { canForce: false, tired: true, ...everyRegiment(c, fallBehind(RULES.forcedMarch)) } : { marches: c.marches - 1 }),
  }));
  const news = state.control[to] === corps.side ? 'marches to' : 'takes';
  return report({ ...next, control: { ...next.control, [to]: corps.side } }, `${corps.name} ${news} ${target.name}${forced ? ' by forced march' : ''}.`);
};

/** Attacks a region with one or more corps from the regions around it. The first one leads. */
export const attack = (state: Campaign, region: string, ids: string[]): Campaign => {
  requireNothingPending(state);
  const attackers: Participant[] = [];
  let next = state;
  if (new Set(ids).size < ids.length) refuse('Name each corps only once.');
  const size = ids.reduce((sum, id) => sum + sizeOf(corpsOf(state, id)), 0);
  if (size > RULES.regionCapacity) refuse(`No more than ${RULES.regionCapacity} regiments can attack together, and these are ${size}.`);
  for (const id of ids) {
    const corps = corpsOf(state, id);
    if (corps.marches < 1) refuse(`${corps.name} cannot march any further this turn.`);
    const problem = obstacle(next, corps, region);
    if (problem) refuse(problem);
    next = useRoad(next, corps, region);
    attackers.push({ corps: id, from: corps.at! });
  }
  if (new Set(ids.map(id => corpsOf(state, id).army)).size > 1) refuse('Only corps of the same army can attack together.');
  if (!corpsAt(state, region, other(state.side)).length) refuse(`There is no enemy in ${regionOf(state, region).name}. Use march.`);
  next = change(next, ids, () => ({ marches: 0, canForce: false, halfway: null, busy: true }));
  return report({ ...next, pending: { kind: 'attack', region, attacker: state.side, attackers } },
    `${listed(ids.map(id => corpsOf(state, id).name))} attack${ids.length > 1 ? '' : 's'} ${regionOf(state, region).name}.`);
};

const requireAttack = ({ pending }: Campaign): Extract<Pending, { kind: 'attack' }> =>
  (pending?.kind === 'attack' ? pending : refuse('You are not being attacked.'));

const friendsAt = (state: Campaign, region: string, corps: Corps) => corpsAt(state, region, corps.side).some(c => c.army === corps.army);

/** The corps next to an attacked region that could still march to help. Nobody helps another army. */
export const possibleSupport = (state: Campaign): Corps[] => {
  const { region, attacker } = requireAttack(state);
  return state.corps.filter(c => c.side === other(attacker) && c.at !== region && c.marches > 0 && friendsAt(state, region, c) && obstacle(state, c, region, true) === null);
};

/** The defender stands, and calls in help. A corps that helps goes back afterwards and cannot march in its own next turn. */
export const stand = (state: Campaign, helpers: string[]): Campaign => {
  const { region, attacker, attackers } = requireAttack(state);
  const defenders: Participant[] = corpsAt(state, region, other(attacker)).map(c => ({ corps: c.id, from: region }));
  let next = state;
  if (new Set(helpers).size < helpers.length) refuse('Name each corps only once.');
  for (const id of helpers) {
    const corps = corpsOf(state, id);
    if (corps.at === region) refuse(`${corps.name} is already there and fights anyway.`);
    if (corps.marches < 1) refuse(`${corps.name} cannot march to help.`);
    if (!friendsAt(state, region, corps)) refuse(`${corps.name} only helps corps of its own army.`);
    const problem = obstacle(next, corps, region, true);
    if (problem) refuse(problem);
    next = useRoad(next, corps, region);
    defenders.push({ corps: id, from: corps.at! });
  }
  next = change(next, helpers, () => ({ marches: 0, canForce: false }));
  next = change(next, defenders.map(d => d.corps), () => ({ busy: true, halfway: null }));
  const dice = randomStream(state.rng);
  const seed = Math.floor(dice.next() * 1e9);
  const help = helpers.length ? ` ${listed(helpers.map(id => corpsOf(state, id).name))} march${helpers.length > 1 ? '' : 'es'} to help.` : '';
  return report({ ...next, rng: dice.state(), pending: { kind: 'battle', region, attacker, attackers, defenders, seed } },
    `${sideName(state, other(attacker))} stand and fight at ${regionOf(state, region).name}.${help}`);
};

/** Whether a force that is attacked may still fall back. It can do that once per turn. */
export const mayGiveWay = (state: Campaign, region: string, side: Side) => corpsAt(state, region, side).every(c => !c.gaveWay);

/** Where a beaten or outnumbered force can go: any friendly region next to it. */
export const waysOut = (state: Campaign, region: string, side: Side) => neighbours(state, region).filter(r => state.control[r] === side);

/** The defender gives up the region without a fight. */
export const giveWay = (state: Campaign, to: string): Campaign => {
  const { region, attacker, attackers } = requireAttack(state);
  const side = other(attacker);
  if (!mayGiveWay(state, region, side)) refuse('You have already fallen back this turn. Now you have to stand.');
  if (!waysOut(state, region, side).includes(to)) {
    const options = waysOut(state, region, side).map(r => regionOf(state, r).name);
    refuse(options.length ? `You can only fall back to ${listed(options, 'or')}.` : 'You are surrounded and cannot fall back.');
  }
  const leaving = corpsAt(state, region, side);
  let next = change(state, leaving.map(c => c.id), c => ({ at: to, halfway: null, busy: true, gaveWay: true, ...everyRegiment(c, fallBehind(RULES.givingWay)) }));
  next = change(next, attackers.map(a => a.corps), () => ({ at: region }));
  return report({ ...next, pending: null, control: { ...next.control, [region]: attacker } },
    `${listed(leaving.map(c => c.name))} fall${leaving.length > 1 ? '' : 's'} back to ${regionOf(state, to).name} without a fight. ${sideName(state, attacker)} take ${regionOf(state, region).name}.`);
};

// -- battles ---------------------------------------------------------------------

/** The battle that has to be fought, ready for `createBattle`. */
export const battleSetup = (state: Campaign): BattleSetup => {
  const { pending } = state;
  if (pending?.kind !== 'battle') return refuse('There is no battle to fight.');
  const { region: id, attacker, attackers, defenders, seed } = pending;
  const region = regionOf(state, id), defender = other(attacker);
  const edge = approach(regionOf(state, attackers[0].from), region);
  const objective = { name: region.ground.objective, ...CENTER };
  const map = drawGround(region.ground).map(row => row.map(t => (t.terrain === 'capture_point' ? { ...t, owner: defender } : t)));
  const taken = new Set<string>();

  const muster_ = (side: Side, who: Participant[]) => {
    const attacks = side === attacker;
    const front = attacks ? opposite(edge) : edge;
    const ready = (from: Participant[]) => from.flatMap(p => corpsOf(state, p.corps).regiments.filter(r => r.men > 0));
    // Whoever comes from another region than the first corps still has to march to the battlefield.
    const present = ready(who.filter(p => p.from === who[0].from)), marching = ready(who.filter(p => p.from !== who[0].from));
    const later = (list: CorpsRegiment[], arrives: number): Reserve[] => list.map(r => ({ regiment: muster(r, side, front), arrives }));
    return {
      regiments: deploy(map, present.slice(0, RULES.deployed), side, attacks, edge, taken),
      reserves: [...later(present.slice(RULES.deployed), RULES.overflowArrives), ...later(marching, RULES.supportArrives)],
    };
  };
  const attack = muster_(attacker, attackers), defence = muster_(defender, defenders);
  const both = <T,>(ours: T, theirs: T) => (attacker === 1 ? { 1: ours, 2: theirs } : { 1: theirs, 2: ours });
  const names = (who: Participant[]) => listed(who.map(p => corpsOf(state, p.corps).name));
  const entry = (attacks: boolean): Point => gate(attacks, edge);
  const { sides, armies } = state.operation;
  // The first corps on the spot brings its army's general.
  const general = (who: Participant[]) => armies.find(a => a.id === corpsOf(state, who[0].corps).army)!.general;

  const terms: BattleTerms = {
    id: state.operation.id,
    title: region.name,
    situation: `${turnName(state)}. ${names(attackers)} attack${attackers.length > 1 ? '' : 's'} ${region.name} from the ${edge}. It is held by ${names(defenders)}.`,
    armies: both(
      { name: sides[attacker].name, task: `Take the ${objective.name}. Hold it for ${RULES.holdTurns} turns or when time runs out, or break the enemy.`, front: opposite(edge), breakPoint: RULES.battleBreak, entry: entry(true) },
      { name: sides[defender].name, task: `Keep the ${objective.name} until time runs out, or break the enemy.`, front: edge, breakPoint: RULES.battleBreak, entry: entry(false) },
    ),
    attacker,
    objectives: [objective],
    holdTurns: RULES.holdTurns,
    turnLimit: RULES.battleTurns,
    economy: 'reserves',
    firstPlayer: attacker,
  };
  return { seed, commanders: both(general(attackers), general(defenders)), terms, map, regiments: [...attack.regiments, ...defence.regiments], reserves: both(attack.reserves, defence.reserves) };
};

/** Carries the outcome of the pending battle over into the campaign. */
export const finishBattle = (state: Campaign, battle: BattleResult): Campaign => {
  const { pending } = state;
  if (pending?.kind !== 'battle') return refuse('There is no battle to finish.');
  const { region, attacker, attackers, defenders } = pending;
  const place = regionOf(state, region).name;
  const winner = battle.winner === 'draw' ? other(attacker) : battle.winner;
  const loser = other(winner);
  const left = new Map(battle.regiments.map(r => [r.id, r]));
  const caught = pursuit(battle.armies[winner].left, battle.armies[loser].left);
  let prisoners = 0;

  let next: Campaign = { ...state, pending: null };
  next = change(next, [...attackers, ...defenders].map(p => p.corps), c => everyRegiment(c, r => {
    const after = left.get(r.id);
    if (!after) return r;
    const back = Math.round((after.men - after.left) * (c.side === winner ? RULES.recovered.winner : RULES.recovered.loser));
    const taken = c.side === winner ? 0 : Math.round(after.left * caught);
    prisoners += taken;
    return { ...r, men: after.left - taken, stragglers: r.stragglers + back };
  }));

  const by = (side: Side) => (side === attacker ? attackers : defenders);
  const sum = (side: Side) => battle.armies[side].men - battle.armies[side].left;
  next.battles = [...state.battles, {
    turn: state.turn,
    region,
    attacker,
    winner,
    corps: { 1: by(1).map(p => p.corps), 2: by(2).map(p => p.corps) },
    men: { 1: battle.armies[1].men, 2: battle.armies[2].men },
    lost: { 1: sum(1), 2: sum(2) },
    prisoners,
    reason: battle.reason,
  }];
  next = report(next, `Battle of ${place}: ${battle.reason} ${sideName(state, attacker)} lost ${sum(attacker).toLocaleString('en')} men and ${nameOf(state, other(attacker))} ${sum(other(attacker)).toLocaleString('en')}. ${prisoners ? `${prisoners.toLocaleString('en')} more were taken prisoner in the pursuit.` : ''}`.trim());

  // Whoever wins holds the region. Everyone else, helpers included, goes back to where he came from.
  if (winner === attacker) {
    const beaten = defenders.filter(p => p.from === region).map(p => p.corps);
    const options = waysOut(state, region, loser);
    next = change(next, attackers.map(p => p.corps), () => ({ at: region }));
    next = { ...next, control: { ...next.control, [region]: attacker } };
    next = disperse(next, by(1).concat(by(2)).map(p => p.corps));
    const left = beaten.filter(id => corpsOf(next, id).at === region);
    if (left.length && !options.length) {
      next = report(change(next, left, c => ({ at: null, ...everyRegiment(c, r => ({ ...r, men: 0, stragglers: 0 })) })),
        `${listed(left.map(id => corpsOf(state, id).name))} cannot get away and surrender${left.length > 1 ? '' : 's'}.`);
    } else if (left.length) {
      next = { ...next, pending: { kind: 'retreat', side: loser, corps: left, options } };
      if (options.length === 1) next = retreat(next, options[0]);
    }
  } else {
    next = disperse(next, by(1).concat(by(2)).map(p => p.corps));
  }
  return checkArmies(next);
};

/** Removes corps that have almost nobody left. */
const disperse = (state: Campaign, ids: string[]): Campaign => {
  const gone = ids.filter(id => menReady(corpsOf(state, id)) < RULES.dispersed * menAtStart(corpsOf(state, id)));
  return gone.reduce((s, id) => report(change(s, [id], c => ({ at: null, ...everyRegiment(c, r => ({ ...r, men: 0, stragglers: 0 })) })),
    `${corpsOf(state, id).name} has almost nobody left and is dispersed.`), state);
};

/** A beaten defender leaves for a friendly region. */
export const retreat = (state: Campaign, to: string): Campaign => {
  const { pending } = state;
  if (pending?.kind !== 'retreat') return refuse('You do not have to retreat.');
  if (!pending.options.includes(to)) refuse(`You can only retreat to ${listed(pending.options.map(r => regionOf(state, r).name), 'or')}.`);
  const names = pending.corps.map(id => corpsOf(state, id).name);
  return report({ ...change(state, pending.corps, () => ({ at: to, halfway: null })), pending: null },
    `${listed(names)} retreat${names.length > 1 ? '' : 's'} to ${regionOf(state, to).name}.`);
};

// -- the end of a turn and of the operation ------------------------------------------

/** A broken army leaves the campaign with every corps it has. A side with no army left has lost at once. */
const checkArmies = (state: Campaign): Campaign => {
  for (const army of state.operation.armies) {
    const leaving = state.corps.filter(c => c.army === army.id && (c.at || c.arrives)).map(c => c.id);
    if (!leaving.length || !isArmyBroken(state, army.id)) continue;
    state = report(change(state, leaving, () => ({ at: null, arrives: null, halfway: null })), `${army.name} is broken and leaves the campaign.`);
    // Nobody has to retreat any more if the beaten corps have just left.
    if (state.pending?.kind === 'retreat' && state.pending.corps.every(id => leaving.includes(id))) state = { ...state, pending: null };
  }
  for (const side of [1, 2] as const) {
    if (!state.operation.armies.filter(a => a.side === side).every(a => isArmyBroken(state, a.id))) continue;
    return finish(state, other(side), 'decisive', `${sideName(state, side)} have no army left that can fight.`);
  }
  return state;
};

const finish = (state: Campaign, winner: Side, level: 'decisive' | 'minor', reason: string): Campaign =>
  report({ ...state, pending: null, result: { winner, level, reason } }, `${reason} ${level === 'decisive' ? 'A decisive' : 'A minor'} victory for ${nameOf(state, winner)}.`);

/** What the operation comes to if it stops now. */
export const verdict = (state: Campaign): { winner: Side; level: 'minor'; reason: string } => {
  const { holdsOut, foothold, turns } = state.operation;
  const attacker = other(holdsOut);
  return holds(state, attacker, foothold)
    ? { winner: attacker, level: 'minor', reason: `${sideName(state, attacker)} stand at ${regionOf(state, foothold).name} at the end.` }
    : { winner: holdsOut, level: 'minor', reason: `It is the end of ${turns[turns.length - 1].split(',')[0]}, and ${nameOf(state, holdsOut)} have held out.` };
};

/** A corps ready for a new turn. After a forced march it can only stay where it is. */
const awake = ({ cavalry, tired }: Corps) => ({ surprisedUntil: null, marches: tired ? 0 : cavalry ? 2 : 1, canForce: !cavalry && !tired, tired: false });

/** Stragglers come back to a corps in supply, faster if it rests. Without supply, more men drift away. */
const recover = (state: Campaign, side: Side): Campaign => {
  const supplied = suppliedRegions(state, side);
  return change(state, state.corps.filter(c => c.side === side && c.at).map(c => c.id), c => ({
    ...everyRegiment(c, r => {
      if (!supplied.has(c.at!)) return fallBehind(RULES.noSupply)(r);
      const back = c.busy ? Math.ceil(r.stragglers / 2) : r.stragglers;
      return { ...r, men: r.men + back, stragglers: r.stragglers - back };
    }),
    ...(c.surprisedUntil && c.surprisedUntil > state.turn + 1 ? {} : awake(c)),
    busy: false,
  }));
};

/** Wakes the corps that were caught by surprise, and brings on those that are due and have a friendly region to arrive in. */
const arrive = (state: Campaign): Campaign => {
  // Nobody sleeps on with the enemy one march away.
  const alarmed = (c: Corps) => c.at !== null && neighbours(state, c.at).some(n => !linkBetween(state, c.at!, n)!.track && corpsAt(state, n, other(c.side)).length > 0);
  state = change(state, state.corps.filter(c => c.side === state.side && c.surprisedUntil && (c.surprisedUntil <= state.turn || alarmed(c))).map(c => c.id), awake);
  const due = state.corps.filter(c => c.side === state.side && c.arrives && c.arrives.turn <= state.turn);
  return due.reduce((s, c) => {
    const at = c.arrives!.at.find(r => s.control[r] === c.side);
    return at ? report(change(s, [c.id], () => ({ at, arrives: null })), `${c.name} arrives at ${regionOf(s, at).name}.`) : s;
  }, state);
};

export const endTurn = (state: Campaign): Campaign => {
  requireNothingPending(state);
  const { operation, side } = state;
  const rested = recover(state, side);
  const next = { ...change(rested, rested.corps.map(c => c.id), () => ({ gaveWay: false })), traffic: {} };
  // This side has had its chance to answer. If the enemy still holds his goal, he has won.
  const enemy = other(side), { goal } = operation.sides[enemy];
  if (holds(state, enemy, goal)) {
    return finish(next, enemy, 'decisive', `${sideName(state, enemy)} hold ${regionOf(state, goal).name}.`);
  }
  const newTurn = enemy === operation.firstSide;
  if (newTurn && state.turn === operation.turns.length) {
    const { winner, level, reason } = verdict(next);
    return finish(next, winner, level, reason);
  }
  const turn = newTurn ? state.turn + 1 : state.turn;
  return arrive(newTurn ? report({ ...next, side: enemy, turn }, `${operation.turns[turn - 1]}.`) : { ...next, side: enemy });
};

/** For anyone who wants to know the odds before a battle is fought. */
export const pendingBattle = (state: Campaign) => createBattle(battleSetup(state));
