import { canWinByHolding, objectivesHeld, ownerAt, shareLost, sideStats } from '../game/battle';
import { breakWarning, describeGround, waysToWin } from '../game/describe';
import { describeIdle, DOCTRINES, doctrineOf, idleRegiments, SUPPLY_NODE_BONUS, UNIT_COSTS } from '../game/engine';
import { GameState, Regiment, Side, Tile } from '../game/types';
import { whoIsWho } from './persona';

export const MAX_ITERATIONS = 5;

const percent = (share: number) => `${Math.round(share * 100)}%`;

const GLYPHS: Record<Tile['terrain'], string> = {
  grass: '.', road: '=', forest: 'F', mountain: 'H', river: '~', buildings: 'B', supply_node: 'S', capture_point: 'X', command_center: '?',
};

/** The battlefield drawn with one character per tile. */
export const drawGround = ({ map }: Pick<GameState, 'map'>): string => `x = column 0-19 west to east, y = row 0-19 north to south
. open field, = road (0.5 MP), F forest, H hills (2 MP), ~ river (3 MP), B village, S supply node, X objective, 1/2 Command Center of that player
      ${'0'.repeat(10)}${'1'.repeat(10)}
      ${'0123456789'.repeat(2)}
${map.map((row, y) => `y=${String(y).padStart(2)}  ${row.map(t => (t.terrain === 'command_center' ? t.owner : GLYPHS[t.terrain])).join('')}`).join('\n')}`;

/** What does not change during a turn: why this battle is fought, how to win it, and the ground. */
export const describeBattle = (state: GameState, side: Side): string => {
  const { terms } = state;
  const { name, task } = terms.armies[side];
  // Named only when a side has a special army, so that the usual battles read as they always did.
  const special = [1, 2].some(p => doctrineOf(state, p) !== 'balanced');
  return `--- BRIEFING: ${terms.title} ---
${terms.situation}
You command ${name} (Player ${side}). ${task}

You win if you do any ONE of these:
${waysToWin(state, side).map(w => `- ${w}`).join('\n')}
The enemy wins by doing any one of these:
${waysToWin(state, side === 1 ? 2 : 1).map(w => `- ${w.replace(/\byour\b/g, 'their').replace(/\byou\b/g, 'they').replace('the enemy army: it gives way once it has lost', 'your army: it gives way once it has lost').replace('every enemy regiment', 'all your regiments').replace('the enemy Command Center', 'your Command Center').replace('than the enemy', 'than you')}`).join('\n')}
${breakWarning(state, side)}
${special ? `Armies: ${[1, 2].map(p => `Player ${p} has the ${DOCTRINES[doctrineOf(state, p)].name}`).join(', ')}.\n` : ''}${terms.economy === 'supply'
    ? `This battle uses SUPPLY: raise new regiments with spawn <type>. They cost ${Object.entries(UNIT_COSTS).map(([type, cost]) => `${type} ${cost}`).join(', ')}.`
    : 'This battle uses RESERVES: there is no supply. Bring on your named reserves with spawn <reserve id> once they have arrived.'}

--- MAP ---
${drawGround(state)}

--- THE SAME GROUND ROW BY ROW (every tile that is not listed is open field; x ranges include both ends) ---
${describeGround(state)}`;
};

