import { canWinByHolding, objectivesHeld, ownerAt, shareLost } from '../game/battle';
import { breakWarning, describeGround, waysToWin } from '../game/describe';
import { GameState, Regiment, Side } from '../game/types';

export const MAX_ITERATIONS = 5;

const percent = (share: number) => `${Math.round(share * 100)}%`;

/** What does not change during a turn: why this battle is fought, how to win it, and the ground. */
export const describeBattle = (state: GameState, side: Side): string => {
  const { terms } = state;
  const { name, task } = terms.armies[side];
  return `--- BRIEFING: ${terms.title} ---
${terms.situation}
You command ${name} (Player ${side}). ${task}

You win if you do any ONE of these:
${waysToWin(state, side).map(w => `- ${w}`).join('\n')}
The enemy wins by doing any one of these:
${waysToWin(state, side === 1 ? 2 : 1).map(w => `- ${w.replace(/\byour\b/g, 'their').replace(/\byou\b/g, 'they').replace('the enemy army: it gives way once it has lost', 'your army: it gives way once it has lost').replace('every enemy regiment', 'all your regiments').replace('the enemy Command Center', 'your Command Center').replace('than the enemy', 'than you')}`).join('\n')}
${breakWarning(state, side)}
${terms.economy === 'supply'
    ? 'This battle uses SUPPLY: raise new regiments with spawn <type>.'
    : 'This battle uses RESERVES: there is no supply. Bring on your named reserves with spawn <reserve id> once they have arrived.'}

--- GROUND (every tile that is not listed is grass; x ranges include both ends) ---
${describeGround(state)}`;
};

const describeRegiment = (r: Regiment) => [
  `${r.id}: ${r.type} at ${r.x}:${r.y}, facing ${r.facing}, men ${r.men}/${r.maxMen}, MP ${r.mp}/${r.maxMp}, range ${r.range}`,
  r.isEntrenched && 'entrenched',
  r.isBoxFormation && 'in box formation',
  r.isPalisaded && 'behind palisades',
  r.hasAttacked && 'has attacked',
].filter(Boolean).join(', ');

/** Where the battle stands right now, as one side sees it. */
export const describeSituation = (state: GameState, side: Side): string => {
  const { terms } = state;
  const foe: Side = side === 1 ? 2 : 1;
  const lines = [`--- SITUATION (turn ${state.turn}${terms.turnLimit ? ` of ${terms.turnLimit}` : ''}) ---`];
  for (const o of terms.objectives) {
    const owner = ownerAt(state, o);
    lines.push(`${o.name} (${o.x}:${o.y}): ${owner === null ? 'nobody owns it' : owner === side ? 'yours' : 'held by the enemy'}`);
  }
  const holder = state.capturePointOwner;
  if (holder !== null && canWinByHolding(state, holder)) {
    lines.push(`${holder === side ? 'You have' : 'The enemy has'} held ${objectivesHeld(state, holder) > 1 ? 'every objective' : 'it'} for ${state.capturePointTurns} of ${terms.holdTurns} turns.`);
  }
  if (terms.attacker === null && terms.turnLimit !== null) {
    lines.push(`Points for ground held: you ${state.groundHeld[side]}, the enemy ${state.groundHeld[foe]}.`);
  }
  lines.push(`Men lost: you ${percent(shareLost(state, side))}, the enemy ${percent(shareLost(state, foe))}.`);
  if (terms.economy === 'supply') lines.push(`Supply: you ${state.supply[side]}, the enemy ${state.supply[foe]}.`);
  else {
    const waiting = state.reserves[side].map(({ regiment: r, arrives }) => `${r.id} (${r.type}, ${arrives <= state.turn ? 'READY, use spawn' : `turn ${arrives}`})`);
    lines.push(`Your reserves: ${waiting.length ? waiting.join(', ') : 'none left'}.`);
  }
  const army = (owner: number) => state.regiments.filter(r => r.owner === owner).map(describeRegiment).join('\n') || 'none on the field';
  return `${lines.join('\n')}

--- YOUR REGIMENTS ---
${army(side)}

--- ENEMY REGIMENTS ---
${army(foe)}

--- RECENT BATTLEFIELD LOGS (newest first) ---
${state.battlefieldLogs.slice(0, 10).join('\n')}`;
};

/** The general's own last thoughts. The enemy's are private, so they are never included. */
export const ownThoughts = (state: GameState, side: Side) =>
  state.monologueHistory.filter(m => m.player === side).slice(-2).map(m => `Turn ${m.turn}: ${m.text}`).join('\n');

/**
 * The message for one iteration of an AI turn. The briefing is sent once per
 * turn, because the chat remembers it for the iterations that follow.
 */
export const buildPrompt = (state: GameState, iteration: number, results: string): string => {
  const side: Side = state.currentPlayer === 1 ? 1 : 2;
  const thoughts = iteration === 0 ? ownThoughts(state, side) : '';
  return [
    iteration === 0 && describeBattle(state, side),
    thoughts && `YOUR PREVIOUS STRATEGIC THOUGHTS:\n${thoughts}`,
    results && `RESULTS OF YOUR PREVIOUS ACTIONS THIS TURN:\n${results}`,
    describeSituation(state, side),
    `You are Player ${side}. This is iteration ${iteration + 1} of ${MAX_ITERATIONS} for your turn.
Analyze the situation and provide your commands.
IMPORTANT: You MUST end your turn with 'end' when you are satisfied or if you have no more actions to take. If this is your ${MAX_ITERATIONS}th iteration, you MUST issue 'end'.`,
  ].filter(Boolean).join('\n\n');
};
