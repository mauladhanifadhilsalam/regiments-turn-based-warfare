import { describe, expect, it } from 'vitest';
import { BattleResult, createBattle } from '../game/battle';
import { Side } from '../game/types';
import { applyOrders, describeStatus, loadCampaign, saveCampaign } from './commands';
import {
  battleSetup, corpsAt, corpsOf, createCampaign, endTurn, finishBattle, isArmyBroken, menAtStart, menReady, pursuit, RULES, stragglersOf, suppliedRegions, toAct,
} from './rules';
import { Campaign, Corps } from './types';

/** Gives orders that have to work. */
const order = (state: Campaign, text: string): Campaign => {
  const answer = applyOrders(state, text);
  expect(answer.error).toBeNull();
  return answer.state;
};
const refused = (state: Campaign, text: string): string => {
  const answer = applyOrders(state, text);
  expect(answer.error).not.toBeNull();
  expect(answer.state).toEqual(state);
  return answer.error!;
};

/** An operation with only these corps on the map, all awake, and every other region held by the side given. */
const scene = (places: { [corps: string]: string }, held: { [region: string]: Side } = {}, side: Side = 2): Campaign => {
  const state = createCampaign(1);
  const corps = state.corps.map((c): Corps => ({
    ...c, at: places[c.id] ?? null, arrives: null, surprisedUntil: null, marches: c.cavalry ? 2 : 1, canForce: !c.cavalry,
  }));
  const control = { ...state.control, ...held };
  for (const c of corps) if (c.at) control[c.at] = c.side;
  return { ...state, side, corps, control };
};
const edit = (state: Campaign, id: string, change: Partial<Corps>): Campaign => ({ ...state, corps: state.corps.map(c => (c.id === id ? { ...c, ...change } : c)) });
const keep = (state: Campaign, id: string, share: number) => edit(state, id, { regiments: corpsOf(state, id).regiments.map(r => ({ ...r, men: Math.round(r.full * share) })) });

/** The pending battle, won by one side, with these shares of the men lost. */
const won = (state: Campaign, winner: Side, lost: { [side in Side]: number }): Campaign => {
  const { regiments, reserves } = createBattle(battleSetup(state));
  const all = [...regiments, ...reserves[1].map(r => r.regiment), ...reserves[2].map(r => r.regiment)];
  const after = all.map(r => ({ id: r.id, name: r.name, type: r.type, owner: r.owner, men: r.men, left: Math.round(r.men * (1 - lost[r.owner as Side])), fate: 'held' as const }));
  const army = (side: Side) => {
    const own = after.filter(r => r.owner === side);
    return { name: '', men: own.reduce((s, r) => s + r.men, 0), left: own.reduce((s, r) => s + r.left, 0) };
  };
  return finishBattle(state, { winner, ending: 'broke', reason: 'It is over.', turns: 5, armies: { 1: army(1), 2: army(2) }, regiments: after } as BattleResult);
};

