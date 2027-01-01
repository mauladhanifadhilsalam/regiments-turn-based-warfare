import { Battle, GameEvent, GameState } from './types';
import {
  Dice, NATIONS, advantages, bumpTally, choosesArrival, describeIdle, idleRegiments, isAiPlayer, nationOf, playerHere, rangeAt,
} from './engine';
import { Order, Outcome, Refusal, giveOrder, ownRegiment } from './orders';
import { UNITS, parseUnitType, unitTypesFor } from './units';

/*
 * The command line of a person or an AI general: words in, orders and answers out. What an
 * order does is up to the rulebook (`orders.ts`).
 */

/** Commands that only show information, so they also work on an AI general's turn. */
export const INFO_COMMANDS = ['help', 'status', 'whoami', 'ls', 'idle', 'export', 'clear'];

/** How many lines the command line remembers. */
const HISTORY_LINES = 50;

/** The commands in a text, one a line, without blank lines and what follows a `#`. */
const linesOf = (text: string) => text.split('\n').map(l => l.split('#')[0].trim()).filter(Boolean).map(line => {
  const [action, ...args] = line.toLowerCase().split(/\s+/);
  return { line, action, args };
});

/** Whether a text asks for more than information. */
export const givesOrders = (text: string) => linesOf(text).some(l => !INFO_COMMANDS.includes(l.action));

/** What came of a text on the command line. */
export interface Reply {
  state: GameState;
  /** What was typed and what the game answered, in order. */
  cli: string[];
  /** Whether what stood on the command line before is to go. */
  cleared: boolean;
  /** The new lines of the battle log, in order. */
  log: string[];
  events: GameEvent[];
  /** Why the last command run was refused; those after it were not looked at. */
  error: string | null;
}

interface Options {
  /** An AI general is on its last reply of the turn, when its `end` always goes through. */
  finalIteration?: boolean;
  /** Saves the logs to a file. */
  exportLogs?: () => void;
}

/** Runs the commands in a text, up to the first that is refused, that ends the turn or that wins the battle. */
export const runCommands = (state: GameState, text: string, { roll, ...opts }: Options & { roll?: Dice } = {}): Reply => {
  const run = commandsIn(state, text, opts);
  let next = run.next();
  while (next.done !== true) next = run.next(orderOnScreen(next.value.state, next.value.order, roll));
  return next.value;
};

/**
 * The same, without giving the orders in it: each is handed out with the battle it is for, and what
 * became of it is taken back. So they can also go to a server, and be answered some time later.
 */
export function* commandsIn(state: GameState, text: string, opts: Options = {}): Generator<{ state: GameState; order: Order }, Reply, Refusal | Outcome<GameState>> {
  const cli: string[] = [], log: string[] = [], events: GameEvent[] = [];
  let now = state, cleared = false, error: string | null = null;

  for (const { line, action, args } of linesOf(text)) {
    cli.push(`> ${line}`);
    if (action === 'clear') {
      now = { ...now, cliHistory: [], battlefieldLogs: [] };
      cleared = true;
      cli.length = 0;
      continue;
    }
    if (action === 'export') {
      opts.exportLogs?.();
      cli.push('Logs exported to file.');
      continue;
    }
    const told = answer(now, action, args);
    if (Array.isArray(told)) { cli.push(...told); continue; }
    if (told) { error = told.error; break; }

    if (action === 'sel') {
      const unit = ownRegiment(now, args[0] ?? '');
      if ('error' in unit) { error = unit.error; break; }
      now = { ...now, selectedUnitId: unit.id };
      cli.push(`Selected [${unit.id}] ${unit.name}.`);
      continue;
    }

    const order = readOrder(now, action, args);
    if ('error' in order) { error = order.error; break; }
    if (order.type === 'end' && !opts.finalIteration) {
      const idle = forgotten(now);
      if (idle.length) { cli.push(...idle); break; }
    }
    const done = yield { state: now, order };
    if ('error' in done) { error = done.error; break; }
    now = done.state;
    log.push(...done.log);
    events.push(...done.events);
    cli.push(done.note);
    // The next player finds a clean command line, without what this one typed.
    if (order.type === 'end') return { state: now, cli, cleared, log, events, error };
    if (now.winner) break;
  }

  if (error && !now.winner) now = { ...now, tally: bumpTally(now.tally, now.currentPlayer, { ordersRejected: 1 }) };
  return { state: withReplies(now, cli), cli, cleared, log, events, error };
}

