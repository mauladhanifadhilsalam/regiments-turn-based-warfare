import { createInitialRegiment, ID_PREFIX } from '../game/engine';
import { Side, UnitType } from '../game/types';
import { Corps, Link, Operation, Region } from './types';

/*
 * The Hundred Days, 15 to 18 June 1815. One regiment in the game stands for
 * about 4,000 men, so most of them carry the name of a division or a brigade.
 * The road network is simplified.
 */

const COALITION: Side = 1, FRENCH: Side = 2;

const regions: Region[] = [
  { id: 'brussels', name: 'Brussels', x: 5, y: 0, depot: COALITION, ground: { seed: 11, objective: 'City Gate', woods: 4, hills: 2, houses: 5 } },
  { id: 'hal', name: 'Hal', x: 3, y: 2, ground: { seed: 12, objective: 'Market Square', woods: 5, hills: 3, houses: 4, river: 'east' } },
  { id: 'mont-saint-jean', name: 'Mont-Saint-Jean', x: 5, y: 3, ground: { seed: 13, objective: 'Farm', woods: 4, hills: 7, houses: 3 } },
  { id: 'wavre', name: 'Wavre', x: 8, y: 3, ground: { seed: 14, objective: 'Bridge Head', woods: 5, hills: 3, houses: 4, river: 'west' } },
  { id: 'nivelles', name: 'Nivelles', x: 3, y: 5, ground: { seed: 15, objective: 'Abbey', woods: 5, hills: 3, houses: 4 } },
  { id: 'genappe', name: 'Genappe', x: 5, y: 5, ground: { seed: 16, objective: 'High Street', woods: 5, hills: 2, houses: 3, river: 'west' } },
  { id: 'quatre-bras', name: 'Quatre Bras', x: 5, y: 7, ground: { seed: 17, objective: 'Crossroads', woods: 7, hills: 2, houses: 2 } },
  { id: 'ligny', name: 'Ligny', x: 7, y: 8, ground: { seed: 18, objective: 'Church', woods: 4, hills: 4, houses: 4 } },
  { id: 'charleroi', name: 'Charleroi', x: 5, y: 10, ground: { seed: 19, objective: 'Bridge', woods: 5, hills: 3, houses: 4, river: 'east' } },
  { id: 'thuin', name: 'Thuin', x: 3, y: 10, ground: { seed: 23, objective: 'Bridge', woods: 6, hills: 4, houses: 3, river: 'west' } },
  { id: 'beaumont', name: 'Beaumont', x: 4, y: 12, depot: FRENCH, ground: { seed: 22, objective: 'Château', woods: 6, hills: 3, houses: 3 } },
  { id: 'gembloux', name: 'Gembloux', x: 9, y: 6, ground: { seed: 20, objective: 'Abbey', woods: 4, hills: 3, houses: 2 } },
  { id: 'namur', name: 'Namur', x: 11, y: 9, depot: COALITION, ground: { seed: 21, objective: 'Citadel', woods: 4, hills: 5, houses: 5 } },
];

const links: Link[] = [
  { between: ['brussels', 'hal'] },
  { between: ['brussels', 'mont-saint-jean'] },
  { between: ['brussels', 'wavre'] },
  { between: ['hal', 'nivelles'] },
  { between: ['mont-saint-jean', 'nivelles'] },
  { between: ['mont-saint-jean', 'genappe'] },
  { between: ['mont-saint-jean', 'wavre'], track: true },
  { between: ['genappe', 'quatre-bras'] },
  { between: ['nivelles', 'quatre-bras'] },
  { between: ['quatre-bras', 'ligny'] },
  { between: ['quatre-bras', 'charleroi'] },
  { between: ['charleroi', 'ligny'] },
  { between: ['charleroi', 'beaumont'] },
  { between: ['charleroi', 'thuin'] },
  { between: ['thuin', 'beaumont'] },
  { between: ['thuin', 'quatre-bras'] },
  { between: ['thuin', 'nivelles'], track: true },
  { between: ['ligny', 'gembloux'] },
  { between: ['ligny', 'namur'] },
  { between: ['gembloux', 'namur'] },
  { between: ['gembloux', 'wavre'] },
];

/** The rivers as they are drawn on the map: the Sambre, the Senne and the Dyle. Only on a battlefield do they stand in anyone's way. */
export const WATERS: { x: number; y: number }[][] = [
  [{ x: 2, y: 11 }, { x: 3.7, y: 11 }, { x: 4.4, y: 10.5 }, { x: 5.8, y: 10.5 }, { x: 7, y: 11 }, { x: 9, y: 11 }, { x: 10.2, y: 10 }, { x: 12.2, y: 10 }],
  [{ x: 3.6, y: -0.5 }, { x: 3.6, y: 3.9 }],
  [{ x: 4.2, y: 5.5 }, { x: 5.8, y: 4.5 }, { x: 7.3, y: 4 }, { x: 7.3, y: 1.5 }],
];

