import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Copy, LoaderCircle, Share2, Shuffle, Swords } from 'lucide-react';
import { DOCTRINES, NATIONS, armyOf, doctrineMen, newBattle, normalizeSeed, randomSeed } from '../game/engine';
import { Nation } from '../game/types';
import { Online, View } from '../net/client';
import { Army, CLAIM_AFTER, FIRST, Side, TURN_MINUTES, Terms, linkTo, readCode } from '../net/protocol';
import { keptSeats, keyTo } from '../net/seats';
import { ArmyCard } from './ArmyCard';
import { MapPreview } from './BattleReport';
import { CommanderPortrait } from './CommanderPortrait';
import { NationFlag } from './NationFlag';
import { LineOver } from './OnlineBattle';
import { Segmented } from './Segmented';
import { button } from './button';
import { OnlinePlay } from './useOnline';

const SMALL = 'text-[10px] font-mono leading-snug opacity-60';
const Label = ({ children }: { children: ReactNode }) => <p className="text-[10px] uppercase tracking-widest font-mono opacity-50">{children}</p>;

/** A battle's code in two halves, as one would read it out. */
const spaced = (code: string) => `${code.slice(0, 4)} ${code.slice(4)}`;

/** The way into a battle with a friend, for both of them: making one or following a link there, then arranging it until both are ready. */
export function OnlineLobby({ online, armyFor, onArmy, notice, onBack }: {
  online: OnlinePlay;
  /** The general and the regiments the player last chose for an army. */
  armyFor: (nation: Nation) => Army;
  /** The player has chosen an army, to be remembered for the next time. */
  onArmy: (army: Army) => void;
  /** Why the last thing asked for was refused. */
  notice: string | null;
  onBack: () => void;
}) {
  const { view, line } = online;
  return (
    <div className="fixed inset-0 bg-[#E4E3E0] flex overflow-y-auto z-50 p-3 sm:p-8">
      <div className="m-auto max-w-2xl w-full border border-[#141414] p-4 sm:p-8 bg-white shadow-2xl flex flex-col gap-5 sm:gap-6">
        <div className="flex items-center gap-3">
          <button onClick={onBack} className="h-10 w-10 shrink-0 border border-[#141414] flex items-center justify-center hover:bg-[#141414] hover:text-[#E4E3E0] transition-colors" aria-label="Back to the start screen" title="Back to the start screen">
            <ArrowLeft size={16} />
          </button>
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-serif italic tracking-tighter leading-none">Play a friend</h1>
            <p className={SMALL}>{view?.match ? <>Battle <span className="font-bold tracking-widest">{spaced(view.match.code)}</span></> : 'One army each, on your own devices'}</p>
          </div>
        </div>

        {!view || !line ? <Doorway invite={online.invite} open={online.open} />
          : view.line === 'over' ? <LineOver why={view.why} onReturn={line.comeBack} onLeave={onBack} />
          : !view.match ? (
            <div className="py-10 text-center space-y-3" role="status">
              <LoaderCircle size={28} className="mx-auto animate-spin opacity-60" />
              <p className="text-sm">{view.failures < 3 ? 'Calling the match server…' : 'The match server does not answer. Still trying…'}</p>
            </div>
          )
          : <Arranging view={view} line={line} armyFor={armyFor} onArmy={onArmy} notice={notice} />}
      </div>
    </div>
  );
}