/** A screen with more on its command line: `lines` in order, the last of them on top. */
export const withReplies = (state: GameState, lines: string[]): GameState =>
  ({ ...state, cliHistory: [...[...lines].reverse(), ...state.cliHistory].slice(0, HISTORY_LINES) });

/** Gives an order at a screen: as the rulebook has it, and the next player starts with nobody selected and nothing typed. */
export const orderOnScreen = (state: GameState, order: Order, roll?: Dice) => {
  const done = giveOrder(state, order, roll);
  return 'error' in done || order.type !== 'end' ? done : { ...done, state: { ...done.state, selectedUnitId: null, cliHistory: [] } };
};

/**
 * Against a human, an AI general may not end its turn with regiments forgotten: it gets the roll
 * call back and uses its next reply to give them orders (or `hold`).
 */
const forgotten = (state: GameState): string[] => {
  const idle = state.gameMode === 'versus' && isAiPlayer(state, state.currentPlayer) ? idleRegiments(state, state.currentPlayer) : [];
  return idle.length ? [
    `TURN NOT ENDED: ${idle.length} regiment${idle.length === 1 ? ' has' : 's have'} neither moved nor fought this turn. Give each an order (march, attack, turn, entrench, square), or \`hold <id>\` to keep it in place on purpose, then \`end\` again:`,
    ...idle.map(r => `- ${describeIdle(state, r)}`),
  ] : [];
};

/** A tile written as `<x>:<y>`. */
const spotOf = (word = '') => {
  const [x, y, more] = word.split(':').map(n => parseInt(n));
  return more === undefined && Number.isInteger(x) && Number.isInteger(y) ? { x, y } : null;
};

const TURNS = { rtr: 'right', rtl: 'left', rlt: 'left', rtn: 'north', rte: 'east', rts: 'south', rtw: 'west' } as const;

/** The order in a typed command, or what is wrong with it. */
const readOrder = (state: Battle, action: string, [unit = '', ...args]: string[]): Order | Refusal => {
  switch (action) {
    case 'end': return { type: 'end' };
    case 'mv': {
      const to = spotOf(args[0]);
      return to ? { type: 'mv', unit, to } : { error: 'Invalid coords. Usage: mv <id> <x>:<y>' };
    }
    case 'eg': return { type: 'eg', unit, target: args[0] ?? '' };
    case 'ent': case 'box': case 'pal': case 'hold': return { type: action, unit };
    case 'rtr': case 'rtl': case 'rlt': case 'rtn': case 'rte': case 'rts': case 'rtw': return { type: 'face', unit, facing: TURNS[action] };
    case 'spawn': {
      const nation = nationOf(state, state.currentPlayer), words = [unit, ...args];
      const spot = /^\d+:\d+$/.test(words[words.length - 1]) ? spotOf(words.pop()) : null;
      const name = words.join('_'), kind = parseUnitType(name, nation);
      if (!kind) return { error: `Invalid unit type: ${name}. Use: ${unitTypesFor(nation).join(', ').replace(/, ([^,]*)$/, ' or $1')}.` };
      return spot ? { type: 'spawn', kind, at: spot } : { type: 'spawn', kind };
    }
    default: return { error: `Unknown command: ${action}. Type 'help' for the list.` };
  }
};