describe('marching', () => {
  it('goes one region along a road, and takes ground nobody defends', () => {
    const state = order(createCampaign(1), 'march reille quatre-bras');
    expect(corpsOf(state, 'reille').at).toBe('quatre-bras');
    expect(state.control['quatre-bras']).toBe(2);
    expect(refused(state, 'march reille genappe')).toMatch(/cannot march any further/);
  });

  it('only goes next door', () => {
    expect(refused(createCampaign(1), 'march reille brussels')).toMatch(/not next to/);
  });

  it('lets cavalry go two regions', () => {
    const state = order(createCampaign(1), 'march grouchy quatre-bras\nmarch grouchy genappe');
    expect(corpsOf(state, 'grouchy').at).toBe('genappe');
    expect(refused(state, 'march grouchy quatre-bras')).toMatch(/cannot march any further/);
    expect(refused(state, 'force grouchy quatre-bras')).toMatch(/Cavalry/);
  });

  it('lets infantry force one more march, but then it has to rest for a turn', () => {
    let state = scene({ reille: 'thuin' });
    expect(refused(state, 'force reille quatre-bras')).toMatch(/Use march first/);
    state = order(state, 'march reille quatre-bras\nforce reille genappe');
    const reille = corpsOf(state, 'reille');
    expect(reille.at).toBe('genappe');
    expect(stragglersOf(reille) / menAtStart(reille)).toBeCloseTo(RULES.forcedMarch, 2);
    expect(refused(state, 'force reille mont-saint-jean')).toMatch(/cannot march any further/);

    const nextTurn = (s: Campaign) => order(order(s, 'end'), 'end');
    state = nextTurn(state);
    expect(refused(state, 'march reille mont-saint-jean')).toMatch(/cannot march any further/);
    expect(refused(state, 'force reille mont-saint-jean')).toMatch(/cannot march any further/);
    state = nextTurn(state);
    // It has rested, so everybody is back.
    expect(stragglersOf(corpsOf(state, 'reille'))).toBe(0);
    expect(corpsOf(order(state, 'march reille mont-saint-jean'), 'reille').at).toBe('mont-saint-jean');
  });

  it('needs two turns on a track', () => {
    let state = scene({ erlon: 'thuin' });
    state = order(state, 'march erlon nivelles');
    expect(corpsOf(state, 'erlon')).toMatchObject({ at: 'thuin', halfway: 'nivelles', marches: 0 });
    state = order(order(state, 'end'), 'end');
    state = order(state, 'march erlon nivelles');
    expect(corpsOf(state, 'erlon').at).toBe('nivelles');
  });

  it('has room for only so many regiments on a road and in a region', () => {
    const state = order(scene({ erlon: 'thuin', reille: 'thuin', vandamme: 'thuin', guard: 'charleroi', gerard: 'charleroi', lobau: 'beaumont' }), 'march erlon quatre-bras\nmarch reille quatre-bras');
    expect(refused(state, 'march vandamme quatre-bras')).toMatch(/has no room/);
    // There is room on the other road, until the region is full.
    const full = order(state, 'march guard quatre-bras');
    expect(corpsAt(full, 'quatre-bras').reduce((sum, c) => sum + c.regiments.length, 0)).toBeLessThanOrEqual(RULES.regionCapacity);
    expect(refused(full, 'march gerard quatre-bras')).toMatch(/cannot feed/);
  });
});

describe('surprise and arrivals', () => {
  it('keeps the coalition from moving before it knows of the enemy', () => {
    let state = order(createCampaign(1), 'end');
    expect(state.side).toBe(1);
    state = order(state, 'march pirch ligny');
    expect(refused(state, 'march orange quatre-bras')).toMatch(/cannot march/);
    state = order(order(state, 'end'), 'end');
    expect(state.turn).toBe(2);
    expect(refused(state, 'march orange quatre-bras')).toMatch(/cannot march/);
    expect(refused(state, 'force orange quatre-bras')).toMatch(/not marched yet|cannot march/);
    state = order(order(state, 'end'), 'end');
    state = order(state, 'march orange quatre-bras');
    expect(corpsOf(state, 'orange').at).toBe('quatre-bras');
  });

  it('ends when the enemy is next door by road', () => {
    // The French at Thuin are only a track away from Orange at Nivelles, and that wakes nobody.
    expect(refused(order(createCampaign(1), 'end'), 'march orange mont-saint-jean')).toMatch(/cannot march/);
    const state = order(order(createCampaign(1), 'march reille quatre-bras\nend'), 'march orange mont-saint-jean');
    expect(corpsOf(state, 'orange').at).toBe('mont-saint-jean');
    expect(refused(state, 'march reserve hal')).toMatch(/cannot march/);
  });

  it('brings corps on when they are due, somewhere friendly', () => {
    const until = (state: Campaign, turn: number, side: Side): Campaign => {
      while (state.turn < turn || state.side !== side) state = order(state, 'end');
      return state;
    };
    const state = createCampaign(1);
    const due = (id: string) => corpsOf(state, id).arrives!.turn;
    expect(corpsOf(until(state, due('gerard'), 2), 'gerard')).toMatchObject({ at: 'beaumont', arrives: null });
    expect(corpsOf(until(state, due('uxbridge'), 1), 'uxbridge').at).toBe('hal');
    expect(corpsOf(until({ ...state, control: { ...state.control, hal: 2 } }, due('uxbridge'), 1), 'uxbridge').at).toBe('brussels');
  });
});

