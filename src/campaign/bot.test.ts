import { describe, expect, it } from 'vitest';
import { attackerChance, characterOf, judge, playOut, weigh } from './bot';
import { applyOrders, saveCampaign } from './commands';
import { createCampaign, isArmyBroken } from './rules';
import { Session } from './play';
import { enter, situation, waitForPlayer } from './terminal';
import { Campaign } from './types';

/*
 * That bots finish a hundred operations is checked by `npm run operations`.
 * Here they only play a few, or the tests would take too long.
 */
describe('two bots', () => {
  it.each([1, 2, 3])('finish operation %i without an order that is refused', seed => {
    // playOut throws if an order is refused.
    const end = playOut(createCampaign(seed));
    expect(end.result).not.toBeNull();
    expect(end.pending).toBeNull();
    for (const c of end.corps) for (const r of c.regiments) {
      expect(r.men).toBeGreaterThanOrEqual(0);
      expect(r.men + r.stragglers).toBeLessThanOrEqual(r.full);
    }
    const bothBroken = [1, 2].some(side => end.operation.armies.filter(a => a.side === side).every(a => isArmyBroken(end, a.id)));
    if (bothBroken) expect(end.result!.level).toBe('decisive');
  }, 30000);

  it('play the same operation the same way twice', () => {
    expect(saveCampaign(playOut(createCampaign(4)))).toBe(saveCampaign(playOut(createCampaign(4))));
  }, 30000);
});

describe('one bot', () => {
  const at = (text: string): Campaign => {
    let state = createCampaign(1);
    for (const line of text.split('\n')) {
      const answer = applyOrders(state, line);
      expect(answer.error).toBeNull();
      state = answer.state;
    }
    return state;
  };

  it('does not change the campaign by thinking about it', () => {
    const state = createCampaign(1), before = saveCampaign(state);
    weigh(state);
    expect(saveCampaign(state)).toBe(before);
  });

  it('knows who is likely to win a battle', () => {
    expect(attackerChance(at('attack ligny grouchy\nstand'))).toBeLessThan(0.05);
    expect(attackerChance(at('attack ligny vandamme guard\nstand'))).toBeGreaterThan(0.5);
  });

  it('knows that a corps has to rest after a forced march', () => {
    const state = at('march reille quatre-bras\nforce reille genappe');
    const rested = { ...state, corps: state.corps.map(c => ({ ...c, tired: false })) };
    expect(judge(state, 2, characterOf(state, 2))).toBeLessThan(judge(rested, 2, characterOf(state, 2)));
  });

  it('does not order an attack that cannot succeed', () => {
    expect(weigh(createCampaign(1), undefined, 0).map(p => p.orders.join())).not.toContain('attack ligny grouchy');
  });
});

describe('the terminal game', () => {
  const start = (seed: number, side: 1 | 2): Session => waitForPlayer({ campaign: createCampaign(seed), side, battle: null }).session;
  /** What was typed has to be understood. */
  const type = (session: Session, text: string): Session => {
    const answer = enter(session, text);
    expect(answer.error).toBeNull();
    return answer.session;
  };

  it('lets the computer move first when the player has the Coalition', () => {
    const session = start(1, 1);
    expect(session.campaign.pending ?? session.campaign.side).not.toBe(2);
    expect(situation(session).join('\n')).toMatch(/Coalition/);
  });

  it('comes back to the player after the computer has moved', () => {
    const { campaign } = type(start(1, 2), 'end');
    expect(campaign.pending || campaign.side === 2).toBeTruthy();
  });

  it('lets the player fight a battle himself and takes the result along', () => {
    // Alone, Vandamme does not frighten the Prussians away.
    let session = type(start(1, 2), 'attack ligny vandamme');
    expect(session.campaign.pending?.kind).toBe('battle');
    expect(situation(session).join('\n')).toMatch(/about to begin/);
    session = type(session, 'fight');
    expect(session.battle!.currentPlayer).toBe(2);
    expect(enter(session, 'mv nobody 1:1').error).toBeTruthy();
    session = type(type(session, 'end'), 'auto');
    expect(session.battle).toBeNull();
    expect(session.campaign.battles).toHaveLength(1);
  }, 30000);

  it('says what is not possible', () => {
    expect(enter(start(1, 2), 'fight').error).toMatch(/no battle/);
    expect(enter(start(1, 2), 'march zieten ligny').error).toMatch(/not yours/);
  });
});
