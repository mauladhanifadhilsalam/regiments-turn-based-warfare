import type { Client } from 'langsmith';
import { applyCommands } from '../game/commands';
import { AiConfig, GameState } from '../game/types';
import { doctrineBriefing } from './doctrine';
import { AI_PROVIDERS, resolveAiModel } from './models';
import { inCharacter, personaBriefing } from './persona';
import { buildPrompt, MAX_ITERATIONS } from './prompt';
import { AiSession, startAiSession } from './session';

/** Pause after each order, so that people can follow it. */
const ORDER_PACE = 800;
/** Pause between two questions to the model, to stay under the limits of its service. */
const QUESTION_PACE = 3500;
const RETRIES = 3;

/**
 * Added to the field manual for a general facing a person. Generals that fight each other do
 * without, so that their battles stay a clean comparison of the models.
 */
const VERSUS_BRIEFING = `

## 8. Against a human commander

In this battle your opponent is a human general, who will punish any regiment you leave idle. Every turn:
- Give every regiment an order: march, attack, turn to face, entrench, form square or raise palisades. If you mean a regiment to stay where it is, order \`hold <id>\` (free; it can still fight) so the choice is deliberate.
- Each message shows a ROLL CALL of the regiments you have not used yet this turn, with the enemies each can engage now and the nearest enemy. \`ls idle\` shows the same list at any time.
- Your \`end\` is refused while any regiment is unaccounted for, except on your fifth and last reply. Use your replies to work through the roll call.
- Do not forget your cavalry. Hussars and chasseurs have 6 MP: every turn, send them round the flanks, after enemy light infantry and cannon, into the flank of line infantry, or toward the enemy Command Center if there is one.
- Reinforcements count too: from the turn after they arrive, march them to the fight.`;

/** What a line has to start with to count as a command when the model forgets the code block. */
const COMMAND_WORDS = new Set([
  'mv', 'eg', 'ent', 'rtr', 'rtl', 'rlt', 'rtn', 'rte', 'rts', 'rtw', 'box', 'pal', 'hold', 'sel', 'spawn', 'withdraw', 'end',
  'ls', 'idle', 'whoami', 'status', 'help', 'clear',
]);

/** Splits an answer into what the general says and what it orders. */
export const readReply = (text: string): { dispatch: string; commands: string[] } => {
  const block = text.match(/```(?:bash|text|cli|sh)?\s*([\s\S]*?)```/i);
  const lines = (block?.[1] ?? '').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));
  return {
    dispatch: text.split('```')[0].trim(),
    commands: lines.length ? lines : text.split('\n').map(l => l.trim()).filter(l => COMMAND_WORDS.has(l.toLowerCase().split(' ')[0])),
  };
};

class CalledOff extends Error {}

export interface AiTurn {
  /** The battle as the general finds it. */
  state: GameState;
  config: AiConfig;
  /** The field manual, public/llm_instruction.md. */
  manual: string;
  /** Who commands the enemy. */
  against: 'human' | 'machine';
  /** Shows the battle after everything that happens. */
  show: (state: GameState) => void;
  /** The general has used the `export` command. */
  onExport: (state: GameState) => void;
  /** Whether the player has stopped this turn, by leaving the battle or changing who commands. */
  isCalledOff: () => boolean;
  /** Replaced in tests. */
  startSession?: typeof startAiSession;
  wait?: (ms: number) => Promise<void>;
}

/** Tells LangSmith about a turn, for whoever wants to study the prompts. Nothing here may stop the battle. */
const startTrace = async ({ state, config }: AiTurn, details: object) => {
  if (!config.langsmithApiKey) return null;
  const project_name = config.langsmithProject || 'regiments-simulation';
  const quietly = async (what: Promise<unknown>) => { await what.catch(err => console.error('LangSmith:', err)); };
  const client: Client = new (await import('langsmith')).Client({ apiKey: config.langsmithApiKey });
  const id = crypto.randomUUID();
  await quietly(client.createRun({
    id, project_name, run_type: 'chain', name: `AI Turn Flow - Player ${state.currentPlayer}`,
    inputs: { turn: state.turn, player: state.currentPlayer, ...details },
  }));
  return {
    question: async (iteration: number, prompt: string) => {
      const run = crypto.randomUUID();
      await quietly(client.createRun({ id: run, parent_run_id: id, project_name, run_type: 'llm', name: `Iteration ${iteration + 1}`, inputs: { prompt } }));
      return (outcome: { outputs?: Record<string, unknown>; error?: string }) => quietly(client.updateRun(run, { ...outcome, end_time: Date.now() }));
    },
    end: (error?: string) => quietly(client.updateRun(id, { error, end_time: Date.now() })),
  };
};

const reasonOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * Lets an LLM general play one turn: up to five times it is told where the battle stands and
 * answers with a dispatch and its orders. Resolves to 'failed' if the service cannot be used;
 * the log then says why, and the turn can be tried again from where it stopped.
 */