export const HUNDRED_DAYS: Operation = {
  id: 'hundred-days',
  title: 'The Hundred Days',
  situation: 'June 1815. Napoleon has crossed the border at Charleroi with one army. Two enemy armies are spread out in front of him: the Anglo-Allied army around Brussels, and the Prussians around Namur. Together they are stronger than he is. One at a time, they are not.',
  sides: {
    1: { name: 'The Coalition', task: 'Until the evening of 18 June, keep the French out of Brussels and off Mont-Saint-Jean. Taking Beaumont, where the French supplies come from, ends it at once.', goal: 'beaumont' },
    2: { name: 'The French', task: 'Take Brussels and keep it supplied, or break both enemy armies: that is a decisive victory. To stand at Mont-Saint-Jean on the evening of 18 June is a minor one.', goal: 'brussels' },
  },
  foothold: 'mont-saint-jean',
  holdsOut: COALITION,
  firstSide: FRENCH,
  turns: [15, 16, 17, 18].flatMap(day => [`${day} June, morning`, `${day} June, evening`]),
  armies: [
    { id: 'anglo-allied', name: 'The Anglo-Allied army', side: COALITION, general: 'General Wellington' },
    { id: 'prussian', name: 'The Prussian army', side: COALITION, general: 'Marshal Blücher' },
    { id: 'french', name: 'The Army of the North', side: FRENCH, general: 'Emperor Napoléon' },
  ],
  regions,
  links,
};

const men = (type: UnitType) => createInitialRegiment('', type, 1, 0, 0, 0, () => 0).maxMen;
/** Men in a regiment of each type that has all of them. */
export const FULL_STRENGTH: Record<UnitType, number> = {
  line_infantry: men('line_infantry'), light_infantry: men('light_infantry'), cannon: men('cannon'), hussars: men('hussars'), chasseurs: men('chasseurs'),
};

/** Newly raised troops and militia have fewer men who can be relied on. */
const RAW = 0.5;

type Roll = [UnitType, string, number?][];
const line = (...names: string[]): Roll => names.map(n => ['line_infantry', n]);
const raw = (...names: string[]): Roll => names.map(n => ['line_infantry', n, RAW]);
const light = (...names: string[]): Roll => names.map(n => ['light_infantry', n]);
const guns = (name: string): Roll => [['cannon', name]];
const heavy = (...names: string[]): Roll => names.map(n => ['hussars', n]);
const mounted = (...names: string[]): Roll => names.map(n => ['chasseurs', n]);

interface Draft {
  id: string;
  name: string;
  army: string;
  /** Where it is, or where it arrives: the first of these regions that is still free. */
  at: string[];
  /** The turn it arrives, if it is not there from the start. */
  turn?: number;
  surprisedUntil?: number;
  cavalry?: boolean;
  roll: Roll[];
}