describe('supply and stragglers', () => {
  it('reaches as far as friendly roads lead to a depot', () => {
    const state = scene({ reille: 'quatre-bras', erlon: 'genappe', orange: 'nivelles', zieten: 'ligny' });
    expect([...suppliedRegions(state, 2)].sort()).toEqual(['beaumont', 'charleroi', 'genappe', 'quatre-bras', 'thuin']);
    const cut = { ...state, control: { ...state.control, 'quatre-bras': 1 as Side } };
    expect(suppliedRegions(cut, 2).has('genappe')).toBe(false);
  });

  it('brings stragglers back, all of them after a rest and half of them after a march', () => {
    const tired = edit(scene({ reille: 'charleroi' }), 'reille', { regiments: corpsOf(createCampaign(1), 'reille').regiments.map(r => ({ ...r, men: r.men - 100, stragglers: 100 })) });
    expect(stragglersOf(corpsOf(endTurn(tired), 'reille'))).toBe(0);
    expect(stragglersOf(corpsOf(endTurn(order(tired, 'march reille quatre-bras')), 'reille'))).toBe(300);
  });

  it('wears down a corps that is cut off, but its men are not lost yet', () => {
    const state = endTurn(scene({ erlon: 'hal', orange: 'nivelles', hill: 'brussels' }));
    const erlon = corpsOf(state, 'erlon');
    expect(menReady(erlon)).toBeLessThan(menAtStart(erlon));
    expect(menReady(erlon) + stragglersOf(erlon)).toBe(menAtStart(erlon));
  });
});

describe('attack and answer', () => {
  const attacked = order(scene({ vandamme: 'charleroi', guard: 'charleroi', erlon: 'quatre-bras', zieten: 'ligny', pirch: 'namur', orange: 'gembloux' }), 'attack ligny vandamme guard erlon');

  it('asks the defender what to do, and nobody else', () => {
    expect(toAct(attacked)).toBe(1);
    expect(describeStatus(attacked).join('\n')).toContain('stand [pirch]');
    expect(refused(attacked, 'march pirch ligny')).toMatch(/answered first/);
    expect(refused(attacked, 'end')).toMatch(/answered first/);
    expect(refused(attacked, 'stand vandamme')).toMatch(/not yours/);
  });

  it('is what a march against the enemy comes to', () => {
    const state = order(scene({ vandamme: 'charleroi', zieten: 'ligny' }), 'march vandamme ligny');
    expect(state.pending).toMatchObject({ kind: 'attack', region: 'ligny', attackers: [{ corps: 'vandamme', from: 'charleroi' }] });
  });

  it('cannot be made by a tired corps, by two armies at once, or against nobody', () => {
    const state = scene({ zieten: 'ligny', orange: 'nivelles', erlon: 'quatre-bras', reille: 'charleroi' }, {}, 1);
    expect(refused(state, 'attack quatre-bras zieten orange')).toMatch(/same army/);
    expect(refused(state, 'attack gembloux zieten')).toMatch(/no enemy/);
    expect(refused(edit(state, 'zieten', { marches: 0 }), 'attack charleroi zieten')).toMatch(/cannot march/);
    expect(refused(state, 'attack charleroi zieten zieten')).toMatch(/only once/);
  });

  it('calls in help only from the same army', () => {
    expect(refused(attacked, 'stand orange')).toMatch(/own army/);
    const state = order(attacked, 'stand pirch');
    expect(state.pending).toMatchObject({ kind: 'battle', defenders: [{ corps: 'zieten', from: 'ligny' }, { corps: 'pirch', from: 'namur' }] });
    expect(corpsOf(state, 'pirch').marches).toBe(0);
  });

  it('can be avoided once per turn, at the price of stragglers', () => {
    let state = order(attacked, 'yield namur');
    expect(corpsOf(state, 'zieten').at).toBe('namur');
    expect(corpsOf(state, 'guard').at).toBe('ligny');
    expect(state.control.ligny).toBe(2);
    expect(stragglersOf(corpsOf(state, 'zieten')) / menAtStart(corpsOf(state, 'zieten'))).toBeCloseTo(RULES.givingWay, 2);
    state = order({ ...state, corps: state.corps.map(c => (c.id === 'guard' ? { ...c, marches: 1 } : c)) }, 'attack namur guard');
    expect(refused(state, 'yield gembloux')).toMatch(/already fallen back/);
  });

  it('leaves no way out of a region that is surrounded', () => {
    const state = order(scene({ vandamme: 'charleroi', erlon: 'nivelles', orange: 'quatre-bras' }, { genappe: 2, ligny: 2, thuin: 2 }), 'attack quatre-bras vandamme');
    expect(refused(state, 'yield genappe')).toMatch(/surrounded/);
    const lost = won(order(state, 'stand'), 2, { 1: 0.4, 2: 0.2 });
    expect(corpsOf(lost, 'orange')).toMatchObject({ at: null });
    expect(menReady(corpsOf(lost, 'orange'))).toBe(0);
    expect(lost.dispatches.join(' ')).toMatch(/cannot get away and surrender/);
  });
});