/** Before there is a battle: following the link one was sent, making a battle, or going back to one under way. */
function Doorway({ invite, open }: { invite: string | null; open: (code?: string) => void }) {
  const [typed, setTyped] = useState('');
  const code = readCode(typed), seated = !!invite && !!keyTo(invite);
  const others = keptSeats().filter(s => s.code !== invite);
  return (
    <>
      {invite && (
        <section className="border-2 border-[#141414] p-5 flex flex-col items-center gap-3 text-center">
          <p className="font-serif italic text-2xl leading-tight">{seated ? 'Your seat is kept for you' : 'A friend calls you to battle'}</p>
          <p className="font-mono font-bold text-lg tracking-[0.2em]">{spaced(invite)}</p>
          <button onClick={() => open(invite)} className={button('dark')}><Swords size={14} /> {seated ? 'Return to the battle' : 'Join the battle'}</button>
          {!seated && <p className={SMALL}>You choose your army next. The battle begins once you are both ready.</p>}
        </section>
      )}

      {others.length > 0 && (
        <section className="space-y-2">
          <Label>Your battles under way</Label>
          {others.slice(0, 5).map(s => (
            <div key={s.code} className="border border-[#141414]/15 p-2 pl-3 flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <p className="font-serif italic text-lg leading-tight truncate">{s.against ? `Against ${s.against}` : 'Nobody has joined yet'}</p>
                <p className={SMALL}><span className="tracking-widest">{spaced(s.code)}</span> · {new Date(s.at).toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' })}</p>
              </div>
              <button onClick={() => open(s.code)} className={button('plain')}>Return</button>
            </div>
          ))}
        </section>
      )}

      <section className="space-y-2">
        {invite && <Label>Or make a battle of your own</Label>}
        <button onClick={() => open()} className={button(invite ? 'plain' : 'dark', 'w-full')}><Swords size={14} /> Make a battle</button>
        <p className={SMALL}>You get a private link to send. Whoever opens it first takes the other side.</p>
      </section>

      <form className="space-y-2" onSubmit={e => { e.preventDefault(); if (code) open(code); }}>
        <Label>Or join with a code or a link</Label>
        <div className="flex gap-2">
          <input
            value={typed}
            onChange={e => setTyped(e.target.value)}
            placeholder="K7F9 XQ2M"
            aria-label="Code or link"
            spellCheck={false}
            autoComplete="off"
            className="flex-1 min-w-0 px-3 py-2 border border-[#141414] font-mono text-sm bg-white outline-none focus:ring-1 focus:ring-[#141414]"
          />
          <button type="submit" disabled={!code} className={button('plain')}>Join</button>
        </div>
      </form>

      <p className={SMALL}>The match server keeps a battle, with the names you give your generals, for a week after its last order. It asks for no account, and is never sent your API keys.</p>
    </>
  );
}

/** What was last asked of the server, or else what it last said: a second choice may be made before the first is answered, and must not undo it. */
const useAsked = <T,>(told: T) => {
  const asked = useRef(told);
  useEffect(() => { asked.current = told; }, [told]);
  return asked;
};

/** Both at the table, or one still waiting for the other: the armies, the field, who moves first and how long a turn lasts. */
function Arranging({ view, line, armyFor, onArmy, notice }: { view: View; line: Online } & Pick<Parameters<typeof OnlineLobby>[0], 'armyFor' | 'onArmy' | 'notice'>) {
  const { code, terms, sides } = view.match!;
  const mine = sides[view.seat]!, foe = sides[view.seat === 1 ? 2 : 1];
  const { nation, commander, doctrine } = mine.army;

  const askedArmy = useAsked(mine.army), askedTerms = useAsked(terms);
  const bring = (army: Army) => { askedArmy.current = army; onArmy(army); line.setArmy(army); };
  const change = (part: Partial<Army>) => bring({ ...(askedArmy.current.nation === nation ? askedArmy.current : mine.army), ...part });
  const agree = (part: Partial<Terms>) => { askedTerms.current = { ...askedTerms.current, ...part }; line.setTerms(askedTerms.current); };

  // What is typed stands in the field until the server has it.
  const [name, setName] = useState<string | null>(null);
  useEffect(() => setName(null), [nation, commander]);
  const [seed, setSeed] = useState<string | null>(null);
  useEffect(() => setSeed(null), [terms.seed]);

  // Who starts where is settled once there are two, and it is not left to the lot. (The host comes first in the lobby.)
  const settled = !!foe && terms.first !== 'random';
  const [south, north] = terms.first === 'guest' ? [sides[2], sides[1]] : [sides[1], sides[2]];
  const field = useMemo(
    () => (settled ? newBattle({ 1: south!.army.nation, 2: north!.army.nation }, terms.seed, { 1: south!.army.doctrine, 2: north!.army.doctrine }) : newBattle(undefined, terms.seed)),
    [terms.seed, settled, south?.army.nation, north?.army.nation, south?.army.doctrine, north?.army.doctrine],
  );
  const firstText: Record<Terms['first'], string> = mine.host ? { random: 'By lot', host: 'Me', guest: 'My friend' } : { random: 'By lot', host: 'Your friend', guest: 'You' };

  return (
    <fieldset disabled={view.line !== 'on'} className="min-w-0 flex flex-col gap-5 sm:gap-6">
      {view.line !== 'on' && <p className="bg-red-800 text-white px-3 py-2 text-xs" role="status">{view.failures < 3 ? 'The connection is lost. Calling again…' : 'The match server does not answer. Still trying…'}</p>}
      {mine.host && !foe?.here && <Invitation link={linkTo(code, location.href)} commander={commander} />}

      {/* On a wide screen one's own army stands beside the rest; on a phone the opponent comes first */}
      <div className="grid grid-cols-1 sm:grid-cols-2 sm:grid-rows-[auto_1fr] gap-3 items-start">
        <Opponent side={foe} />
        <div className="sm:col-start-1 sm:row-start-1 sm:row-span-2">
          <ArmyCard
            title="You command"
            whose="Your"
            nation={nation}
            taken={{ nation: foe?.army.nation, note: people => `Your friend commands the ${people}`, open: false }}
            onNation={n => bring(armyFor(n))}
            name={name ?? commander}
            onName={setName}
            onGeneral={chosen => { setName(chosen); if (chosen !== askedArmy.current.commander) change({ commander: chosen }); }}
            doctrine={doctrine}
            onDoctrine={d => change({ doctrine: d })}
          />
        </div>

        <section className="border border-[#141414]/15 p-3 space-y-3">
          <div className="flex gap-3">
            <MapPreview map={field.map} regiments={settled ? field.regiments : []} nations={settled ? field.nations : undefined} size={104} />
            <div className="flex-1 min-w-0 space-y-2">
              {mine.host ? (
                <>
                  <label htmlFor="online-map" className="block text-[10px] uppercase tracking-widest font-mono opacity-50">Map code</label>
                  <input
                    id="online-map"
                    value={seed ?? terms.seed}
                    onChange={e => setSeed(normalizeSeed(e.target.value))}
                    onBlur={() => { if (seed !== null && seed !== terms.seed) agree({ seed }); }}
                    onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                    placeholder="Random"
                    spellCheck={false}
                    className="w-full px-2 py-1.5 border border-[#141414] font-mono font-bold tracking-[0.2em] uppercase bg-white outline-none focus:ring-1 focus:ring-[#141414]"
                  />
                  <button onClick={() => agree({ seed: randomSeed() })} className={button('plain', 'w-full py-2')} title="Roll a new map"><Shuffle size={14} /> New map</button>
                </>
              ) : (
                <>
                  <Label>Map code</Label>
                  <p className="font-mono font-bold tracking-[0.2em]">{terms.seed}</p>
                  <p className={SMALL}>Your friend chooses the map and the terms.</p>
                </>
              )}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>First to move, from the south</Label>
            {mine.host
              ? <div className="flex"><Segmented label="First to move" value={terms.first} options={FIRST.map(f => [f, firstText[f]])} onChange={first => agree({ first })} /></div>
              : <p className="text-sm font-bold">{firstText[terms.first]}</p>}
          </div>
          <div className="space-y-1.5">
            <Label>Minutes for a turn</Label>
            {mine.host
              ? <div className="flex"><Segmented label="Minutes for a turn" value={terms.minutes} options={TURN_MINUTES.map(m => [m, m ? String(m) : 'No limit'])} onChange={minutes => agree({ minutes })} /></div>
              : <p className="text-sm font-bold">{terms.minutes || 'No limit'}</p>}
            <p className={SMALL}>
              {terms.minutes
                ? `A turn that runs out ends by itself. After ${CLAIM_AFTER} in a row without an order, the other side may claim the field.`
                : 'Take as long as you like, even days. Nobody can claim the field if the other stops playing.'}
            </p>
          </div>
        </section>
      </div>

      <div className="space-y-2">
        {notice && <p className="text-xs text-red-800" role="status">{notice}</p>}
        <button onClick={() => line.setReady(!mine.ready)} disabled={!foe} aria-pressed={mine.ready} className={button(mine.ready ? 'plain' : 'dark', 'w-full py-4 text-xs')}>
          {mine.ready ? <><Check size={16} /> Ready</> : <><Swords size={16} /> Ready for battle</>}
        </button>
        <p className="text-xs text-center min-h-4" role="status">
          {!foe ? 'Waiting for your friend to open the link.'
            : !foe.here ? `${foe.army.commander} is away.`
            : mine.ready ? `Waiting for ${foe.army.commander}.`
            : foe.ready ? `${foe.army.commander} is ready and waits for you.` : ''}
        </p>
        <p className={SMALL + ' text-center'}>The match server keeps this battle and both generals' names, and deletes them a week after the last order.</p>
      </div>
    </fieldset>
  );
}

/** The link to send, while the second seat is free. */
function Invitation({ link, commander }: { link: string; commander: string }) {
  const field = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    field.current!.select();
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      // Pages without HTTPS, as on one's own network, have no clipboard of this kind.
      if (!document.execCommand('copy')) return;
    }
    setCopied(true);
  };
  const share = () => navigator.share({ title: 'Regiments', text: `${commander} calls you to battle.`, url: link }).catch(() => { /* closed without sending */ });

  return (
    <section className="border-2 border-[#141414] p-3 sm:p-4 space-y-2">
      <Label>Send this link to your friend</Label>
      <div className="flex flex-wrap gap-2">
        <input ref={field} readOnly value={link} onFocus={e => e.target.select()} aria-label="Link to this battle" className="flex-1 basis-48 min-w-0 px-3 py-2 border border-[#141414]/30 bg-[#E4E3E0]/40 font-mono text-xs outline-none focus:border-[#141414]" />
        <button onClick={copy} className={button('dark')}>{copied ? <><Check size={14} /> Copied</> : <><Copy size={14} /> Copy link</>}</button>
        {'share' in navigator && <button onClick={share} className={button('plain')}><Share2 size={14} /> Share</button>}
      </div>
      <p className={SMALL}>Whoever opens it first takes the other side. It is also your own way back, in this browser.</p>
    </section>
  );
}

