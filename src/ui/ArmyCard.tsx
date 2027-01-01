import { useState } from 'react';
import { Camera, Shuffle } from 'lucide-react';
import { COMMANDERS, DEFAULT_COMMANDERS, NATIONS, NATION_LIST, normalizeCommander } from '../game/engine';
import { ArmyDoctrine, Nation } from '../game/types';
import { ArmyPicker } from './ArmyPicker';
import { CommanderPortrait } from './CommanderPortrait';
import { NationFlag } from './NationFlag';
import { PortraitEditor } from './PortraitEditor';
import { useCustomPortraits } from './customPortraits';
import { TEAM } from './teamColors';

const NATION_BLURB: Record<Nation, string> = {
  british: 'Redcoats · Foot Guards · Rifles · Royal Marines · Rocket Troop',
  french: 'Imperial blue · Old and Young Guard · Voltigeurs · Hussards · Polish Lancers',
  prussian: 'Prussian blue · Guard Grenadiers · Death\'s Head Hussars · Landwehr · Volunteer Jäger',
  russian: 'Dark green · Pavlovsky Grenadiers · Yegers · Akhtyrka Hussars · Don Cossacks · Position Battery',
  austrian: 'White coats · Hungarian Grenadiers · Jäger · Hessen-Homburg Hussars · O\'Reilly\'s Chevauxlegers · Grenzer · Cavalry Battery',
  polish: 'The Duchy of Warsaw in navy and crimson · Grenadiers · Voltigeurs · 10th Hussars · Mounted Chasseurs · Krakusi · 14th Cuirassiers',
  spanish: 'White coats of 1808 · Provincial Grenadiers · Volunteers of Catalonia · María Luisa Hussars · King\'s Dragoons · Garrochistas · Guerrilleros',
  bavarian: 'Cornflower blue under the crested Raupenhelm · Leib Grenadiers · Light battalions · Hussars · Chevaulegers · Taxis Dragoons · Mountain Riflemen',
  saxon: 'White coats and cocked hats of 1806 · Life Grenadier Guard · Schützen · Hussars · Prince Clemens\'s Chevaulegers · Garde du Corps · Zastrow Cuirassiers',
  swedish: 'Blue and yellow under tall round hats · Life Grenadiers · Finnish Jägers · Mörner\'s Hussars · Småland Light Dragoons · Finnish Infantry · Wendes Horse Battery',
  portuguese: 'Dark blue under the tall barretina · Grenadiers · Caçadores in brown · Legion of Light Troops · Alcântara Cavalry · Lusitanian Legion · Ordenança',
  danish: 'Denmark and Norway in red over dark blue · Royal Foot Guard · Schleswig Jägers · Light-blue Hussars · Funen Light Dragoons · Gunboats · Norwegian Ski Battalion',
  neapolitan: 'Murat\'s white and amaranth · Guard Grenadiers · Light infantry · Horse Velites · Cavalleggeri · Real Africano · Guards of Honour',
};

