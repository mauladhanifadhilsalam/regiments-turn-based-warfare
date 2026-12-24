import React, { useMemo, useState } from 'react';
import { Camera, Shuffle } from 'lucide-react';
import { createSkirmish } from '../game/battle';
import { COMMANDERS, DEFAULT_COMMANDERS, DEFAULT_NATIONS, NATIONS, normalizeCommander, normalizeMapCode } from '../game/engine';
import { SIDES } from '../game/match';
import { Nation } from '../game/types';
import { ArmyPicker } from './ArmyPicker';
import { MapPreview } from './BattleReport';
import { CommanderPortrait } from './CommanderPortrait';
import { useCustomPortraits } from './customPortraits';
import { PortraitEditor } from './PortraitEditor';
import { ARMY_UI, cn } from './theme';
import { Armies } from './usePreferences';

const BLURB: Record<Nation, string> = {
  british: 'Redcoats · Rifles · Royal Artillery · Hussars',
  french: 'Imperial blue · Voltigeurs · Hussards · Chasseurs à cheval',
};

/** The army of player 1. Player 2 has the other. */
const NationPicker = ({ armies: { p1Nation, setP1Nation } }: { armies: Armies }) => (
  <div className="space-y-2">
    <p className="text-xs">Player 1 commands the</p>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Player 1's army">
      {(['british', 'french'] as const).map(n => (
        <button
          key={n}
          role="radio"
          aria-checked={p1Nation === n}
          onClick={() => setP1Nation(n)}
          className={cn('p-3 border-2 flex items-center gap-3 text-left transition-all', p1Nation === n ? ARMY_UI[n].pick : 'border-[#141414]/15 hover:border-[#141414]/60')}
        >
          <span className={cn('w-8 h-6 shrink-0 border border-[#141414]/40', n === 'british' ? 'bg-[#b02a20]' : 'bg-[#23376e]')} />
          <span>
            <span className="block font-bold uppercase tracking-tight">{NATIONS[n].adjective}</span>
            <span className="block text-[9px] font-mono uppercase opacity-60 leading-snug">{BLURB[n]}</span>
          </span>
        </button>
      ))}
    </div>
  </div>
);

const CommanderRow = ({ armies: { names, setName, commander }, nation, player, onPortrait }: {
  armies: Armies;
  nation: Nation;
  player: number;
  onPortrait: () => void;
}) => {
  const custom = useCustomPortraits();
  const known = [...COMMANDERS[nation], ...custom.filter(c => c.nation === nation && !COMMANDERS[nation].includes(c.name)).map(c => c.name)];
  const roll = () => {
    const others = COMMANDERS[nation].filter(c => c !== normalizeCommander(names[nation]));
    setName(nation, others[Math.floor(Math.random() * others.length)]);
  };
  return (
    <div className="flex items-center gap-2 pl-2 pr-1 py-1.5">
      <button
        onClick={onPortrait}
        className="relative shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[#141414] focus-visible:ring-offset-2"
        aria-label={`Change ${commander(nation)}'s portrait`}
        title="Change the portrait"
      >
        <CommanderPortrait name={commander(nation)} nation={nation} size={36} />
        <span className="absolute -bottom-1 -right-1 w-[18px] h-[18px] rounded-full bg-[#141414] text-[#E4E3E0] border-2 border-white flex items-center justify-center" aria-hidden>
          <Camera size={9} />
        </span>
      </button>
      <span className="text-[9px] font-mono uppercase opacity-60 shrink-0">P{player}</span>
      <input
        list={`commanders-${nation}`}
        value={names[nation]}
        onChange={e => setName(nation, e.target.value)}
        onBlur={() => setName(nation, commander(nation))}
        placeholder={DEFAULT_COMMANDERS[nation]}
        aria-label={`${NATIONS[nation].adjective} commander`}
        className="flex-1 min-w-0 bg-transparent font-serif italic text-lg py-1 outline-none focus:underline"
      />
      <datalist id={`commanders-${nation}`}>{known.map(c => <option key={c} value={c} />)}</datalist>
      <button
        onClick={roll}
        className="h-9 w-9 shrink-0 flex items-center justify-center hover:bg-[#141414] hover:text-[#E4E3E0] transition-colors"
        title={`Another ${NATIONS[nation].adjective} commander of the period`}
        aria-label={`Another ${NATIONS[nation].adjective} commander`}
      >
        <Shuffle size={14} />
      </button>
    </div>
  );
};

