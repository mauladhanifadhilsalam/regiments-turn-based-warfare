import { describe, expect, it } from 'vitest';
import { createSkirmish } from './battle';
import { rearguard } from '../scenarios/rearguard';
import { Controller, defaultMatch, onlyHuman, sidesMissingKey, viewRotation, withControllers } from './match';

describe('match settings', () => {
  it('are not part of the battle, so API keys cannot end up in a save or a log', () => {
    expect(JSON.stringify(createSkirmish(1))).not.toMatch(/apiKey|controller/i);
  });

  it('need a key for AI sides only, and remember it when a human takes over', () => {
    const match = withControllers(defaultMatch(), 'human', 'llm');
    expect(sidesMissingKey(match)).toEqual([2]);
    match[2].ai.apiKey = 'k';
    expect(sidesMissingKey(match)).toEqual([]);
    expect(withControllers(match, 'human', 'human')[2].ai.apiKey).toBe('k');
  });

  it('look for the key of the service that plays', () => {
    const match = withControllers(defaultMatch(), 'human', 'llm');
    match[2].ai = { ...match[2].ai, apiKey: 'k', provider: 'claude' };
    expect(sidesMissingKey(match)).toEqual([2]);
    match[2].ai.claudeApiKey = 'k';
    expect(sidesMissingKey(match)).toEqual([]);
  });

  it('need no key for the bot', () => {
    expect(sidesMissingKey(withControllers(defaultMatch(), 'human', 'bot'))).toEqual([]);
    expect(sidesMissingKey(withControllers(defaultMatch(), 'bot', 'llm'))).toEqual([2]);
  });

  it('know the only person at the table', () => {
    const only = (one: Controller, two: Controller) => onlyHuman(withControllers(defaultMatch(), one, two));
    expect([only('human', 'bot'), only('llm', 'human'), only('human', 'human'), only('bot', 'bot'), only('bot', 'llm')]).toEqual([1, 2, null, null, null]);
  });

  it('show the battle from the human side, or from the side to move if both are AI', () => {
    const skirmish = createSkirmish(1).terms;
    const view = (one: Controller, two: Controller, terms = skirmish) =>
      [1, 2].map(p => viewRotation(withControllers(defaultMatch(), one, two), terms, p));
    expect(view('human', 'human')).toEqual([0, 0]);
    expect(view('human', 'llm')).toEqual([0, 0]);
    expect(view('llm', 'human')).toEqual([180, 180]);
    expect(view('llm', 'llm')).toEqual([0, 180]);
    expect(view('bot', 'human')).toEqual([180, 180]);
    expect(view('bot', 'bot')).toEqual([0, 0]);
    // The British look west over the river, and the French look east.
    expect(view('llm', 'llm', rearguard.setup(1).terms)).toEqual([90, 270]);
  });
});
