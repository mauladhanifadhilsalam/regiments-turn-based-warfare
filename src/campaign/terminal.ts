import { botTurn } from '../game/bot';
import { applyCommands } from '../game/commands';
import { describeGround, waysToWin } from '../game/describe';
import { autoResolve, tryBattle } from '../game/resolve';
import { GameState, Side } from '../game/types';
import { applyOrders, CampaignAnswer, describeStatus } from './commands';
import { computerMoves, concludeBattle, Session } from './play';
import { nameOf, other, pendingBattle, regionOf, sideName, toAct } from './rules';
import { Campaign } from './types';

/*
 * An operation against the computer, played with text only. This part knows
 * nothing about screens and files, so that it can be tested. The rest is in
 * scripts/campaign.ts.
 */

export interface Answer {
  session: Session;
  output: string[];
  error: string | null;
}

const TRIALS = 20;

const BATTLE_HELP = `odds       fight this battle ${TRIALS} times on paper, and see how often each side wins
fight      command your army in this battle yourself
auto       let two computer generals fight it`;

const FIGHT_HELP = `Give the orders of a normal battle: mv, eg, ent, ... and end. "help" lists them all, "ls map" and "ls all" show the field.
odds       what computer generals would make of the battle from here
auto       let them finish it`;

const describeOdds = (campaign: Campaign, battle: GameState): string[] => {
  const { wins, draws, lost } = tryBattle(battle, TRIALS);
  const line = (side: Side) => `${sideName(campaign, side)} win ${wins[side]} of ${TRIALS} and lose ${Math.round(lost[side] * 100)}% of their men on average.`;
  return [line(1), line(2), ...(draws ? [`${draws} end without a winner.`] : [])];
};

/** What the player should see when it is his turn to say something. */
export const situation = ({ campaign, battle }: Session): string[] => {
  if (battle) return [`Battle turn ${battle.turn} of ${battle.terms.turnLimit}.`];
  const lines = describeStatus(campaign);
  if (campaign.pending?.kind !== 'battle') return lines;
  return [`The battle of ${regionOf(campaign, campaign.pending.region).name} is about to begin.`, ...BATTLE_HELP.split('\n')];
};

/** Lets the computer act until the player has something to decide. */
export const waitForPlayer = (session: Session): Answer => {
  let { campaign } = session;
  const output: string[] = [];
  for (const move of computerMoves(session)) {
    campaign = move.campaign;
    output.push(...move.output);
  }
  return { session: { ...session, campaign }, output, error: null };
};

/** Lets the computer move in a battle, and takes the result back to the campaign once it is over. */
const carryOn = (session: Session, output: string[]): Answer => {
  let battle = session.battle!;
  while (!battle.winner && battle.currentPlayer !== session.side) {
    const general = botTurn(battle);
    for (let step = general.next(); step.done !== true; step = general.next(battle)) {
      const { newState, logs } = applyCommands(battle, step.value);
      battle = newState;
      output.push(...logs.reverse());
    }
  }
  const campaign = concludeBattle(session.campaign, battle);
  if (!campaign) return { session: { ...session, battle }, output, error: null };
  const before = session.campaign.dispatches.length;
  output.push(...campaign.dispatches.slice(before));
  const next = waitForPlayer({ ...session, campaign, battle: null });
  return { ...next, output: [...output, ...next.output] };
};

/** Carries out what the player typed. */
export const enter = (session: Session, text: string): Answer => {
  const { campaign, battle, side } = session;
  const word = text.trim().toLowerCase();

  if (battle) {
    if (word === 'odds') return { session, output: describeOdds(campaign, battle), error: null };
    if (word === 'auto') return carryOn({ ...session, battle: autoResolve(battle) }, []);
    const { newState, logs, cli, error } = applyCommands(battle, text);
    // The first line of the answer only repeats the order.
    const output = [...cli.reverse().filter(l => !l.startsWith('> ')), ...logs.reverse(), ...(word === 'help' ? FIGHT_HELP.split('\n') : [])];
    if (error) return { session: { ...session, battle: newState }, output, error };
    return carryOn({ ...session, battle: newState }, output);
  }

  if (campaign.pending?.kind === 'battle') {
    if (word === 'odds') return { session, output: describeOdds(campaign, pendingBattle(campaign)), error: null };
    if (word === 'fight') {
      const field = pendingBattle(campaign);
      const output = [`You command ${nameOf(campaign, side)}. How you can win:`, ...waysToWin(field, side).map(w => `- ${w}`), 'The ground, everything else is grass:', describeGround(field), ...FIGHT_HELP.split('\n')];
      return carryOn({ ...session, battle: field }, output);
    }
    if (word === 'help') return { session, output: BATTLE_HELP.split('\n'), error: null };
  } else if (!campaign.result && toAct(campaign) !== side) {
    return { session, output: [], error: `${sideName(campaign, other(side))} are to act.` };
  } else if (word === 'auto' || word === 'fight' || word === 'odds') {
    return { session, output: [], error: 'There is no battle to fight.' };
  }

  const answer: CampaignAnswer = applyOrders(campaign, text);
  const next = waitForPlayer({ ...session, campaign: answer.state });
  return { session: next.session, output: [...answer.output, ...next.output], error: answer.error };
};
