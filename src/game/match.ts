import { Side } from './types';

/** Who commands a side. */
export type Controller = 'human' | 'llm';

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

/** Map rotation that puts the right army at the bottom: the only human's, or whoever is moving if there is none. */
export const viewRotation = (match: MatchSettings, currentPlayer: number): 0 | 180 => {
  if (match[1].controller === 'human') return 0;
  if (match[2].controller === 'human') return 180;
  return currentPlayer === 1 ? 0 : 180;
};
