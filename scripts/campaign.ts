/**
 * An operation against the computer, in the terminal:
 *
 *   npm run campaign                        command the French
 *   npm run campaign -- --side coalition    command the Coalition
 *   npm run campaign -- --seed 7            the same operation every time
 *   npm run campaign -- --load game.json    go on with a saved one
 *   npm run campaign -- --watch             let the computer play both sides
 *
 * Orders can also be piped in, one per line.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';
import { playOut } from '../src/campaign/bot';
import { describeStatus, loadCampaign, saveCampaign } from '../src/campaign/commands';
import { createCampaign, nameOf, sideName } from '../src/campaign/rules';
import { Session } from '../src/campaign/play';
import { enter, situation, waitForPlayer } from '../src/campaign/terminal';
import { Side } from '../src/game/types';

const FILES = `save <file>                         save the operation
load <file>                         go on with a saved one
quit                                stop playing`;

const show = (lines: string[]) => { if (lines.length) console.log(lines.join('\n')); };
const fail = (message: string): never => { console.error(message); process.exit(1); };

const readArguments = () => {
  try {
    return parseArgs({ options: { side: { type: 'string', default: 'french' }, seed: { type: 'string' }, load: { type: 'string' }, watch: { type: 'boolean' } } }).values;
  } catch (e) {
    return fail(`${(e as Error).message}\nUse --side french|coalition, --seed <number>, --load <file> or --watch.`);
  }
};
const options = readArguments();

const side: Side = options.side === 'french' ? 2 : options.side === 'coalition' ? 1 : fail('--side is french or coalition.');
const seed = options.seed === undefined ? Math.floor(Math.random() * 1e6) : Number(options.seed);
if (!Number.isSafeInteger(seed) || seed < 0) fail('--seed is a whole number, 0 or more.');

const open = (file: string) => {
  if (!existsSync(file)) throw new Error(`There is no file "${file}".`);
  return loadCampaign(readFileSync(file, 'utf8'));
};

const watch = () => {
  let turn = '';
  const end = playOut(createCampaign(seed), (order, state) => {
    if (order === 'end') return;
    const now = `${state.operation.turns[state.turn - 1]}, ${sideName(state, state.side)}`;
    if (now !== turn && !state.result) console.log(`\n${turn = now}`);
    console.log(`  > ${order}`);
  });
  console.log(`\n${end.dispatches.join('\n')}\n`);
  show(describeStatus(end));
};

const play = async () => {
  let session: Session = { campaign: createCampaign(seed), side, battle: null };
  if (options.load) {
    try { session.campaign = open(options.load); } catch (e) { fail((e as Error).message); }
  }
  const { operation } = session.campaign;
  const { task } = operation.sides[side];
  console.log(`${operation.title} (operation ${session.campaign.seed})\n\n${operation.situation}\n\nYou command ${nameOf(session.campaign, side)}. ${task}\n\n"map" shows where everyone is, "corps" your army, "help" the orders.\n`);

  const keyboard = createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
  let shown = '';
  const askAgain = () => {
    // Only what has changed, or the same lines would come back after every order.
    const now = situation(session).join('\n');
    if (now !== shown) console.log(`\n${now}`);
    shown = now;
    keyboard.setPrompt('> ');
    keyboard.prompt();
  };

  const first = waitForPlayer(session);
  session = first.session;
  show(first.output);
  askAgain();
  for await (const typed of keyboard) {
    const [word = '', file] = typed.trim().split(/\s+/);
    if (!process.stdin.isTTY) console.log(typed);
    if (word === 'quit') break;
    try {
      if (word === 'save') {
        if (!file) throw new Error('Name a file: save game.json');
        writeFileSync(file, saveCampaign(session.campaign));
        console.log(`Saved in ${file}.${session.battle ? ' The battle you are fighting is not part of it: it will begin again.' : ''}`);
      } else if (word === 'load') {
        if (!file) throw new Error('Name a file: load game.json');
        const loaded = waitForPlayer({ campaign: open(file), side, battle: null });
        session = loaded.session;
        show(loaded.output);
      } else if (word) {
        const answer = enter(session, typed);
        session = answer.session;
        show(answer.output);
        if (word === 'help') show(FILES.split('\n'));
        if (answer.error) console.log(`! ${answer.error}`);
      }
    } catch (e) {
      console.log(`! ${(e as Error).message}`);
    }
    if (session.campaign.result) {
      show(['', ...describeStatus(session.campaign)]);
      break;
    }
    askAgain();
  }
  keyboard.close();
};

if (options.watch) watch();
else await play();