describe('after a battle', () => {
  const battle = order(order(scene({ vandamme: 'charleroi', guard: 'charleroi', erlon: 'quatre-bras', zieten: 'ligny', pirch: 'namur' }), 'attack ligny vandamme guard erlon'), 'stand pirch');

  it('gives the region to an attacker who wins, and asks the loser where to go', () => {
    const state = won(battle, 2, { 1: 0.4, 2: 0.25 });
    expect(['vandamme', 'guard', 'erlon'].map(id => corpsOf(state, id).at)).toEqual(['ligny', 'ligny', 'ligny']);
    expect(corpsOf(state, 'pirch').at).toBe('namur');
    expect(state.pending).toMatchObject({ kind: 'retreat', side: 1, corps: ['zieten'] });
    expect(toAct(state)).toBe(1);
    expect(refused(state, 'retreat charleroi')).toMatch(/only retreat/);
    expect(corpsOf(order(state, 'retreat gembloux'), 'zieten').at).toBe('gembloux');
  });

  it('leaves everyone where they came from if the defender wins', () => {
    for (const winner of [1, 'draw' as const]) {
      const state = won(battle, winner as Side, { 1: 0.25, 2: 0.4 });
      expect(state.pending).toBeNull();
      expect(['vandamme', 'guard', 'erlon', 'zieten', 'pirch'].map(id => corpsOf(state, id).at)).toEqual(['charleroi', 'charleroi', 'quatre-bras', 'ligny', 'namur']);
      expect(state.control.ligny).toBe(1);
    }
  });

  it('loses nobody without saying so', () => {
    const state = won(battle, 2, { 1: 0.4, 2: 0.25 });
    const record = state.battles[0];
    const total = (s: Campaign, side: Side) => s.corps.filter(c => c.side === side && s.corps.some(x => x.id === c.id)).reduce((sum, c) => sum + menReady(c) + stragglersOf(c), 0);
    const gone = (side: Side) => total(battle, side) - total(state, side);
    expect(gone(2)).toBeCloseTo(record.lost[2] * (1 - RULES.recovered.winner), -1);
    expect(gone(1)).toBeCloseTo(record.lost[1] * (1 - RULES.recovered.loser) + record.prisoners, -1);
  });

  it('takes more prisoners the more the winner outnumbers the loser', () => {
    expect(pursuit(1000, 1000)).toBeCloseTo(RULES.pursuit.share);
    expect(pursuit(3000, 1000)).toBeCloseTo(3 * RULES.pursuit.share);
    expect(pursuit(50000, 1000)).toBe(RULES.pursuit.atMost);
    expect(pursuit(1000, 0)).toBe(RULES.pursuit.atMost);
  });

  it('disperses a corps with almost nobody left', () => {
    const weak = keep(battle, 'vandamme', RULES.dispersed + 0.05);
    const state = won(weak, 1, { 1: 0.1, 2: 0.4 });
    expect(corpsOf(state, 'vandamme').at).toBeNull();
    expect(corpsOf(state, 'guard').at).toBe('charleroi');
  });
});

