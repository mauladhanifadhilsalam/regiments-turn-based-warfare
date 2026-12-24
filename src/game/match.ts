import { DEFAULT_MODELS, DEFAULT_THINKING_LEVEL, resolveAiModel } from '../ai/models';
import { AiConfig, BattleTerms, Facing, Side } from './types';

/** Who commands a side: a person, the built-in bot, or an LLM. */
export type Controller = 'human' | 'bot' | 'llm';

export const CONTROLLER_NAMES: Record<Controller, string> = { human: 'Human', bot: 'Computer', llm: 'AI general' };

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

const defaultAi = (side: Side): AiConfig => ({
  provider: 'gemini',
  apiKey: '',
  model: DEFAULT_MODELS.gemini,
  claudeModel: DEFAULT_MODELS.claude,
  openaiModel: DEFAULT_MODELS.openai,
  openrouterModel: DEFAULT_MODELS.openrouter,
  thinkingLevel: DEFAULT_THINKING_LEVEL,
  langsmithApiKey: '',
  langsmithProject: `regiments-p${side}`,
});

export const defaultMatch = (): MatchSettings => ({
  1: { controller: 'human', ai: defaultAi(1) },
  2: { controller: 'human', ai: defaultAi(2) },
});

export const withControllers = (match: MatchSettings, one: Controller, two: Controller): MatchSettings => ({
  1: { ...match[1], controller: one },
  2: { ...match[2], controller: two },
});

/** Lets each general command the other side, with his key and his model. */
export const swapGenerals = (match: MatchSettings): MatchSettings => ({ 1: match[2], 2: match[1] });

/** AI sides that cannot play yet because they have no API key for the service they use. */
export const sidesMissingKey = (match: MatchSettings): Side[] =>
  SIDES.filter(s => match[s].controller === 'llm' && !resolveAiModel(match[s].ai).apiKey);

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

/** Map rotation in degrees that puts a side's army at the bottom, with the enemy ahead of it. */
export const frontRotation = ({ armies }: Pick<BattleTerms, 'armies'>, side: Side): number => {
  const rotation: Record<Facing, number> = { north: 0, west: 90, south: 180, east: 270 };
  return rotation[armies[side].front];
};

/** The same for whoever is looking at the battle. */
export const viewRotation = (match: MatchSettings, terms: BattleTerms, currentPlayer: number): number =>
  frontRotation(terms, viewerSide(match, currentPlayer));