/** The battlefield of a skirmish: a code that always gives the same one. */
const MapPicker = ({ armies: { nations, doctrines }, code, onCode, onRandom }: {
  armies: Armies;
  code: string;
  onCode: (code: string) => void;
  onRandom: () => void;
}) => {
  const preview = useMemo(
    () => (code ? createSkirmish(1, { mapCode: code, nations, doctrines: { 1: doctrines[nations[1]], 2: doctrines[nations[2]] } }) : null),
    [code, nations[1], doctrines],
  );
  return (
    <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-5 border border-[#141414]/15 p-4">
      {preview
        ? <MapPreview map={preview.map} regiments={preview.regiments} nations={nations} size={112} />
        : <div className="w-[112px] h-[112px] shrink-0 border border-dashed border-[#141414]/30 flex items-center justify-center text-[9px] font-mono uppercase opacity-50 text-center p-2">Random map</div>}
      <div className="flex-1 space-y-2">
        <label htmlFor="map-code" className="block text-xs">Map code</label>
        <div className="flex gap-2">
          <input
            id="map-code"
            value={code}
            onChange={e => onCode(normalizeMapCode(e.target.value))}
            placeholder="Random"
            spellCheck={false}
            className="w-36 px-3 py-2 border border-[#141414] font-mono text-lg font-bold tracking-[0.2em] uppercase bg-white outline-none focus:ring-1 focus:ring-[#141414]"
          />
          <button
            onClick={onRandom}
            className="px-3 border border-[#141414] text-[10px] font-bold uppercase tracking-widest flex items-center gap-2 hover:bg-[#141414] hover:text-[#E4E3E0] transition-colors"
            title="Roll a new map"
          >
            <Shuffle size={14} /> New map
          </button>
        </div>
        <p className="text-xs opacity-60 leading-snug">
          The same code always gives the same battlefield. It is the same for both sides, so note it to fight there again or to compare two generals.
        </p>
      </div>
    </div>
  );
};

/** Who leads the two armies, and for a skirmish also which armies they are and where they meet. */
export const ArmySetup = ({ armies, skirmish, code, onCode, onRandom }: {
  armies: Armies;
  skirmish: boolean;
  code: string;
  onCode: (code: string) => void;
  onRandom: () => void;
}) => {
  const [portraitFor, setPortraitFor] = useState<Nation | null>(null);
  const nations = skirmish ? armies.nations : DEFAULT_NATIONS;
  return (
    <div className="space-y-4">
      {skirmish && <NationPicker armies={armies} />}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {SIDES.map(side => (
          <div key={nations[side]} className="border border-[#141414]/15">
            <CommanderRow armies={armies} nation={nations[side]} player={side} onPortrait={() => setPortraitFor(nations[side])} />
            {skirmish && <ArmyPicker nation={nations[side]} player={side} value={armies.doctrines[nations[side]]} onChange={d => armies.setDoctrine(nations[side], d)} />}
          </div>
        ))}
      </div>
      <p className="text-xs opacity-60">
        Pick a general of the period, or type any name and choose the portrait to give them your own.{skirmish && ' The four kinds of army cost about the same.'}
      </p>
      {skirmish && <MapPicker armies={armies} code={code} onCode={onCode} onRandom={onRandom} />}
      {portraitFor && <PortraitEditor name={armies.commander(portraitFor)} nation={portraitFor} onClose={() => setPortraitFor(null)} />}
    </div>
  );
};
