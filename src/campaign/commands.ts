import { getResult } from '../game/battle';
import { autoResolve } from '../game/resolve';
import { Side } from '../game/types';
import {
  armyLoss, attack, corpsAt, corpsOf, endTurn, finishBattle, giveWay, linkBetween, listed, march, mayGiveWay, menAtStart, menReady, neighbours,
  nameOf, pendingBattle, possibleSupport, Refusal, regionOf, retreat, RULES, sideName, stand, stragglersOf, suppliedRegions, toAct, turnName, waysOut,
} from './rules';
import { Campaign, Corps } from './types';

export const HELP = `march <corps> <region>              go to a region next door, or attack it if the enemy is there
force <corps> <region>              one more region now, but some fall behind, and the corps has to rest next turn
attack <region> <corps> [<corps>]   attack together from the regions around it; the first corps leads
stand [<corps>...]                  when attacked: fight, and call in corps from next door
yield <region>                      when attacked: fall back without a fight
retreat <region>                    after a defeat: choose where to go
auto                                let two computer generals fight the battle
end                                 end your turn
map | corps [<corps>] | region <region> | status | help`;

const count = (n: number) => n.toLocaleString('en');
const percent = (share: number) => `${Math.round(share * 100)}%`;

/** What became of a corps that is not on the map any more. */
const gone = (c: Corps) => (menReady(c) ? 'gone, because its army is broken' : 'destroyed');

const describeCorps = (state: Campaign, c: Corps): string => {
  const parts = [`${count(menReady(c))} of ${count(menAtStart(c))} men`];
  if (stragglersOf(c)) parts.push(`${count(stragglersOf(c))} stragglers`);
  if (c.at && !suppliedRegions(state, c.side).has(c.at)) parts.push('OUT OF SUPPLY');
  if (c.halfway) parts.push(`half way to ${regionOf(state, c.halfway).name}`);
  if (c.side === state.side && c.at && !c.marches) parts.push('has marched');
  return `[${c.id}] ${c.name}: ${parts.join(', ')}`;
};

const describeRegion = (state: Campaign, id: string): string[] => {
  const region = regionOf(state, id);
  const roads = neighbours(state, id).map(n => `${n}${linkBetween(state, id, n)!.track ? ' (track)' : ''}`);
  const depot = region.depot ? `, depot of ${nameOf(state, region.depot)}` : '';
  return [
    `${region.name} [${id}], held by ${nameOf(state, state.control[id])}${depot}. Next to ${roads.join(', ')}.`,
    ...corpsAt(state, id).map(c => `    ${describeCorps(state, c)}`),
  ];
};

const describeQuestion = (state: Campaign): string[] => {
  const { pending } = state;
  if (!pending) return [];
  const name = sideName(state, toAct(state));
  if (pending.kind === 'retreat') {
    return [`${name} must choose where ${listed(pending.corps.map(id => corpsOf(state, id).name))} retreat${pending.corps.length > 1 ? '' : 's'} to: ${pending.options.map(o => `retreat ${o}`).join(' | ')}`];
  }
  if (pending.kind === 'battle') return [`The battle of ${regionOf(state, pending.region).name} has to be fought: auto`];
  const help = possibleSupport(state).map(c => c.id);
  const out = mayGiveWay(state, pending.region, toAct(state)) ? waysOut(state, pending.region, toAct(state)) : [];
  return [
    `${name} are attacked at ${regionOf(state, pending.region).name} by ${listed(pending.attackers.map(a => corpsOf(state, a.corps).name))}.`,
    `They can fight with: stand${help.length ? ` [${help.join(' ')}]` : ''}${out.length ? `, or fall back with: ${out.map(o => `yield ${o}`).join(' | ')}` : ''}`,
  ];
};

export const describeStatus = (state: Campaign): string[] => {
  const { operation, result, turn } = state;
  const losses = [`Lost for good: ${listed(operation.armies.map(a => `${a.name.replace(/^The /, 'the ')} ${percent(armyLoss(state, a.id))}`))}. An army breaks at ${percent(RULES.armyBreak)}.`];
  if (result) return [`${result.reason} A ${result.level} victory for ${nameOf(state, result.winner)}.`, ...losses];
  return [`${turnName(state)} (turn ${turn} of ${operation.turns.length}). ${sideName(state, state.side)} to move.`, ...losses, ...describeQuestion(state)];
};

export interface CampaignAnswer {
  state: Campaign;
  /** What the commands had to say, in order. */
  output: string[];
  error: string | null;
}

/**
 * Runs one or more text commands, one per line, for the side that has to act.
 * This is the only way the campaign changes, apart from `finishBattle` after a
 * battle that was fought out. It stops at the first error, and also when it is
 * the other side's turn to give an order, so that nobody commands the enemy.
 */