export const playAiTurn = async (turn: AiTurn): Promise<'done' | 'called off' | 'failed'> => {
  const { config, manual, against, show, onExport, isCalledOff, startSession = startAiSession, wait = ms => new Promise<void>(done => setTimeout(done, ms)) } = turn;
  const player = turn.state.currentPlayer;
  const { provider, apiKey, model, thinkingLevel } = resolveAiModel(config);
  let { state } = turn;

  const note = (message: string) => {
    state = { ...state, animations: [], battlefieldLogs: [message, ...state.battlefieldLogs].slice(0, 20) };
    show(state);
  };
  const isOver = () => state.currentPlayer !== player || state.winner !== null;
  const pause = async (ms: number) => {
    await wait(ms);
    if (isCalledOff()) throw new CalledOff();
  };
  const give = (command: string, options: { rollCall: boolean }) => {
    const answer = applyCommands(state, command, options);
    ({ newState: state } = answer);
    show(state);
    if (answer.exportRequested) onExport(state);
    return answer;
  };

  if (!apiKey) {
    note(`Player ${player} has no API key for ${AI_PROVIDERS[provider].label}. Add one under "Players", or take command yourself.`);
    return 'failed';
  }

  let session: AiSession | undefined;
  let trace: Awaited<ReturnType<typeof startTrace>> = null;
  const ask = async (prompt: string) => {
    for (let attempt = 0; ; attempt++) {
      try {
        return await session!.send(prompt);
      } catch (error) {
        if (!session!.isRateLimit(error) || attempt === RETRIES - 1) throw error;
        const delay = 2 ** attempt * 2000 + Math.random() * 1000;
        note(`The AI general of player ${player} is asked to slow down. Trying again in ${Math.round(delay / 1000)} seconds.`);
        await pause(delay);
      }
    }
  };

  try {
    session = await startSession({
      provider, apiKey, model, thinkingLevel, useVertexAI: config.useVertexAI,
      systemInstruction: manual
        + (against === 'human' ? VERSUS_BRIEFING : '')
        + (inCharacter(config) ? personaBriefing(state, player) : '')
        + doctrineBriefing(state, player),
    });
    trace = await startTrace(turn, { provider, model, thinkingLevel });
    let results = '';

    for (let iteration = 0; iteration < MAX_ITERATIONS && !isOver(); iteration++) {
      if (iteration > 0) await pause(QUESTION_PACE);
      const last = iteration === MAX_ITERATIONS - 1;
      const prompt = buildPrompt(state, iteration, results, { against, inCharacter: inCharacter(config) });
      const answered = await trace?.question(iteration, prompt);
      const reply = await ask(prompt).catch(async error => {
        await answered?.({ error: reasonOf(error) });
        throw error;
      });
      await answered?.({ outputs: { response: reply.text, ...(reply.refusal ? { refusal: reply.refusal } : {}) } });
      if (isCalledOff()) throw new CalledOff();

      if (reply.refusal) {
        // Asking the same thing again would not help, so the turn ends here.
        note(`The model of player ${player} declined to answer${reply.refusal.category ? ` (${reply.refusal.category})` : ''}. Its turn ends.`);
        break;
      }
      if (!reply.text) throw new Error('Empty response from AI');

      const { dispatch, commands } = readReply(reply.text);
      if (dispatch) {
        const entry = { turn: state.turn, player, text: dispatch, timestamp: Date.now() };
        state = { ...state, animations: [], monologueHistory: [...state.monologueHistory, entry] };
        show(state);
      }
      // Nothing left to order.
      if (!commands.length) break;

      const output: string[] = [];
      for (const command of commands) {
        const { logs, cli, error } = give(command, { rollCall: against === 'human' && !last });
        output.push(...[...cli].reverse(), ...[...logs].reverse());
        if (error) output.push(`ERROR: ${error} (cmd: ${command})`);
        // Ask the battle and not the text: "end # done" ends the turn too. An `end` that was
        // refused, because regiments were left idle, still closes this reply.
        if (isOver() || /^end\b/i.test(command)) break;
        await pause(ORDER_PACE);
      }
      results += `\n--- Iteration ${iteration + 1} Results ---\n${output.join('\n')}\n`;
    }

    // Without this a general that never says `end` would hold up the battle.
    if (!isOver()) give('end', { rollCall: false });
    await trace?.end();
    return 'done';
  } catch (error) {
    await trace?.end(error instanceof CalledOff ? 'called off' : reasonOf(error));
    if (error instanceof CalledOff || isCalledOff()) return 'called off';
    console.error('AI turn:', error);
    const why = session?.explain?.(error);
    note(session?.isRateLimit(error)
      ? `The service of player ${player}'s AI general has had too many requests. Wait a minute before you try again, or choose another key under "Players".`
      : `The AI general of player ${player} failed${why ? `: ${why}` : ''}. Try again, or take command yourself under "Players".`);
    return 'failed';
  }
};
