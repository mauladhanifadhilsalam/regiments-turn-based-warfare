import { BattleTerms, Facing, Side } from './types';

/** Who commands a side: a person, the built-in bot, or an LLM. */
export type Controller = 'human' | 'bot' | 'llm';

export const CONTROLLER_NAMES: Record<Controller, string> = { human: 'Human', bot: 'Computer', llm: 'AI general' };

export interface AiConfig {
  apiKey: string;
  model: string;
  langsmithApiKey?: string;
  langsmithProject?: string;
  useVertexAI?: boolean;
  projectId?: string;
  location?: string;
}

export interface SideSettings {
  controller: Controller;
  /** Used when the controller is 'llm', and kept while it is not. */
  ai: AiConfig;
}

/**
 * How the two sides are played. This holds API keys, so it is deliberately not
 * part of GameState: a battle can be saved, exported or logged without them.
 */
export interface MatchSettings {
  1: SideSettings;
  2: SideSettings;
}

export const SIDES: Side[] = [1, 2];

export const defaultMatch = (): MatchSettings => ({
  1: { controller: 'human', ai: { apiKey: '', model: 'gemini-3-flash-preview', langsmithApiKey: '', langsmithProject: 'regiments-p1' } },
  2: { controller: 'human', ai: { apiKey: '', model: 'gemini-3-flash-preview', langsmithApiKey: '', langsmithProject: 'regiments-p2' } },
});

export const withControllers = (match: MatchSettings, one: Controller, two: Controller): MatchSettings => ({
  1: { ...match[1], controller: one },
  2: { ...match[2], controller: two },
});

/** AI sides that cannot play yet because they have no API key. */
export const sidesMissingKey = (match: MatchSettings): Side[] =>
  SIDES.filter(s => match[s].controller === 'llm' && !match[s].ai.apiKey.trim());

/** The side of the one person playing against a machine, or null if there are two people or none. */
export const onlyHuman = (match: MatchSettings): Side | null => {
  const humans = SIDES.filter(s => match[s].controller === 'human');
  return humans.length === 1 ? humans[0] : null;
};

/**
 * The side a person is looking from: the only human's, or else player 1's. With
 * two LLMs it is whoever is moving. The bot moves too fast to turn the map around for it.
 */
export const viewerSide = (match: MatchSettings, currentPlayer: number): Side =>
  onlyHuman(match) ?? (SIDES.every(s => match[s].controller === 'llm') && currentPlayer === 2 ? 2 : 1);

/** Map rotation in degrees that puts the viewer's army at the bottom, with the enemy ahead of it. */
export const viewRotation = (match: MatchSettings, { armies }: BattleTerms, currentPlayer: number): number => {
  const rotation: Record<Facing, number> = { north: 0, west: 90, south: 180, east: 270 };
  return rotation[armies[viewerSide(match, currentPlayer)].front];
};