/** Both armies as they stood on the morning of 15 June. */
const DRAFTS: Draft[] = [
  { id: 'erlon', name: "d'Erlon's I Corps", army: 'french', at: ['thuin'], roll: [
    line("Quiot's Division", "Donzelot's Division", "Marcognet's Division", "Durutte's Division"), mounted("Jacquinot's Cavalry"), guns("d'Erlon's Artillery")] },
  { id: 'reille', name: "Reille's II Corps", army: 'french', at: ['thuin'], roll: [
    line("Bachelu's Division", "Jérôme's Division", "Foy's Division"), light("Girard's Division"), mounted("Piré's Cavalry"), guns("Reille's Artillery")] },
  { id: 'vandamme', name: "Vandamme's III Corps", army: 'french', at: ['charleroi'], roll: [
    line("Lefol's Division", "Habert's Division", "Berthezène's Division"), light("Vandamme's Light Infantry"), mounted("Domon's Cavalry"), guns("Vandamme's Artillery")] },
  { id: 'gerard', name: "Gérard's IV Corps", army: 'french', at: ['beaumont'], turn: 2, roll: [
    line("Pécheux's Division", "Vichery's Division", "Hulot's Division"), light("Gérard's Light Infantry"), heavy("Maurin's Cavalry"), guns("Gérard's Artillery")] },
  { id: 'lobau', name: "Lobau's VI Corps", army: 'french', at: ['beaumont'], turn: 2, roll: [
    line("Simmer's Division", "Jeanin's Division"), light("Teste's Division"), guns("Lobau's Artillery")] },
  { id: 'guard', name: 'The Imperial Guard', army: 'french', at: ['charleroi'], roll: [
    line('Grenadiers of the Old Guard', 'Chasseurs of the Old Guard', 'Grenadiers of the Middle Guard', 'Chasseurs of the Middle Guard'), light('Young Guard Voltigeurs', 'Young Guard Tirailleurs'),
    heavy("Guyot's Heavy Cavalry"), mounted("Lefebvre-Desnouettes' Light Cavalry"), guns('Guard Foot Artillery'), guns('Guard Horse Artillery')] },
  { id: 'grouchy', name: "Grouchy's Reserve Cavalry", army: 'french', at: ['charleroi'], cavalry: true, roll: [
    heavy("Milhaud's Cuirassiers", "Kellermann's Cuirassiers", "Pajol's Hussars"), mounted("Exelmans' Dragoons")] },

  { id: 'orange', name: "Orange's I Corps", army: 'anglo-allied', at: ['nivelles'], surprisedUntil: 3, roll: [
    line("Cooke's Guards", "Alten's Division"), raw("Perponcher's Division", "Chassé's Division"), light("Kielmansegge's Light Infantry"),
    mounted("Collaert's Cavalry"), guns("Orange's Artillery")] },
  { id: 'hill', name: "Hill's II Corps", army: 'anglo-allied', at: ['hal', 'brussels'], turn: 4, roll: [
    line("Clinton's Division", "Colville's Division"), raw("Stedman's Division"), light("Adam's Light Brigade"), guns("Hill's Artillery")] },
  { id: 'reserve', name: "Wellington's Reserve", army: 'anglo-allied', at: ['brussels'], surprisedUntil: 3, roll: [
    line("Picton's Division", "Cole's Division"), raw('Brunswick Corps', "Kruse's Nassau Brigade"), light('95th Rifles'), guns('Reserve Artillery')] },
  { id: 'uxbridge', name: "Uxbridge's Cavalry", army: 'anglo-allied', at: ['hal', 'brussels'], turn: 3, cavalry: true, roll: [
    heavy("Somerset's Household Cavalry", "Ponsonby's Union Brigade"), mounted("Vivian's Light Cavalry")] },

  { id: 'zieten', name: "Zieten's I Corps", army: 'prussian', at: ['ligny'], roll: [
    line("Steinmetz's Brigade", "Pirch II's Brigade"), raw("Jagow's Brigade", "Henckel's Brigade"), light("Zieten's Fusiliers", 'Silesian Rifles'),
    mounted("Röder's Cavalry"), guns("Zieten's Artillery")] },
  { id: 'pirch', name: "Pirch's II Corps", army: 'prussian', at: ['namur'], surprisedUntil: 1, roll: [
    line("Tippelskirch's Brigade", "Krafft's Brigade"), raw("Brause's Brigade", "Langen's Brigade"), light("Pirch's Fusiliers"),
    heavy("Sohr's Hussars"), mounted("Thümen's Dragoons"), guns("Pirch's Artillery")] },
  { id: 'thielemann', name: "Thielemann's III Corps", army: 'prussian', at: ['namur', 'gembloux'], turn: 3, roll: [
    line("Borcke's Brigade"), raw("Kemphen's Brigade", "Luck's Brigade", "Stülpnagel's Brigade"), heavy("Hobe's Cavalry"), guns("Thielemann's Artillery")] },
  { id: 'bulow', name: "Bülow's IV Corps", army: 'prussian', at: ['gembloux', 'namur', 'wavre'], turn: 5, roll: [
    line("Hake's Brigade"), raw("Ryssel's Brigade", "Losthin's Brigade", "Hiller's Brigade"), light("Bülow's Fusiliers"),
    mounted("Prince Wilhelm's Cavalry"), guns("Bülow's Artillery")] },
];

export const orderOfBattle = (): Corps[] => DRAFTS.map(({ id, name, army, at, turn, surprisedUntil = null, cavalry = false, roll }) => {
  const raised: Partial<Record<UnitType, number>> = {};
  return {
    id,
    name,
    army,
    side: HUNDRED_DAYS.armies.find(a => a.id === army)!.side,
    cavalry,
    at: turn ? null : at[0],
    arrives: turn ? { turn, at } : null,
    regiments: roll.flat().map(([type, regiment, quality = 1]) => {
      raised[type] = (raised[type] ?? 0) + 1;
      const men = Math.round(FULL_STRENGTH[type] * quality);
      return { id: `${id}-${ID_PREFIX[type]}${raised[type]}`, name: regiment, type, full: men, men, stragglers: 0 };
    }),
    marches: surprisedUntil ? 0 : cavalry ? 2 : 1,
    canForce: !surprisedUntil && !cavalry,
    tired: false,
    gaveWay: false,
    surprisedUntil,
    halfway: null,
    busy: false,
  };
});

/** The regions each side holds at the start. */
export const START_CONTROL: { [region: string]: Side } = Object.fromEntries(regions.map(r => [r.id, ['charleroi', 'thuin', 'beaumont'].includes(r.id) ? FRENCH : COALITION]));
