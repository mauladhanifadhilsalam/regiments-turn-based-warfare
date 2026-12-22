import { getResult } from '../game/battle';
import { GameState, Side } from '../game/types';
import { giveOrders } from './bot';
import { applyOrders } from './commands';
import { finishBattle, other, sideName, toAct } from './rules';
import { Campaign } from './types';

/*
 * One person against the computer. The terminal game and the campaign screen
 * both play through this, so that the same orders lead to the same operation.
 */

export interface Session {
  campaign: Campaign;
  /** The side the player commands. The computer has the other one. */
  side: Side;
  /** The battle the player is fighting himself. */
  battle: GameState | null;
}

/** Whether the player has something to decide. Battles always wait for him, whoever attacked. */
export const isPlayersMove = ({ campaign, side }: Session) =>
  campaign.result !== null || toAct(campaign) === side || campaign.pending?.kind === 'battle';

export interface ComputerMove {
  order: string;
  campaign: Campaign;
  output: string[];
}

/** What the computer does until the player has something to decide, one order at a time. */
export function* computerMoves(session: Session): Generator<ComputerMove, void, void> {
  let { campaign } = session;
  const from = campaign.dispatches.length;
  const done = () => isPlayersMove({ ...session, campaign });
  while (!done()) {
    const speaker = giveOrders(campaign);
    for (let step = speaker.next(); step.done !== true && !done(); step = speaker.next(campaign)) {
      const answer = applyOrders(campaign, step.value);
      if (answer.error) throw new Error(`The computer was refused "${step.value}": ${answer.error}`);
      const idle = step.value === 'end' && campaign.dispatches.length === from;
      campaign = answer.state;
      yield { order: step.value, campaign, output: [...(idle ? [`${sideName(campaign, other(session.side))} stay where they are.`] : []), ...answer.output] };
    }
  }
}

/** Takes the result of a battle back to the campaign, or returns null if the battle is not over. */
export const concludeBattle = (campaign: Campaign, battle: GameState): Campaign | null => {
  const result = getResult(battle);
  return result && finishBattle(campaign, result);
};