/** A player's side before a battle: which army it is, the general who commands it and the regiments it fields. */
export function ArmyCard({ title, whose, nation, taken, onNation, name, onName, onGeneral, doctrine, onDoctrine }: {
  title: string;
  /** For screen readers: "Player 1's" or "Your". */
  whose: string;
  nation: Nation;
  /** The army on the other side, what choosing it would mean, and whether that can be done. */
  taken: { nation?: Nation; note: (people: string) => string; open: boolean };
  onNation: (nation: Nation) => void;
  /** The general's name as it stands in the field, what is typed there, and the general once settled on. */
  name: string;
  onName: (typed: string) => void;
  onGeneral: (name: string) => void;
  doctrine: ArmyDoctrine;
  onDoctrine: (doctrine: ArmyDoctrine) => void;
}) {
  // Generals the player gave a portrait are offered again by name.
  const customPortraits = useCustomPortraits();
  const [portraying, setPortraying] = useState(false);
  const general = normalizeCommander(name) || DEFAULT_COMMANDERS[nation];
  const roll = () => {
    const others = COMMANDERS[nation].filter(c => c !== normalizeCommander(name));
    onGeneral(others[Math.floor(Math.random() * others.length)]);
  };
  return (
    <div className="border border-[#141414]/15">
      <div className="p-2 pb-1 space-y-1.5">
        <p className="text-[10px] font-mono uppercase opacity-60">{title}</p>
        {/* The first four armies share a row, the rest follow in threes: thirteen leave no gap */}
        <div className="grid grid-cols-12 gap-1" role="radiogroup" aria-label={`${whose} army`}>
          {NATION_LIST.map((k, i) => {
            const isTaken = k === taken.nation;
            return (
              <button
                key={k}
                role="radio"
                aria-checked={nation === k}
                onClick={() => onNation(k)}
                disabled={isTaken && !taken.open}
                title={isTaken ? taken.note(NATIONS[k].people) : `Command the ${NATIONS[k].people}`}
                className={[
                  'py-1.5 border-2 flex flex-col items-center gap-1 transition-colors',
                  i < 4 ? 'col-span-3' : 'col-span-4',
                  nation === k ? TEAM[k].pick : 'border-[#141414]/15 enabled:hover:border-[#141414]/60',
                ].join(' ')}
              >
                <NationFlag nation={k} className={isTaken ? 'opacity-40' : undefined} />
                <span className={'text-[10px] font-bold uppercase tracking-tight leading-none' + (isTaken ? ' opacity-50' : '')}>{NATIONS[k].adjective}</span>
              </button>
            );
          })}
        </div>
        <p className="text-[9px] font-mono uppercase opacity-60 leading-snug">{NATION_BLURB[nation]}</p>
      </div>
      <div className="flex items-center gap-2 pl-2 pr-1 py-1.5">
        <button
          onClick={() => setPortraying(true)}
          className="relative shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[#141414] focus-visible:ring-offset-2"
          aria-label={`Change ${general}'s portrait`}
          title="Change the portrait"
        >
          <CommanderPortrait name={general} nation={nation} size={36} />
          <span className="absolute -bottom-1 -right-1 w-[18px] h-[18px] rounded-full bg-[#141414] text-[#E4E3E0] border-2 border-white flex items-center justify-center" aria-hidden>
            <Camera size={9} />
          </span>
        </button>
        <input
          list={`commanders-${nation}`}
          value={name}
          onChange={e => onName(e.target.value.slice(0, 40))}
          onBlur={() => onGeneral(general)}
          onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
          placeholder={DEFAULT_COMMANDERS[nation]}
          aria-label={`${NATIONS[nation].adjective} commander`}
          // Smaller type for the longest names, so that they fit the field.
          className={[
            'flex-1 min-w-0 bg-transparent font-serif italic py-1 outline-none focus:underline',
            name.length > 21 ? 'text-base' : 'text-lg',
            name.length > 17 ? 'max-[340px]:text-sm' : '',
          ].join(' ')}
        />
        <datalist id={`commanders-${nation}`}>
          {[...COMMANDERS[nation], ...customPortraits.filter(c => c.nation === nation && !COMMANDERS[nation].includes(c.name)).map(c => c.name)].map(c => <option key={c} value={c} />)}
        </datalist>
        <button
          onClick={roll}
          className="h-9 w-9 shrink-0 flex items-center justify-center hover:bg-[#141414] hover:text-[#E4E3E0] transition-colors"
          title={`Another ${NATIONS[nation].adjective} commander of the period`}
          aria-label={`Another ${NATIONS[nation].adjective} commander`}
        >
          <Shuffle size={14} />
        </button>
      </div>
      <ArmyPicker nation={nation} whose={whose} value={doctrine} onChange={onDoctrine} />
      {portraying && <PortraitEditor name={general} nation={nation} onClose={() => setPortraying(false)} />}
    </div>
  );
}
