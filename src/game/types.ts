export type UnitType =
  | 'line_infantry' | 'grenadiers' | 'light_infantry' | 'cannon' | 'hussars' | 'chasseurs'
  // Regiments only one army may raise: two for each, the French first and the Neapolitans last.
  | 'lancers' | 'young_guard'
  | 'marines' | 'rockets'
  | 'landwehr' | 'volunteer_jaeger'
  | 'cossacks' | 'position_battery'
  | 'grenzer' | 'cavalry_battery'
  | 'krakusi' | 'cuirassiers'
  | 'garrochistas' | 'guerrilleros'
  | 'dragoons' | 'mountain_riflemen'
  | 'garde_du_corps' | 'zastrow_cuirassiers'
  | 'finnish_infantry' | 'horse_battery'
  | 'lusitanian_legion' | 'ordenanca'
  | 'gunboats' | 'ski_battalion'
  | 'real_africano' | 'guards_of_honour';

/** The army a player commands; decides regiment names, uniforms, colours and flags. */
export type Nation = 'british' | 'french' | 'prussian' | 'russian' | 'austrian' | 'polish' | 'spanish' | 'bavarian' | 'saxon' | 'swedish' | 'portuguese' | 'danish' | 'neapolitan';
export type Facing = 'north' | 'south' | 'east' | 'west';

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
  /** Attacks made this turn by a regiment that may make several; `hasAttacked` once it has made them all. */
  attacksMade?: number;
  /** Told to `hold` its ground this turn, so it does not count as forgotten. Cleared each turn. */
  holding?: boolean;
}

export interface Tile {
  x: number;
  y: number;
  terrain: 'grass' | 'forest' | 'mountain' | 'river' | 'buildings' | 'road' | 'command_center' | 'supply_node' | 'capture_point';
  owner?: number; // For command_center, supply_node, and capture_point
}

export type AnimationType = 'attack' | 'move' | 'entrench' | 'box_formation' | 'palisade' | 'damage' | 'gauntlet' | 'notice';

/** Something that happened on the field, for both views of it to play. */
export interface GameEvent {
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
  shooters?: { x: number; y: number }[];
  /** 'attack': infantry closing with the bayonet instead of firing. */
  bayonet?: boolean;
  /** 'attack': grenadiers throwing hand grenades as they close. */
  grenades?: boolean;
  /** 'notice': a word over the field at (fromX, fromY) for what a special rule did, shown once the fire on (toX, toY), if given, has landed. */
  text?: string;
  /** 'notice': the regiment there is not routed but taken: how many of its men laid down their arms (0 where only its guns fell into enemy hands). */
  captured?: number;
}

/** An event as one screen plays it: once, for a moment after it arrived there. */
export interface GameAnimation extends GameEvent {
  id: string;
  timestamp: number;
}

/** Which LLM service plays a general: Google's Gemini, Anthropic's Claude, OpenAI's GPT, or a model on OpenRouter. */
export type AiProvider = 'gemini' | 'claude' | 'openai' | 'openrouter';

/**
 * How much the model reasons before answering. Sent as Gemini's thinking level, as
 * Claude's effort, or as the reasoning effort of OpenAI and OpenRouter models.
 */
export type ThinkingLevelSetting = 'low' | 'medium' | 'high';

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
  /** An OpenRouter model ID such as "z-ai/glm-5.4": one of the suggested models, or any other. */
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

export type GameMode = 'manual' | 'ai' | 'versus' | 'online';

/** A starting army: combined arms, or one built around cavalry, skirmishers, guns, the Guard, or the regiments only its nation has. */
export type ArmyDoctrine = 'balanced' | 'cavalry' | 'light' | 'artillery' | 'guard' | 'national';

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
  /** Turns ended holding the Capture Point. */
  capturePointTurns: number;
  /** Typed or AI orders the game rejected with an error. */
  ordersRejected: number;
}

/** Each army's strength when a player's turn ends (and at the start of the battle). */
export interface TurnSnapshot {
  turn: number;
  /** The player whose turn just ended; 0 for the opening position. */
  player: number;
  men: { [player: number]: number };
  regiments: { [player: number]: number };
}

/** A battle: all that the rules read or change, and both sides may know. */
export interface Battle {
  map: Tile[][];
  regiments: Regiment[];
  turn: number;
  currentPlayer: number;
  winner: number | null;
  supply: { [key: number]: number };
  capturePointOwner: number | null;
  capturePointTurns: number;
  /** What happened, the newest line first. */
  battlefieldLogs: string[];
  /**
   * 'manual': people command both armies. 'ai': an LLM general commands each army.
   * 'versus': a person commands Player 1 against an LLM general commanding Player 2.
   * 'online': two people, each at their own screen; the match server holds the battle.
   */
  gameMode: GameMode | null;
  /** In 'versus', the player the AI general commands (Player 2 unless you chose to play second). */
  aiPlayer?: number;
  /** The map code: the same code always generates the same battlefield. */
  seed: string;
  /** Unique per battle, so a finished battle is recorded once. */
  battleId: string;
  startedAt: number;
  tally: { [player: number]: SideTally };
  timeline: TurnSnapshot[];
  nations: { [player: number]: Nation };
  /** The name each player's general goes by, e.g. "General Wellington". */
  commanders?: { [player: number]: string };
  /** Each player's starting army (combined arms unless chosen otherwise). */
  doctrines?: { [player: number]: ArmyDoctrine };
  /** Highest number handed out per id prefix ("p1-l": 7), so reinforcement ids are never reused. */
  idCounters?: Record<string, number>;
  /** Online, how the loser gave up a battle that was not decided on the field: resigned, or stopped giving orders. */
  conceded?: 'resignation' | 'timeout';
}

/**
 * A battle at one screen, with what stays there: who is selected, what is playing, what was
 * typed, and the AI generals' keys and plans. The rules have no part in it (see `orders.ts`).
 */
export interface GameState extends Battle {
  /** In 'online', the player at this screen. */
  seat?: number;
  selectedUnitId: string | null;
  animations: GameAnimation[];
  cliHistory: string[];
  aiConfigs: { [key: number]: AiConfig };
  monologueHistory: MonologueEntry[];
}
