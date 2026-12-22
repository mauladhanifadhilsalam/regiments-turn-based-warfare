export type UnitType = 'line_infantry' | 'light_infantry' | 'cannon' | 'hussars' | 'chasseurs';
export type Facing = 'north' | 'south' | 'east' | 'west';
export type Side = 1 | 2;

export interface Regiment {
  id: string;
  name: string;
  type: UnitType;
  owner: number; // 1 or 2
  standardColor: string;
  x: number;
  y: number;
  facing: Facing;
  men: number;
  maxMen: number;
  attack: number;
  defense: number;
  mp: number;
  maxMp: number;
  range: number;
  isEntrenched: boolean;
  isBoxFormation: boolean;
  isPalisaded: boolean;
  hasAttacked: boolean;
}

export interface Tile {
  x: number;
  y: number;
  terrain: 'grass' | 'forest' | 'mountain' | 'river' | 'buildings' | 'road' | 'command_center' | 'supply_node' | 'capture_point';
  owner?: number; // For command_center, supply_node, and capture_point
}

export type AnimationType = 'attack' | 'move' | 'entrench' | 'box_formation' | 'palisade' | 'damage';

export interface GameAnimation {
  id: string;
  type: AnimationType;
  fromX: number;
  fromY: number;
  toX?: number;
  toY?: number;
  unitType?: UnitType;
  damage?: number;
}

export interface MonologueEntry {
  turn: number;
  player: number;
  text: string;
  timestamp: number;
}

export interface Point {
  x: number;
  y: number;
}

/** Ground worth fighting for. Its tile on the map is a capture point. */
export interface Objective extends Point {
  /** Read after "the", for example "Church". */
  name: string;
}

/** A regiment on its way to the battlefield, and the first turn it can be brought on. */
export interface Reserve {
  regiment: Regiment;
  arrives: number;
}

export interface Army {
  name: string;
  /** What this side has to do, in a sentence or two. */
  task: string;
  /** The way it faces when it arrives. */
  front: Facing;
  /** The army gives way once it has lost this share of its men, or fights to the last if null. */
  breakPoint: number | null;
  /** Where its reserves come on. */
  entry: Point | null;
}

/** What a battle is about and how it can be won. Fixed from start to finish. */
export interface BattleTerms {
  id: string;
  title: string;
  situation: string;
  armies: { 1: Army; 2: Army };
  /** The side that has to take the objectives, while the other only has to deny them. Null if both want them. */
  attacker: Side | null;
  objectives: Objective[];
  /** Owning every objective at the end of this many of your own turns in a row wins. */
  holdTurns: number;
  /** The last turn, or null to fight until one side wins. */
  turnLimit: number | null;
  /** Raise regiments for supply, or bring on named reserves. */
  economy: 'supply' | 'reserves';
  firstPlayer: Side;
}

export type Ending = 'command_center' | 'held' | 'destroyed' | 'broke' | 'withdrew' | 'time';
export type Fate = 'held' | 'withdrew' | 'destroyed' | 'reserve';

export interface GameState {
  /** What the battle was generated from. Same seed and same orders, same battle. */
  seed: number;
  /** Current position in the random stream. */
  rng: number;
  /** Number for the next animation id. */
  nextAnimation: number;
  /** Reinforcements raised so far by each side, for their ids. */
  raised: { [key: number]: number };
  terms: BattleTerms;
  map: Tile[][];
  regiments: Regiment[];
  /** Regiments not on the field yet. */
  reserves: { [key: number]: Reserve[] };
  /** Every regiment that has been part of this battle, with the men it started with. */
  roster: Pick<Regiment, 'id' | 'name' | 'type' | 'owner' | 'men'>[];
  turn: number;
  currentPlayer: number;
  selectedUnitId: string | null;
  winner: number | 'draw' | null;
  ending: Ending | null;
  animations: GameAnimation[];
  supply: { [key: number]: number };
  /** The side that owns every objective, and for how many of its turns. */
  capturePointOwner: number | null;
  capturePointTurns: number;
  /** One point per objective a side owned at the end of each of its own turns. Decides an even battle on time. */
  groundHeld: { [key: number]: number };
  battlefieldLogs: string[];
  cliHistory: string[];
  monologueHistory: MonologueEntry[];
}