const describeRegiment = (r: Regiment) => [
  `${r.id}: ${r.name}, ${r.type} at ${r.x}:${r.y}, facing ${r.facing}, men ${r.men}/${r.maxMen}, MP ${r.mp}/${r.maxMp}, range ${r.range}`,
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
  const holding = (owner: number | null) => (owner === null ? 'nobody owns it' : owner === side ? 'yours' : 'held by the enemy');
  for (const o of terms.objectives) lines.push(`${o.name} (${o.x}:${o.y}): ${holding(ownerAt(state, o))}`);
  const holder = state.capturePointOwner;
  if (holder !== null && canWinByHolding(state, holder)) {
    lines.push(`${holder === side ? 'You have' : 'The enemy has'} held ${objectivesHeld(state, holder) > 1 ? 'every objective' : 'it'} for ${state.capturePointTurns} of ${terms.holdTurns} turns.`);
  }
  if (terms.attacker === null && terms.turnLimit !== null) {
    lines.push(`Points for ground held: you ${state.groundHeld[side]}, the enemy ${state.groundHeld[foe]}.`);
  }
  const strength = (owner: Side) => {
    const s = sideStats(state, owner);
    return `${s.regiments} regiments with ${s.men} men, ${percent(shareLost(state, owner))} of the men lost`;
  };
  lines.push(`Strength: you ${strength(side)}; the enemy ${strength(foe)}.`);
  if (terms.economy === 'supply') {
    lines.push(`Supply: you ${state.supply[side]}, the enemy ${state.supply[foe]}.`);
    const nodes = state.map.flat().filter(t => t.terrain === 'supply_node').map(t => `${t.x}:${t.y} ${holding(ownerAt(state, t))}`);
    if (nodes.length) lines.push(`Supply nodes (+${SUPPLY_NODE_BONUS} supply a turn each; move onto one to take it): ${nodes.join(', ')}.`);
  } else {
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
 * The regiments that have done nothing yet this turn. Against a person the general has to account
 * for each of them before it can end its turn, so that no part of its army is forgotten.
 */
const describeUnused = (state: GameState, against: PromptOptions['against'], last: boolean): string => {
  const idle = idleRegiments(state, state.currentPlayer);
  if (against !== 'human') {
    return idle.length
      ? `Regiments that have not moved or fought yet this turn: ${idle.map(r => `${r.id} (${r.mp} MP)`).join(', ')}.`
      : 'Every regiment has acted this turn.';
  }
  if (!idle.length) return 'ROLL CALL: every regiment has acted or been told to hold. Finish with `end` once you are done.';
  return `ROLL CALL (\`ls idle\`): ${idle.length} regiment${idle.length === 1 ? '' : 's'} not used yet this turn. Give each an order or \`hold\` it; ${
    last ? 'this is your last reply, so the turn ends whatever you leave undone.' : '`end` is refused while any remain.'}
${idle.map(r => `- ${describeIdle(state, r)}`).join('\n')}`;
};

export interface PromptOptions {
  /** Who commands the enemy. A person punishes regiments that are left idle, so against one there is a roll call. */
  against: 'human' | 'machine';
  /** Whether the general knows itself and its enemy by name. */
  inCharacter: boolean;
}

/**
 * The message for one iteration of an AI turn. The briefing is sent once per
 * turn, because the chat remembers it for the iterations that follow.
 */
export const buildPrompt = (state: GameState, iteration: number, results: string, { against, inCharacter }: PromptOptions): string => {
  const side: Side = state.currentPlayer === 1 ? 1 : 2;
  const first = iteration === 0, last = iteration === MAX_ITERATIONS - 1;
  const thoughts = first ? ownThoughts(state, side) : '';
  const commands = first ? state.cliHistory.slice(0, 10).join('\n') : '';
  return [
    first && describeBattle(state, side),
    thoughts && `YOUR PREVIOUS DISPATCHES:\n${thoughts}`,
    results && `RESULTS OF YOUR COMMANDS SO FAR THIS TURN:\n${results}`,
    describeSituation(state, side),
    commands && `--- LAST COMMANDS OF BOTH SIDES (newest first) ---\n${commands}`,
    `${inCharacter ? whoIsWho(state, side) : `You are Player ${side}.`} Turn ${state.turn}, iteration ${iteration + 1} of ${MAX_ITERATIONS}.
Reply with a short dispatch (2-5 sentences: your plan for this turn), then ONE code block with your commands.
- The commands run in order, and you will see their results in the next iteration.
- Every regiment's MP refills each turn, and MP you leave unused is lost.
- \`end\` ends your turn at once and any command after it is ignored. ${last ? 'This is your last iteration: finish with `end`.' : 'Add it as the last command only once every regiment has done what you want this turn.'}`,
    (against === 'human' || !first) && describeUnused(state, against, last),
  ].filter(Boolean).join('\n\n');
};
