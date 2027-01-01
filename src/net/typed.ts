import { commandsIn } from '../game/commands';
import { GameState } from '../game/types';
import { Online } from './client';

/** Carries out typed commands in a battle online: each order goes to the server, and the next is read once it has answered. */
export const typedOnline = async (line: Online, state: GameState, text: string, exportLogs?: () => void) => {
  const reading = commandsIn(state, text, { exportLogs });
  let next = reading.next();
  while (next.done !== true) {
    const { state: before, order } = next.value;
    const answer = await line.order(order) ?? { error: 'The last order of this kind is still on its way.' };
    next = reading.next('error' in answer ? answer : {
      state: { ...before, ...line.view().match!.battle!, ...(order.type === 'end' && { selectedUnitId: null }) },
      note: answer.note, log: [], events: [],
    });
  }
  return next.value;
};
