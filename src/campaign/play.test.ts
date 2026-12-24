import { describe, expect, it } from 'vitest';
import { applyCommands } from '../game/commands';
import { autoResolve } from '../game/resolve';
import { Side } from '../game/types';
import { attackerChance } from './bot';
import { canMove, couldJoin, defence, movesOf, outlook } from './choices';
import { applyOrders } from './commands';
import { computerMoves, concludeBattle, isPlayersMove, Session } from './play';
import { corpsAt, corpsOf, createCampaign, neighbours, other, pendingBattle, possibleSupport, toAct } from './rules';
import { deleteSave, readSave, writeSave } from './saves';
import { waitForPlayer } from './terminal';
import { Campaign } from './types';

const order = (state: Campaign, text: string): Campaign => {
  const { state: next, error } = applyOrders(state, text);
  expect(error, text).toBeNull();
  return next;
};
const settle = (session: Session): Session => [...computerMoves(session)].reduce((s, m) => ({ ...s, campaign: m.campaign }), session);

/** Positions as they come up in a game: whatever the first possible choice leads to, for both sides. */
const positions = (side: Side, seed: number): Campaign[] => {
  let session = settle({ campaign: createCampaign(seed), side, battle: null });
  const seen: Campaign[] = [];
  for (let step = 0; step < 60 && !session.campaign.result; step++) {
    const { campaign } = session;
    seen.push(campaign);
    const mine = campaign.corps.filter(c => c.side === side).flatMap(c => movesOf(campaign, c).filter(m => !m.refusal).map(m => ({ c, m })));
    const chosen = mine[(step * 7 + seed) % Math.max(1, mine.length)];
    const text = campaign.pending?.kind === 'battle' ? 'auto'
      : campaign.pending?.kind === 'attack' ? 'stand'
      : campaign.pending?.kind === 'retreat' ? `retreat ${campaign.pending.options[0]}`
      : chosen && step % 4 !== 3 ? `${chosen.m.kind === 'force' ? 'force' : 'march'} ${chosen.c.id} ${chosen.m.to}` : 'end';
    session = settle({ ...session, campaign: order(campaign, text) });
  }
  return seen;
};
const played = ([[1, 3], [2, 4], [2, 9]] as [Side, number][]).flatMap(([side, seed]) => positions(side, seed));

describe('the choices of a player', () => {
  it('sees enough of the game to be worth checking', () => {
    const kinds = new Set(played.map(s => s.pending?.kind));
    expect([...kinds].map(String).sort()).toEqual(expect.arrayContaining(['attack', 'battle', 'undefined']));
  });

  it('offers exactly the moves that the rules accept', () => {
    for (const state of played.filter(s => !s.pending)) {
      for (const c of state.corps.filter(c => c.side === state.side && c.at)) {
        const offered = movesOf(state, c);
        for (const to of neighbours(state, c.at!)) {
          const move = offered.find(m => m.to === to);
          const word = !c.marches && c.canForce ? 'force' : 'march';
          const { error } = applyOrders(state, `${word} ${c.id} ${to}`);
          if (move) expect(move.refusal, `${word} ${c.id} ${to}`).toBe(error);
          else expect(error, `${word} ${c.id} ${to}`).not.toBeNull();
        }
        expect(canMove(state, c)).toBe(offered.some(m => !m.refusal));
      }
    }
  });

  it('says what kind of move it is', () => {
    const start = createCampaign(1);
    const kinds = (id: string, state = start) => Object.fromEntries(movesOf(state, corpsOf(state, id)).map(m => [m.to, m.kind]));
    expect(kinds('erlon')).toEqual({ charleroi: 'march', beaumont: 'march', 'quatre-bras': 'march', nivelles: 'track' });
    expect(kinds('vandamme').ligny).toBe('attack');
    expect(kinds('erlon', order(start, 'march erlon quatre-bras'))).toMatchObject({ genappe: 'force', ligny: 'force' });
    expect(movesOf(start, corpsOf(start, 'zieten'))).toEqual([]);
    expect(movesOf(start, corpsOf(start, 'gerard'))).toEqual([]);
  });

  it('only offers corps for an attack that the rules let join it', () => {
    const start = createCampaign(1);
    const names = couldJoin(start, 'ligny', ['vandamme']).map(c => c.id).sort();
    expect(names).toEqual(['grouchy', 'guard']);
    for (const id of names) order(start, `attack ligny vandamme ${id}`);
    // Two full corps fill the road.
    expect(couldJoin(start, 'ligny', ['vandamme', 'guard'])).toEqual([]);
  });

  it('judges an attack before it is ordered, without changing anything', () => {
    const start = createCampaign(1), copy = structuredClone(start);
    const one = outlook(start, 'ligny', ['vandamme']), two = outlook(start, 'ligny', ['vandamme', 'guard']);
    if (typeof one === 'string' || typeof two === 'string') throw new Error('refused');
    expect(two.alone).toBeGreaterThan(one.alone);
    expect(two.canFallBack).toBe(true);
    expect(outlook(start, 'nivelles', ['erlon'])).toMatch(/track/);
    expect(start).toEqual(copy);
  });

  it('counts the help that a defender can call in', () => {
    const attacked = played.find(s => s.pending?.kind === 'attack' && possibleSupport(s).length > 0)!;
    const [helper] = possibleSupport(attacked);
    const alone = defence(attacked, []) as number, helped = defence(attacked, [helper.id]) as number;
    expect(helped).toBeLessThan(alone);
    expect(attackerChance(order(attacked, `stand ${helper.id}`))).toBe(helped);
    expect(defence(attacked, [helper.id, helper.id])).toMatch(/only once/);
  });
});

