import { armyLoss, menReady, RULES, stragglersOf, suppliedRegions } from '../../campaign/rules';
import { Campaign, Corps, Operation } from '../../campaign/types';
import { ARMY_COLOURS } from '../theme';

/** What fits on a counter: "Vandamme" for "Vandamme's III Corps", "Guard" for "The Imperial Guard". */
export const shortName = ({ name }: Corps) => name.match(/^(.+)'s /)?.[1] ?? name.split(' ').pop()!;

export const count = (n: number) => n.toLocaleString('en');
export const thousands = (n: number) => `${(n / 1000).toFixed(1)}k`;

export const armyColour = ({ armies }: Operation, id: string) => {
  const { side } = armies.find(a => a.id === id)!;
  return ARMY_COLOURS[side][armies.filter(a => a.side === side).findIndex(a => a.id === id) % 2];
};

export const isBroken = (state: Campaign, army: string) => armyLoss(state, army) >= RULES.armyBreak;

/** What a player should know about a corps besides its men, most urgent first. */
export const conditionOf = (state: Campaign, c: Corps): string[] => {
  const notes: string[] = [];
  if (!c.at) {
    return [c.arrives ? `Arrives on ${state.operation.turns[c.arrives.turn - 1]}` : menReady(c) ? 'Left with its broken army' : 'Destroyed'];
  }
  if (!suppliedRegions(state, c.side).has(c.at)) notes.push('Out of supply');
  if (c.surprisedUntil && c.surprisedUntil > state.turn) notes.push('Not aware of the war yet');
  if (c.halfway) notes.push(`Half way to ${state.operation.regions.find(r => r.id === c.halfway)!.name}`);
  if (c.tired) notes.push('Will rest next turn');
  if (c.side === state.side && !c.surprisedUntil) {
    if (c.marches) notes.push(c.cavalry ? `Can march ${c.marches} region${c.marches > 1 ? 's' : ''}` : 'Can march');
    else notes.push(c.busy ? 'Has marched' : 'Has to rest this turn');
  }
  if (stragglersOf(c)) notes.push(`${count(stragglersOf(c))} stragglers`);
  return notes;
};