describe('the end', () => {
  it('comes when a side holds its goal, in supply, through the enemy\'s next turn', () => {
    let state = scene({ erlon: 'genappe', reille: 'quatre-bras', hill: 'hal' }, { 'mont-saint-jean': 2, brussels: 2 });
    state = order(edit(state, 'erlon', { at: 'mont-saint-jean' }), 'march erlon brussels\nend');
    expect(state.result).toBeNull();
    expect(order(state, 'end').result).toMatchObject({ winner: 2, level: 'decisive' });
    // Taking the road behind him is enough to stop it.
    const cut = { ...state, control: { ...state.control, genappe: 1 as Side } };
    expect(order(cut, 'end').result).toBeNull();
  });

  /** The Prussians have lost half their men, and d'Erlon attacks Orange. */
  const bled = (armies: string[]): Campaign => {
    let state = scene({ erlon: 'quatre-bras', orange: 'nivelles', zieten: 'namur' });
    state = edit(state, 'bulow', { arrives: { turn: 5, at: ['gembloux'] } });
    for (const c of state.corps.filter(c => armies.includes(c.army))) state = keep(state, c.id, 0.5);
    return won(order(order(state, 'attack nivelles erlon'), 'stand'), 2, { 1: 0.4, 2: 0.2 });
  };

  it('has not come yet when one of two armies is broken, but that army leaves', () => {
    const state = bled(['prussian']);
    expect(isArmyBroken(state, 'prussian')).toBe(true);
    expect(state.result).toBeNull();
    expect(corpsOf(state, 'zieten').at).toBeNull();
    expect(corpsOf(state, 'bulow').arrives).toBeNull();
    expect(state.dispatches.join(' ')).toMatch(/The Prussian army is broken and leaves the campaign/);
    expect(state.pending).toMatchObject({ kind: 'retreat', corps: ['orange'] });
  });

  it('does not ask a corps to retreat that has just left', () => {
    const state = bled(['anglo-allied']);
    expect(corpsOf(state, 'orange').at).toBeNull();
    expect(state.pending).toBeNull();
    expect(state.result).toBeNull();
  });

  it('comes at once when every army of a side is broken', () => {
    const state = bled(['prussian', 'anglo-allied']);
    expect(state.result).toMatchObject({ winner: 2, level: 'decisive' });
    expect(refused(state, 'end')).toMatch(/over/);
  });

  it('comes on the last evening: the French need Mont-Saint-Jean, with the road behind it', () => {
    const last = (places: { [corps: string]: string }, held: { [region: string]: Side } = {}) => order({ ...scene(places, held, 1), turn: 8 }, 'end').result;
    const road = { genappe: 2, 'quatre-bras': 2 } as const;
    expect(last({ erlon: 'genappe', orange: 'mont-saint-jean' })).toMatchObject({ winner: 1, level: 'minor' });
    expect(last({ erlon: 'mont-saint-jean', orange: 'brussels' }, road)).toMatchObject({ winner: 2, level: 'minor' });
    expect(last({ erlon: 'mont-saint-jean', orange: 'brussels', zieten: 'quatre-bras' }, road)).toMatchObject({ winner: 1, level: 'minor' });
  });
});

describe('orders', () => {
  it('understand the beginning of a name, and say what they do not understand', () => {
    expect(corpsOf(order(createCampaign(1), 'march rei quat'), 'reille').at).toBe('quatre-bras');
    expect(refused(createCampaign(1), 'march g quatre-bras')).toMatch(/could be/);
    expect(refused(createCampaign(1), 'march blucher ligny')).toMatch(/no corps/);
    expect(refused(createCampaign(1), 'dance')).toMatch(/Unknown command/);
    expect(refused(createCampaign(1), 'march zieten quatre-bras')).toMatch(/not yours/);
    expect(refused(createCampaign(1), 'march lobau charleroi')).toMatch(/arrives on turn/);
  });

  it('stop when it is the enemy\'s turn to speak', () => {
    const { state, output } = applyOrders(createCampaign(1), 'end\nmarch pirch ligny');
    expect(corpsOf(state, 'pirch').at).toBe('namur');
    expect(output.join('\n')).toMatch(/Not carried out/);
  });

  it('only ask questions without changing anything', () => {
    const state = createCampaign(1);
    for (const question of ['help', 'status', 'map', 'corps', 'corps erlon', 'region ligny']) {
      const answer = applyOrders(state, question);
      expect(answer).toMatchObject({ error: null, state });
      expect(answer.output.length).toBeGreaterThan(0);
    }
  });

  it('give the same campaign from the same seed, also after saving it halfway', () => {
    const first = 'march reille quatre-bras\nattack ligny vandamme guard';
    const run = (reload: boolean) => {
      let state = order(createCampaign(5), first);
      if (reload) state = loadCampaign(saveCampaign(state));
      return order(order(state, 'stand'), 'auto');
    };
    expect(run(true)).toEqual(run(false));
    expect(run(true).battles).toHaveLength(1);
  });

  it('do not load something that is not a campaign', () => {
    expect(() => loadCampaign('hello')).toThrow(/not a saved campaign/);
    expect(() => loadCampaign('{"format":"other"}')).toThrow(/another version/);
  });
});