describe('playing against the computer', () => {
  it('shows every move of the computer and ends where the terminal game ends', () => {
    for (const side of [1, 2] as const) {
      const session: Session = { campaign: side === 2 ? order(createCampaign(5), 'end') : createCampaign(5), side, battle: null };
      const moves = [...computerMoves(session)];
      expect(moves.length).toBeGreaterThan(0);
      let state = session.campaign;
      for (const m of moves) {
        expect(toAct(state)).toBe(other(side));
        state = order(state, m.order);
        expect(m.campaign).toEqual(state);
      }
      expect(isPlayersMove({ ...session, campaign: state })).toBe(true);
      expect(waitForPlayer(session).session.campaign).toEqual(state);
    }
  });

  it('gives the same result whether a battle is resolved or watched on the battlefield', () => {
    const state = played.find(s => s.pending?.kind === 'battle')!;
    expect(concludeBattle(state, pendingBattle(state))).toBeNull();
    expect(concludeBattle(state, autoResolve(pendingBattle(state)))).toEqual(order(state, 'auto'));
  });
});

describe('saved operations', () => {
  const memory = () => {
    const kept = new Map<string, string>();
    return { kept, getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
  };

  it('come back as they were, in the middle of a battle too', () => {
    const store = memory();
    const campaign = played.find(s => s.pending?.kind === 'battle')!;
    const battle = applyCommands(pendingBattle(campaign), 'end').newState;
    const session: Session = { campaign, side: 2, battle };
    expect(writeSave(store, '1', session, 1234)).toBe(true);
    const back = readSave(store, '1')!;
    expect(back).toEqual({ savedAt: 1234, session: JSON.parse(JSON.stringify(session)) });
    expect(autoResolve(back.session.battle!)).toEqual(autoResolve(battle));
    expect(corpsAt(back.session.campaign, 'brussels')).toEqual(corpsAt(campaign, 'brussels'));
    expect(readSave(store, '2')).toBeNull();
    deleteSave(store, '1');
    expect(readSave(store, '1')).toBeNull();
  });

  it('go on without a battle that an older version of the game saved', () => {
    const store = memory();
    const campaign = played.find(s => s.pending?.kind === 'battle')!;
    const { timeline, ...older } = pendingBattle(campaign);
    writeSave(store, '1', { campaign, side: 2, battle: older as typeof older & { timeline: typeof timeline } }, 0);
    const { session } = readSave(store, '1')!;
    expect(session.battle).toBeNull();
    expect(session.campaign.pending?.kind).toBe('battle');
  });

  it('are ignored if they cannot be read, and a full storage is reported', () => {
    const store = memory();
    for (const rubbish of ['', 'nonsense', '{}', '{"side":3}', '{"side":1,"campaign":"{}"}']) {
      store.setItem('regiments.campaign.auto', rubbish);
      expect(readSave(store, 'auto'), rubbish).toBeNull();
    }
    const full = { ...store, setItem: () => { throw new Error('full'); } };
    expect(writeSave(full, 'auto', { campaign: createCampaign(1), side: 1, battle: null }, 0)).toBe(false);
  });
});
