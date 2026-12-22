import { describe, expect, it } from 'vitest';
import { getInitialState } from './engine';
import { defaultMatch, sidesMissingKey, viewRotation, withControllers } from './match';

describe('match settings', () => {
  it('are not part of the battle, so API keys cannot end up in a save or a log', () => {
    expect(JSON.stringify(getInitialState(1))).not.toMatch(/apiKey|controller/i);
  });

  it('need a key for AI sides only, and remember it when a human takes over', () => {
    const match = withControllers(defaultMatch(), 'human', 'llm');
    expect(sidesMissingKey(match)).toEqual([2]);
    match[2].ai.apiKey = 'k';
    expect(sidesMissingKey(match)).toEqual([]);
    expect(withControllers(match, 'human', 'human')[2].ai.apiKey).toBe('k');
  });

  it('show the battle from the human side, or from the side to move if both are AI', () => {
    const view = (one: 'human' | 'llm', two: 'human' | 'llm') => [1, 2].map(p => viewRotation(withControllers(defaultMatch(), one, two), p));
    expect(view('human', 'human')).toEqual([0, 0]);
    expect(view('human', 'llm')).toEqual([0, 0]);
    expect(view('llm', 'human')).toEqual([180, 180]);
    expect(view('llm', 'llm')).toEqual([0, 180]);
  });
});
