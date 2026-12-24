import { describe, expect, it, vi } from 'vitest';
import { createSkirmish } from '../game/battle';
import { defaultMatch } from '../game/match';
import { AiConfig, GameState } from '../game/types';
import { MAX_ITERATIONS } from './prompt';
import { AiSessionOptions } from './session';
import { playAiTurn, readReply } from './turn';

const config: AiConfig = { ...defaultMatch()[1].ai, apiKey: 'secret-key' };
const orders = (...lines: string[]) => `We march.\n\`\`\`\n${lines.join('\n')}\n\`\`\``;

/** Plays a turn with a general that gives the listed answers, one after the other. */
const play = async (answers: (string | Error)[], options: { against?: 'human' | 'machine'; config?: AiConfig; stopAfter?: number; refuse?: boolean } = {}) => {
  const prompts: string[] = [], shown: GameState[] = [], waits: number[] = [];
  let setup: AiSessionOptions | undefined;
  const outcome = await playAiTurn({
    state: createSkirmish(1),
    config: options.config ?? config,
    manual: 'THE MANUAL',
    against: options.against ?? 'machine',
    show: s => shown.push(s),
    onExport: () => {},
    isCalledOff: () => options.stopAfter !== undefined && waits.length >= options.stopAfter,
    wait: async ms => void waits.push(ms),
    startSession: async o => {
      setup = o;
      return {
        send: async message => {
          prompts.push(message);
          const answer = answers[Math.min(prompts.length, answers.length) - 1];
          if (answer instanceof Error) throw answer;
          return options.refuse ? { text: '', refusal: { category: 'test' } } : { text: answer };
        },
        isRateLimit: error => /429/.test(String(error)),
        explain: error => String(error),
      };
    },
  });
  return { outcome, prompts, shown, waits, setup, end: shown[shown.length - 1] };
};

describe('reading an answer', () => {
  it('takes the text before the code block as the dispatch, and skips comments', () => {
    expect(readReply('Forward!\n```bash\n# first\nmv p1-l1 9:14\n\nend\n```\nDone.')).toEqual({ dispatch: 'Forward!', commands: ['mv p1-l1 9:14', 'end'] });
  });

  it('finds commands without a code block', () => {
    expect(readReply('I hold the line.\nhold p1-l1\nEND').commands).toEqual(['hold p1-l1', 'END']);
  });
});

describe('the turn of an AI general', () => {
  it('ends when the general says so, and shows its dispatch', async () => {
    const { outcome, prompts, end, setup } = await play([orders('ent p1-l1', 'end', 'ent p1-l2')]);
    expect(outcome).toBe('done');
    expect(prompts).toHaveLength(1);
    expect(end.currentPlayer).toBe(2);
    expect(end.monologueHistory.map(m => [m.player, m.text])).toEqual([[1, 'We march.']]);
    expect(end.regiments.find(r => r.id === 'p1-l1')!.isEntrenched).toBe(true);
    expect(end.regiments.find(r => r.id === 'p1-l2')!.isEntrenched).toBe(false);
    expect(setup!.systemInstruction).toMatch(/^THE MANUAL/);
  });

  it('tells it what its orders led to, and why one was refused', async () => {
    const { prompts } = await play([orders('ent p1-l1', 'mv p1-l1 1:1'), orders('end')]);
    expect(prompts[1]).toMatch(/Iteration 1 Results[\s\S]*ERROR: .*\(cmd: mv p1-l1 1:1\)/);
    expect(prompts[1]).toMatch(/have not moved or fought yet this turn/);
  });

  it('is ended for a general that never says so', async () => {
    const { outcome, prompts, end } = await play([orders('ls')]);
    expect(outcome).toBe('done');
    expect(prompts).toHaveLength(MAX_ITERATIONS);
    expect(prompts[MAX_ITERATIONS - 1]).toMatch(/last iteration/);
    expect(end.currentPlayer).toBe(2);
  });

  it('is not over against a person before every regiment is accounted for', async () => {
    const { prompts, end, setup } = await play([orders('end')], { against: 'human' });
    expect(setup!.systemInstruction).toMatch(/Against a human commander/);
    expect(prompts).toHaveLength(MAX_ITERATIONS);
    expect(prompts[0]).toMatch(/ROLL CALL/);
    expect(prompts[1]).toMatch(/TURN NOT ENDED/);
    expect(end.currentPlayer).toBe(2);
    expect((await play([orders('end')])).setup!.systemInstruction).not.toMatch(/Against a human commander/);
  });

  it('ends if the model declines to answer', async () => {
    const { outcome, prompts, end } = await play(['x'], { refuse: true });
    expect([outcome, prompts.length, end.currentPlayer]).toEqual(['done', 1, 2]);
    expect(end.battlefieldLogs.join()).toMatch(/declined to answer \(test\)/);
  });

  it('waits and tries again when the service is busy, and gives up after a while', async () => {
    const again = await play([new Error('429'), orders('end')]);
    expect(again.outcome).toBe('done');
    expect(again.waits[0]).toBeGreaterThanOrEqual(2000);
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    const never = await play([new Error('429')]);
    expect(never.outcome).toBe('failed');
    expect(never.end.currentPlayer).toBe(1);
    expect(never.end.battlefieldLogs[0]).toMatch(/too many requests/);
    const broken = await play([new Error('no such model')]);
    expect(broken.end.battlefieldLogs[0]).toMatch(/no such model/);
    quiet.mockRestore();
  });

  it('needs a key', async () => {
    const { outcome, prompts, end } = await play([orders('end')], { config: { ...config, apiKey: ' ' } });
    expect([outcome, prompts.length]).toEqual(['failed', 0]);
    expect(end.battlefieldLogs[0]).toMatch(/no API key for Gemini/);
  });

  it('stops at once when the player calls it off', async () => {
    const { outcome, end } = await play([orders('ent p1-l1', 'ent p1-l2', 'end')], { stopAfter: 1 });
    expect(outcome).toBe('called off');
    expect(end.regiments.find(r => r.id === 'p1-l2')!.isEntrenched).toBe(false);
    expect(end.currentPlayer).toBe(1);
  });

  it('never puts the key into the battle or the prompts', async () => {
    const { prompts, end, setup } = await play([orders('end')]);
    expect(JSON.stringify([prompts, end, setup!.systemInstruction])).not.toMatch(/secret-key/);
  });

  it('plays in character unless told not to', async () => {
    expect((await play([orders('end')])).prompts[0]).toMatch(/You are General Wellington, leading the British as Player 1, against Emperor Napoléon/);
    const plain = await play([orders('end')], { config: { ...config, inCharacter: false } });
    expect(plain.prompts[0]).not.toMatch(/Wellington/);
    expect(plain.setup!.systemInstruction).not.toMatch(/Wellington/);
  });
});