/** The other side of the table, to look at only. */
function Opponent({ side }: { side: Side | null }) {
  if (!side) return <div className="border border-dashed border-[#141414]/30 p-6 text-center text-[10px] font-mono uppercase opacity-50">Your friend's army will stand here</div>;
  const { nation, doctrine, commander } = side.army, army = armyOf(doctrine, nation);
  return (
    <div className="border border-[#141414]/15 p-2 space-y-2">
      <p className="text-[10px] font-mono uppercase opacity-60">Your friend commands</p>
      <div className="flex items-center gap-3 px-1">
        <CommanderPortrait name={commander} nation={nation} size={52} />
        <div className="min-w-0 space-y-0.5">
          <p className="font-serif italic text-lg leading-tight break-words">{commander}</p>
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-tight"><NationFlag nation={nation} width={21} /> {NATIONS[nation].adjective}</p>
          <p className={SMALL}>{DOCTRINES[doctrine].name} · {army.deploy.length} regiments · {doctrineMen(doctrine, nation).toLocaleString('en-GB')} men</p>
        </div>
      </div>
      <p className="flex items-center gap-1.5 px-1 text-[10px] font-mono uppercase" role="status">
        <span className={'w-2 h-2 rounded-full ' + (!side.here ? 'bg-[#141414]/25' : side.ready ? 'bg-green-600' : 'bg-amber-500')} aria-hidden />
        {!side.here ? 'Away' : side.ready ? 'Ready' : 'Choosing'}
      </p>
    </div>
  );
}