export const applyOrders = (state: Campaign, text: string): CampaignAnswer => {
  const output: string[] = [];
  const actor: Side = toAct(state);
  const lines = text.split('\n').map(l => l.split('#')[0].trim().toLowerCase()).filter(Boolean);

  /** Finds a corps or a region by its id, or by the beginning of it if only one fits. */
  const find = (what: string, ids: string[], word: string | undefined): string => {
    if (!word) throw new Refusal(`Name a ${what}: ${ids.join(', ')}.`);
    const fits = ids.includes(word) ? [word] : ids.filter(id => id.startsWith(word));
    if (fits.length !== 1) throw new Refusal(`${fits.length ? `"${word}" could be ${listed(fits, 'or')}` : `There is no ${what} "${word}"`}. Use one of: ${ids.join(', ')}.`);
    return fits[0];
  };
  const region = (word: string | undefined) => find('region', state.operation.regions.map(r => r.id), word);
  const own = (word: string | undefined) => {
    const id = find('corps', state.corps.map(c => c.id), word);
    const corps = corpsOf(state, id);
    if (corps.side !== actor) throw new Refusal(`${corps.name} is not yours.`);
    if (!corps.at) throw new Refusal(corps.arrives ? `${corps.name} arrives on turn ${corps.arrives.turn}.` : `${corps.name} is ${gone(corps)}.`);
    return id;
  };

  const run = (line: string) => {
    const [action, ...words] = line.split(/\s+/);
    const before = state.dispatches.length;
    switch (action) {
      case 'help': output.push(...HELP.split('\n')); return;
      case 'status': output.push(...describeStatus(state)); return;
      case 'map': output.push(...state.operation.regions.flatMap(r => describeRegion(state, r.id))); return;
      case 'region': output.push(...describeRegion(state, region(words[0]))); return;
      case 'corps': {
        if (words[0]) {
          const corps = corpsOf(state, find('corps', state.corps.map(c => c.id), words[0]));
          output.push(describeCorps(state, corps), ...corps.regiments.map(r => `    ${r.id}: ${r.name}, ${r.type.replace('_', ' ')}, ${count(r.men)} men${r.stragglers ? `, ${count(r.stragglers)} stragglers` : ''}`));
          return;
        }
        for (const c of state.corps.filter(c => c.side === actor)) {
          output.push(`${describeCorps(state, c)}, ${c.at ? `in ${regionOf(state, c.at).name}` : c.arrives ? `arrives on turn ${c.arrives.turn} at ${regionOf(state, c.arrives.at[0]).name}` : gone(c)}`);
        }
        return;
      }
    }
    if (state.result) throw new Refusal('The operation is over.');
    switch (action) {
      case 'march': state = march(state, own(words[0]), region(words[1]), false); break;
      case 'force': state = march(state, own(words[0]), region(words[1]), true); break;
      case 'attack': state = attack(state, region(words[0]), words.length > 1 ? words.slice(1).map(own) : [own(undefined)]); break;
      case 'stand': state = stand(state, words.map(own)); break;
      case 'yield': state = giveWay(state, region(words[0])); break;
      case 'retreat': state = retreat(state, region(words[0])); break;
      case 'auto': state = finishBattle(state, getResult(autoResolve(pendingBattle(state)))!); break;
      case 'end': state = endTurn(state); break;
      default: throw new Refusal(`Unknown command "${action}". Use help.`);
    }
    output.push(...state.dispatches.slice(before));
  };

  for (const [i, line] of lines.entries()) {
    try {
      run(line);
    } catch (e) {
      if (!(e instanceof Refusal)) throw e;
      return { state, output, error: e.message };
    }
    // After "end", an attack or a lost battle, the next word is the other side's.
    const passed = toAct(state) !== actor || (line === 'end');
    if (passed && i < lines.length - 1) {
      output.push(`Not carried out, because it is no longer your turn to give orders: ${lines.slice(i + 1).join('; ')}`);
      break;
    }
  }
  return { state, output, error: null };
};

// -- saving --------------------------------------------------------------------

const FORMAT = 'regiments-campaign-1';

export const saveCampaign = (state: Campaign): string => JSON.stringify({ format: FORMAT, state });

/** Reads a saved campaign. Throws an error with a readable message if it is not one. */
export const loadCampaign = (text: string): Campaign => {
  let saved: { format?: string; state?: Campaign };
  try {
    saved = JSON.parse(text);
  } catch {
    throw new Error('This is not a saved campaign.');
  }
  if (saved?.format !== FORMAT || !saved.state) throw new Error('This is not a saved campaign, or it comes from another version of the game.');
  return saved.state;
};

