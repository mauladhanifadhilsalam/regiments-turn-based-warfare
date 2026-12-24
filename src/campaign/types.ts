import { Side, UnitType } from '../game/types';

/** What the ground in a region is like. The same region always has the same battlefield. */
export interface Ground {
  seed: number;
  /** What the battle is about, read after "the", for example "Crossroads". */
  objective: string;
  /** Number of woods, of hills, and of tiles with houses around the objective. */
  woods: number;
  hills: number;
  houses: number;
  /** The side of the field a river runs on, if there is one. */
  river?: 'west' | 'east';
}

export interface Region {
  id: string;
  name: string;
  /** Where it lies on the campaign map: x to the east, y to the south. */
  x: number;
  y: number;
  /** The side that brings its supplies in here. */
  depot?: Side;
  ground: Ground;
}

export interface Link {
  between: [string, string];
  /** A track takes two turns and carries no supplies. */
  track?: boolean;
}

/** An army is one or more corps that break together. A side can have several. */
export interface Army {
  id: string;
  name: string;
  side: Side;
  /** Who leads it into battle. */
  general: string;
}

/** Everything about an operation that does not change while it is played. */
export interface Operation {
  id: string;
  title: string;
  situation: string;
  sides: { [side in Side]: { name: string; task: string; /** Holding this region in supply wins the operation. */ goal: string } };
  /** Holding this region in supply when time runs out is a minor victory for the side that does not hold out. */
  foothold: string;
  /** Wins if the last turn ends with nothing decided. */
  holdsOut: Side;
  firstSide: Side;
  /** One name per turn, for example "15 June, morning". */
  turns: string[];
  armies: Army[];
  regions: Region[];
  links: Link[];
}

export interface CorpsRegiment {
  id: string;
  name: string;
  type: UnitType;
  /** Men at the start of the operation. */
  full: number;
  /** Men ready to fight. */
  men: number;
  /** Men who are absent but will come back if the corps is in supply. */
  stragglers: number;
}

/** The unit that moves on the campaign map. */
export interface Corps {
  id: string;
  name: string;
  army: string;
  side: Side;
  cavalry: boolean;
  /** The region it is in, or null before it arrives and after it is destroyed. */
  at: string | null;
  /** The turn it arrives and the regions it can arrive in, best first. Null once it is here. */
  arrives: { turn: number; at: string[] } | null;
  regiments: CorpsRegiment[];
  /** Regions it can still march this turn. */
  marches: number;
  /** Whether it can still make a forced march this turn. */
  canForce: boolean;
  /** After a forced march it has to rest for the whole of its next turn. */
  tired: boolean;
  /** Whether it has already fallen back from an attack this turn. */
  gaveWay: boolean;
  /** The turn in which it first learns of the enemy, unless he comes within one march by road before. Until then it can neither march nor help. */
  surprisedUntil: number | null;
  /** The region it is marching to along a track. */
  halfway: string | null;
  /** Whether it has marched or fought since the end of its own last turn. */
  busy: boolean;
}

/** A corps that takes part in a battle, and where it came from. */
export interface Participant {
  corps: string;
  from: string;
}

/** A question that has to be answered before anything else can happen. */
export type Pending =
  /** The defender is attacked and can stand or give way. */
  | { kind: 'attack'; region: string; attacker: Side; attackers: Participant[] }
  /** Both sides stand. The battle has to be fought, or resolved. */
  | { kind: 'battle'; region: string; attacker: Side; attackers: Participant[]; defenders: Participant[]; seed: number }
  /** A beaten defender has to choose where to go. */
  | { kind: 'retreat'; side: Side; corps: string[]; options: string[] };

export interface BattleRecord {
  turn: number;
  region: string;
  attacker: Side;
  winner: Side;
  corps: { [side in Side]: string[] };
  men: { [side in Side]: number };
  lost: { [side in Side]: number };
  /** Men of the beaten side who were taken in the pursuit. */
  prisoners: number;
  reason: string;
}

export interface CampaignResult {
  winner: Side;
  level: 'decisive' | 'minor';
  reason: string;
}

/** A whole operation in progress. Plain data: `JSON.stringify` saves it. */
export interface Campaign {
  operation: Operation;
  seed: number;
  /** Current position in the random stream. */
  rng: number;
  turn: number;
  /** Whose turn it is. Use `toAct` for who has to give the next order. */
  side: Side;
  corps: Corps[];
  control: { [region: string]: Side };
  /** How many regiments each side sent along each link this turn. */
  traffic: { [link: string]: number };
  pending: Pending | null;
  battles: BattleRecord[];
  /** What happened, oldest first. */
  dispatches: string[];
  result: CampaignResult | null;
}
