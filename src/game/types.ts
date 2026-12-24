export type UnitType = 'line_infantry' | 'light_infantry' | 'cannon' | 'hussars' | 'chasseurs';

/** The army a side commands; decides regiment names, uniforms, colours and flags. */
export type Nation = 'british' | 'french';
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
  /** Told to `hold` its ground this turn, so it does not count as forgotten. Cleared each turn. */
  holding?: boolean;
}

export interface Tile {
  x: number;
  y: number;
  terrain: 'grass' | 'forest' | 'mountain' | 'river' | 'buildings' | 'road' | 'command_center' | 'supply_node' | 'capture_point';
  owner?: number; // For command_center, supply_node, and capture_point
}

export type AnimationType = 'attack' | 'move' | 'entrench' | 'box_formation' | 'palisade' | 'damage' | 'gauntlet';

export interface GameAnimation {
  id: string;
  type: AnimationType;
  fromX: number;
  fromY: number;
  toX?: number;
  toY?: number;
  unitType?: UnitType;
  damage?: number;
  /**
   * 'gauntlet': cavalry riding from (fromX, fromY) through the gap at (toX, toY) in an enemy
   * line; these are the two line regiments either side of the gap that fire into it.
   */
  shooters?: Point[];
  /** 'attack': line infantry closing with the bayonet instead of firing. */
  bayonet?: boolean;
}

/** Which LLM service plays a general: Google's Gemini, Anthropic's Claude, OpenAI's GPT, or a model on OpenRouter. */
export type AiProvider = 'gemini' | 'claude' | 'openai' | 'openrouter';

/**
 * How much the model reasons before answering. Sent as Gemini's thinking level
 * (Gemini 3.8 Flash requires one), as Claude's effort, or as the reasoning effort
 * of OpenAI and OpenRouter models.
 */
export type ThinkingLevelSetting = 'low' | 'medium' | 'high';

/** Holds API keys, so it is part of the match settings and never of GameState. */
export interface AiConfig {
  /** Defaults to Gemini. */
  provider?: AiProvider;
  /** Google AI (Gemini) API key. */
  apiKey: string;
  /** Gemini model. */
  model: string;
  /** Anthropic API key, from platform.claude.com. */
  claudeApiKey?: string;
  claudeModel?: string;
  /** OpenAI API key, from platform.openai.com. */
  openaiApiKey?: string;
  openaiModel?: string;
  /** OpenRouter API key, from openrouter.ai; one key for many makers' models. */
  openrouterApiKey?: string;
  /** An OpenRouter model ID such as "z-ai/glm-5.3": one of the suggested models, or any other. */
  openrouterModel?: string;
  thinkingLevel?: ThinkingLevelSetting;
  /** Play in character: know both commanders' names and write in the voice of its army. On unless false. */
  inCharacter?: boolean;
  langsmithApiKey?: string;
  langsmithProject?: string;
  useVertexAI?: boolean;
  projectId?: string;
  location?: string;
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

/** A starting army for the skirmish: combined arms, or one built around cavalry, skirmishers or guns. */
export type ArmyDoctrine = 'balanced' | 'cavalry' | 'light' | 'artillery';

/** A side's running account of the battle; losses and strength are worked out from it and the field. */
export interface SideTally {
  startRegiments: number;
  startMen: number;
  /** Reinforcements raised, their men, and the supply they cost. */
  raised: number;
  raisedMen: number;
  supplySpent: number;
  supplyEarned: number;
  /** Attacks made, of which bayonet charges. */
  attacks: number;
  charges: number;
  /** Turns ended holding every objective. */
  capturePointTurns: number;
  /** Typed or AI orders the game rejected with an error. */
  ordersRejected: number;
}

/** Each army's strength when a side's turn ends (and at the start of the battle). */
export interface TurnSnapshot {
  turn: number;
  /** The side whose turn just ended; 0 for the opening position. */
  player: number;
  men: { [player: number]: number };
  regiments: { [player: number]: number };
}

export interface GameState {
  /** What the dice and the computer's generals come from. Same setup, same seed and same orders, same battle. */
  seed: number;
  /** The map code of a skirmish: the same code always gives the same battlefield. */
  mapCode?: string;
  nations: { [player: number]: Nation };
  /** The name each side's general goes by, e.g. "General Wellington". */
  commanders?: { [player: number]: string };
  /** Each side's starting army in a skirmish. */
  doctrines?: { [player: number]: ArmyDoctrine };
  /** Current position in the random stream. */
  rng: number;
  /** Number for the next animation id. */
  nextAnimation: number;
  /** Highest number handed out per id prefix ("p1-l": 7), so the ids of lost regiments are never used again. */
  idCounters: Record<string, number>;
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
  tally: { [player: number]: SideTally };
  timeline: TurnSnapshot[];
  battlefieldLogs: string[];
  cliHistory: string[];
  monologueHistory: MonologueEntry[];
}
