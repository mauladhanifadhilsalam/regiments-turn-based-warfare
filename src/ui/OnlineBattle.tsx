import { ReactNode, useEffect, useReducer } from 'react';
import { Flag, LogOut, RotateCw, X } from 'lucide-react';
import { View } from '../net/client';
import { CLAIM_AFTER, Goodbye } from '../net/protocol';
import { button } from './button';

const foeOf = (view: View) => view.match!.sides[view.seat === 1 ? 2 : 1]!;

/** The time left of the turn, by this device's clock. */
export function TurnClock({ ends, mine }: { ends: number; mine: boolean }) {
  const [, tick] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, []);
  const left = Math.max(0, Math.ceil((ends - Date.now()) / 1000));
  return (
    <span role="timer" className={mine ? (left <= 30 ? 'text-red-700 animate-pulse' : '') : 'opacity-40'} title={mine ? 'Time left for your turn' : "Time left for your opponent's turn"}>
      {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
    </span>
  );
}

/** What is amiss between the players, in a strip under the header. As long as all is well there is none. */
export function LineNotice({ view, onClaim }: { view: View; onClaim: () => void }) {
  const foe = foeOf(view), general = foe.army.commander, lost = view.line === 'off', claimable = foe.missed >= CLAIM_AFTER;
  if (!lost && !claimable && foe.here) return null;
  return (
    <div key={lost ? 'lost' : 'foe'} className={'online-notice ' + (lost ? 'bg-red-800 text-white' : 'bg-amber-200 text-[#141414]')} role="status">
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 px-3 py-1.5 text-xs">
        <span>
          {lost ? (view.failures < 3 ? 'The connection is lost. Calling again…' : 'The match server does not answer. Still trying: the battle is safe there.')
            : claimable ? `${general} has let ${foe.missed} turns run out without an order.`
            : `${general} is away. ${view.match!.terms.minutes ? 'The clock runs on.' : 'The battle waits.'}`}
        </span>
        {!lost && claimable && <button onClick={onClaim} className={button('dark', 'px-3 py-1.5')}><Flag size={12} /> Claim the field</button>}
      </div>
    </div>
  );
}

/** A question over the battlefield. */
const Dialog = ({ title, children, onClose }: { title: string; children: ReactNode; onClose?: () => void }) => {
  useEffect(() => {
    if (!onClose) return;
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div role="dialog" aria-modal aria-label={title} className="bg-[#E4E3E0] border-2 border-[#141414] shadow-2xl p-5 sm:p-6 w-full max-w-md max-h-full overflow-y-auto space-y-4">
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-serif italic text-2xl leading-tight">{title}</h2>
          {onClose && <button onClick={onClose} className="h-9 w-9 shrink-0 border border-[#141414] flex items-center justify-center" aria-label="Close"><X size={16} /></button>}
        </div>
        {children}
      </div>
    </div>
  );
};

/** Leaving a battle that is not over: for a while, or for good. */
export function LeaveBattle({ view, onStay, onLeave, onResign }: { view: View; onStay: () => void; onLeave: () => void; onResign: () => void }) {
  return (
    <Dialog title="Leave the battle?" onClose={onStay}>
      <p className="text-sm">
        Your seat stays yours: come back with the same link in this browser, or from “Play a friend” on the start screen.
        {view.match!.terms.minutes > 0 && ` The clock runs on meanwhile, and once you have missed ${CLAIM_AFTER} turns your opponent may claim the field.`}
      </p>
      <div className="flex flex-wrap gap-2">
        <button onClick={onLeave} className={button('dark')}><LogOut size={14} /> Leave for now</button>
        <button onClick={onResign} disabled={view.line !== 'on'} className={button('plain', 'text-red-800')} title={view.line === 'on' ? undefined : 'Only while the connection stands'}><Flag size={14} /> Resign: {foeOf(view).army.commander} wins</button>
      </div>
    </Dialog>
  );
}

/** What each way for the server to end the conversation means for the player, and what can be done about it. */
const GOODBYES: Record<Exclude<Goodbye, 'restarting' | 'trouble'>, { text: string; remedy?: 'reload' | 'return'; action?: string }> = {
  outdated: { text: 'This page and the match server are from different versions of the game. Reload the page, or try again in a few minutes.', remedy: 'reload', action: 'Reload the page' },
  void: { text: 'This battle was begun under older rules, which the game no longer knows. It cannot go on.' },
  missing: { text: 'There is no battle with this code. A battle is deleted a week after its last order.' },
  full: { text: 'Both sides of this battle are taken. If one of them is yours, open the link in the browser you played in.' },
  elsewhere: { text: 'You have opened this battle in another window, and it goes on there. (To try both sides by yourself, open the link in a private window.)', remedy: 'return', action: 'Play here instead' },
  idle: { text: 'Nothing has happened here for half an hour, so the line was closed.', remedy: 'return', action: 'Go on' },
  limit: { text: 'Too many battles were made or wrong codes tried from your network. Try again in an hour.' },
};

/** The server has ended the line: why, and the way on or out. */
export function LineOver({ why, onReturn, onLeave }: { why?: Goodbye; onReturn: () => void; onLeave: () => void }) {
  const { text, remedy, action } = GOODBYES[why as keyof typeof GOODBYES] ?? { text: 'The line to the match server is closed.' };
  return (
    <div className="space-y-4" role="status">
      <p className="text-sm">{text}</p>
      <div className="flex flex-wrap gap-2">
        {remedy && <button onClick={remedy === 'reload' ? () => location.reload() : onReturn} className={button('dark')}><RotateCw size={14} /> {action}</button>}
        <button onClick={onLeave} className={button(remedy ? 'plain' : 'dark')}><LogOut size={14} /> Back to the start screen</button>
      </div>
    </div>
  );
}

/** The same over a battle that was open. */
export const LineOverBattle = (props: Parameters<typeof LineOver>[0]) => <Dialog title="The line is closed"><LineOver {...props} /></Dialog>;