/** The answer to a request for information, or null if it is none. */
const answer = (state: GameState, action: string, args: string[]): string[] | Refusal | null => {
  const me = playerHere(state), nation = nationOf(state, me), mine = unitTypesFor(nation), { map, regiments, supply } = state;
  switch (action) {
    case 'help': {
      const choosy = mine.filter(choosesArrival).map(t => UNITS[t].label);
      return [`Commands: ls [all|idle|types|map|supply|info <id>|tile <x>:<y>|costs], whoami, status, mv <id> <x>:<y>, eg <id> <targetId>, ent <id>, rtr <id>, rtl <id>, rlt <id>, box <id>, pal <id>, hold <id>, sel <id>, spawn <type>${choosy.length ? ` [<x>:<y> for ${choosy.join(' and ')}]` : ''}, end, clear, help, export`];
    }
    case 'whoami': return [`You are Player ${me} (${NATIONS[nation].adjective}). Supply: ${supply[me]}`];
    case 'status': return [
      `Turn: ${state.turn} | Player: ${me} | Supply: ${supply[me]}`,
      state.capturePointOwner ? `Capture Point: Player ${state.capturePointOwner} (${state.capturePointTurns}/5)` : 'Capture Point: Neutral',
    ];
    case 'idle': {
      const idle = idleRegiments(state, me);
      return idle.length
        ? [`--- Regiments not yet used this turn (${idle.length}) ---`, ...idle.map(r => describeIdle(state, r))]
        : ['Every regiment has moved, fought, dug in, formed square or been told to hold.'];
    }
    case 'ls': break;
    default: return null;
  }

  switch (args[0]) {
    case 'idle': return answer(state, 'idle', []);
    case 'all': return ['--- All Regiments ---', ...regiments.map(r => `[${r.id}] ${r.name} (P${r.owner}) at (${r.x},${r.y})`)];
    case 'types': return [`Unit Types: ${mine.join(', ')}`];
    case 'map': return [
      '--- Strategic Map ---',
      ...map.flat().filter(t => t.terrain === 'command_center' || t.terrain === 'supply_node' || t.terrain === 'capture_point')
        .map(t => `${t.terrain.replace('_', ' ')} at (${t.x},${t.y}) Owner: P${t.owner || 0}`),
    ];
    case 'supply': return [`Supply - P1: ${supply[1]} | P2: ${supply[2]}`];
    case 'info': {
      const r = regiments.find(o => o.id === args[1]);
      if (!r) return { error: `Unit "${args[1] ?? ''}" not found.` };
      return [
        `--- Unit Info: ${r.id} ---`,
        `${r.name} (${UNITS[r.type].label})`,
        `Pos: (${r.x},${r.y}) | Men: ${r.men} | MP: ${r.mp}/${r.maxMp}`,
        `Atk: ${r.attack} | Range: ${rangeAt(r, map)} | Facing: ${r.facing}`,
        ...advantages(state, r),
      ];
    }
    case 'tile': {
      const spot = spotOf(args[1]);
      if (!spot) return { error: 'Usage: ls tile <x>:<y>' };
      const tile = map[spot.y]?.[spot.x];
      if (!tile) return { error: `Tile (${spot.x},${spot.y}) not found.` };
      return [`--- Tile Info: (${spot.x},${spot.y}) ---`, `Terrain: ${tile.terrain.replace('_', ' ')}`, ...(tile.owner ? [`Owner: P${tile.owner}`] : [])];
    }
    case 'costs': return ['--- Unit Costs ---', ...mine.map(t => `${UNITS[t].label}: ${UNITS[t].cost} supply${UNITS[t].limit ? ` (at most ${UNITS[t].limit} in the field at once)` : ''}`)];
    default: return ['--- Your Regiments ---', ...regiments.filter(r => r.owner === me).map(r => `[${r.id}] ${r.name} (${UNITS[r.type].label}) at (${r.x},${r.y}) MP:${r.mp}`)];
  }
};
