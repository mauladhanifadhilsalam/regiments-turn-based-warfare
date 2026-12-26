import { Nation } from '../../game/types';

/*
 * Uniforms c. 1812–1815, keyed by the army a player chose: British regiments
 * (Foot Guards, Rifles, Royal Artillery, Royal Hussars...) in red, French ones
 * (Garde Nationale, Voltigeurs, Hussards, Chasseurs à Cheval...) in imperial blue.
 * Prussians wear the dark blue coat and grey trousers of 1813, with oilskin covers on
 * their shakos; Russians dark green with red collars under the dished kiwer of 1812.
 */

const WHITE = '#efece4';
const BLACK = '#26241f';
const GOLD = '#d9b44a';

const BRIT_RED = '#b02a20';
const BRIT_BUFF = '#dcc68c';
const BRIT_GREY = '#767a82';
const RIFLE_GREEN = '#33462f';
const BRIT_NAVY = '#27365e';

const FR_BLUE = '#27407f';
const FR_RED = '#b3261e';
const FR_GREEN = '#2f5a3c';
const CHAMOIS = '#d6b766';
const PL_CRIMSON = '#ad2446';

const PR_BLUE = '#232f58';
const PR_RED = '#b3302a';
const PR_GREY = '#81848b';
const PR_GREEN = '#36503a';
const SILVER = '#c9ccd1';
const SILESIAN = '#dcae3c';

const RU_GREEN = '#2a4533';
const RU_RED = '#b22f26';
const RU_YELLOW = '#d8b13e';
const RU_TURQUOISE = '#6db4b0';

export type Headgear = 'belgic' | 'stovepipe' | 'french' | 'bicorne' | 'oilskin' | 'fieldcap' | 'kiwer' | 'bearskin' | 'guardshako' | 'mitre'
  /** The marines' lacquered round hat, and the horse artillery's crested helmet. */
  | 'roundhat' | 'tarleton'
  /** The Landwehr's soft peaked cap with its white metal cross. */
  | 'landwehrcap';

export interface FootUniform {
  coat: string;
  /** Collar, cuffs and shoulder straps. */
  facing: string;
  /** Plastron lapels (French), or null for a single-breasted coat. */
  lapels: string | null;
  /** Horizontal lace loops across the chest (British "bastion" lace), or null. */
  lace: string | null;
  turnbacks: string;
  /** A long coat, its skirts reaching to the knee, instead of one cut away into tails. */
  longCoat?: boolean;
  trousers: string;
  belts: string;
  plume: string;
  headgear: Headgear;
  /** The knapsack, and the coat or blanket rolled on top of it. */
  pack: { body: string; roll: string | null } | null;
  /** What sits on the shoulders: plain straps, worsted tufts, fringed epaulettes, or a drummer's laced "swallow's nests". */
  shoulders: { kind: 'strap' | 'tuft' | 'epaulette' | 'nest'; color: string };
  /** Long black gaiters to the knee, or short ones under the trousers. */
  gaiters: 'long' | 'short';
  /** Two rows of buttons on a double-breasted coat, in this colour. */
  buttons?: string;
  /** Cloth straps along the tops of the shoulders. */
  straps?: string;
  /** An edging on the collar and cuffs, where they would be lost against the coat. */
  piping?: string;
  /** The collar, where it differs from the cuffs. */
  collar?: string;
  /** Guards' lace: two bars at each side of the collar. */
  litzen?: string;
  /** Long-service stripes on the upper arm. */
  chevrons?: string;
  /** A standard bearer's broad cloth belt and the lace along its edges. */
  colourBelt?: { cloth: string; lace: string };
  /** Wears the officers' waist sash without being one. */
  sash?: boolean;
  /** A buttoned flap down the outside of each cuff. */
  cuffFlap?: string;
  /** A short sabre worn beside the bayonet, with a tassel of this colour on its white knot. */
  swordKnot?: string;
  /** The greatcoat, rolled and slung over the left shoulder. */
  greatcoat?: string;
  /** Cords looped round the cap, and whether it carries a tall plume or a pompon. */
  cords?: string;
  tallPlume?: boolean;
}

type CoreFootKind = 'line' | 'light' | 'gunner' | 'officer' | 'lightOfficer' | 'drummer' | 'bearer'
  | 'grenadier' | 'grenadierOfficer' | 'grenadierBearer';

/** Regiments only one army has. */
export type NationalFootKind = 'youngGuard' | 'marine' | 'marineOfficer' | 'marineBearer' | 'rocketeer'
  | 'landwehr' | 'landwehrOfficer' | 'landwehrBearer' | 'volunteerJaeger';
export type FootKind = CoreFootKind | NationalFootKind;

const britLine: FootUniform = {
  coat: BRIT_RED, facing: BRIT_BUFF, lapels: null, lace: WHITE, turnbacks: WHITE,
  trousers: BRIT_GREY, belts: WHITE, plume: WHITE, headgear: 'belgic',
  pack: { body: BLACK, roll: '#8d9099' },
  shoulders: { kind: 'tuft', color: WHITE }, gaiters: 'short',
};

const frLine: FootUniform = {
  coat: FR_BLUE, facing: FR_RED, lapels: WHITE, lace: null, turnbacks: WHITE,
  trousers: WHITE, belts: WHITE, plume: '#2f7a46', headgear: 'french',
  pack: { body: '#8a6844', roll: '#a89c84' },
  shoulders: { kind: 'strap', color: FR_BLUE }, gaiters: 'long',
};

const britRifles: FootUniform = {
  coat: RIFLE_GREEN, facing: BLACK, lapels: null, lace: BLACK, turnbacks: RIFLE_GREEN,
  trousers: '#2b3728', belts: BLACK, plume: '#2c5a38', headgear: 'stovepipe', pack: null,
  shoulders: { kind: 'tuft', color: BLACK }, gaiters: 'short',
};

const frVoltigeurs: FootUniform = {
  coat: FR_BLUE, facing: CHAMOIS, lapels: FR_BLUE, lace: null, turnbacks: WHITE,
  trousers: FR_BLUE, belts: WHITE, plume: CHAMOIS, headgear: 'french', pack: null,
  shoulders: { kind: 'epaulette', color: '#7f9a4a' }, gaiters: 'short',
};

// Prussian musketeers: closed blue coats, grey trousers, the greatcoat rolled across the chest.
const prLine: FootUniform = {
  coat: PR_BLUE, facing: PR_RED, lapels: null, lace: null, turnbacks: PR_RED,
  trousers: PR_GREY, belts: WHITE, plume: WHITE, headgear: 'oilskin',
  pack: { body: '#7a5636', roll: null },
  shoulders: { kind: 'strap', color: PR_BLUE }, gaiters: 'short',
  buttons: '#d2a947', straps: WHITE, greatcoat: '#9a9b9e', cuffFlap: PR_BLUE, swordKnot: PR_RED,
};

// Prussian Jäger: green coats with red collars, black belts and hunting rifles.
const prJaeger: FootUniform = {
  ...prLine, coat: PR_GREEN, belts: BLACK, pack: null, shoulders: { kind: 'strap', color: PR_GREEN }, straps: PR_RED, greatcoat: undefined, cuffFlap: undefined, swordKnot: '#4f7d4a',
};

// The Silesian Landwehr: a long blue Litewka with the province's yellow collar, a soft cap and whatever trousers they came in.
const prLandwehr: FootUniform = {
  ...prLine, facing: PR_BLUE, collar: SILESIAN, turnbacks: PR_BLUE, longCoat: true, trousers: '#b7b0a0', belts: BLACK, headgear: 'landwehrcap',
  pack: null, straps: SILESIAN, greatcoat: '#8d8a84', cuffFlap: undefined, swordKnot: undefined,
};

// Volunteer Jäger, who clothed and armed themselves: hunting green, field caps, and a blanket of their own over the shoulder.
const prVolunteer: FootUniform = {
  ...prJaeger, headgear: 'fieldcap', trousers: '#8f8b82', greatcoat: '#8b6a45',
};

// Russian grenadiers: green coats, red collars and shoulder straps, white trousers, tall black plumes.
const ruLine: FootUniform = {
  coat: RU_GREEN, facing: RU_RED, lapels: null, lace: null, turnbacks: RU_RED,
  trousers: WHITE, belts: WHITE, plume: BLACK, headgear: 'kiwer', cords: WHITE, tallPlume: true,
  pack: { body: BLACK, roll: '#94897a' },
  shoulders: { kind: 'strap', color: RU_GREEN }, gaiters: 'long',
  buttons: '#d2a947', straps: RU_RED, cuffFlap: RU_GREEN, swordKnot: RU_RED,
};

// Russian Jägers: green from collar to ankle, piped red, with black belts.
const ruJaeger: FootUniform = {
  ...ruLine, facing: RU_GREEN, piping: RU_RED, trousers: '#2f4a37', belts: BLACK, plume: '#4f8a57', cords: '#4f8a57', tallPlume: false,
  pack: null, straps: '#7fa6c9', gaiters: 'short',
};

// The colours are carried by picked men, marked out by rank lace, gloves and a broad laced belt:
// a British ensign, a French porte-aigle, and Prussian and Russian sergeants.
const britBearer: FootUniform = {
  ...britLine, lace: GOLD, cords: GOLD, pack: null, shoulders: { kind: 'epaulette', color: GOLD }, sash: true, colourBelt: { cloth: WHITE, lace: GOLD },
};
const frBearer: FootUniform = {
  ...frLine, piping: GOLD, plume: FR_RED, tallPlume: true, cords: GOLD, pack: null, shoulders: { kind: 'epaulette', color: GOLD }, colourBelt: { cloth: FR_BLUE, lace: GOLD },
};
const prBearer: FootUniform = {
  ...prLine, piping: GOLD, headgear: 'guardshako', cords: undefined, pack: null, greatcoat: undefined, colourBelt: { cloth: PR_RED, lace: SILVER },
};
const ruBearer: FootUniform = {
  ...ruLine, piping: GOLD, cords: '#e2b23c', pack: null, colourBelt: { cloth: RU_RED, lace: GOLD },
};

// 1st Foot Guards: royal blue facings, laced wings and the bearskin.
const britGrenadier: FootUniform = {
  ...britLine, facing: '#2b3a72', headgear: 'bearskin', plume: WHITE, shoulders: { kind: 'nest', color: BRIT_RED }, swordKnot: WHITE,
};
// Grenadiers of the Old Guard: bearskins with copper plates, red epaulettes and long-service stripes.
const frGrenadier: FootUniform = {
  ...frLine, collar: FR_BLUE, headgear: 'bearskin', plume: '#c0272d', shoulders: { kind: 'epaulette', color: '#c0272d' },
  cuffFlap: WHITE, chevrons: '#c0272d', swordKnot: '#c0272d', turnbacks: FR_RED,
};
// Prussian Guard Grenadiers in parade order: white lace, white trousers and the tall black bush.
const prGrenadier: FootUniform = {
  ...prLine, headgear: 'guardshako', plume: BLACK, tallPlume: true, cords: WHITE, litzen: WHITE, trousers: WHITE, gaiters: 'long', greatcoat: undefined,
  pack: { body: '#7a5636', roll: '#9a9b9e' },
};
// The Pavlovsky Grenadiers, who kept their brass mitre caps by the Tsar's leave.
const ruGrenadier: FootUniform = { ...ruLine, headgear: 'mitre', plume: WHITE, litzen: GOLD };

// Tirailleurs of the Young Guard: blue from collar to skirt, red shoulder straps, shakos with a tall plume.
const frYoungGuard: FootUniform = {
  ...frLine, lapels: FR_BLUE, turnbacks: FR_RED, plume: WHITE, tallPlume: true, cords: '#c0272d', straps: '#c0272d', gaiters: 'short', cuffFlap: FR_BLUE, swordKnot: '#c0272d',
};
// Royal Marines: scarlet with royal blue facings, white trousers and a black round hat.
const britMarine: FootUniform = {
  ...britLine, facing: '#2b3a72', trousers: '#e6e1d4', headgear: 'roundhat', pack: null, shoulders: { kind: 'strap', color: BRIT_RED }, straps: '#2b3a72',
};

const FOOT_UNIFORMS: Record<Nation, Record<CoreFootKind, FootUniform> & Partial<Record<NationalFootKind, FootUniform>>> = {
  british: {
    line: britLine,
    bearer: britBearer,
    grenadier: britGrenadier,
    grenadierOfficer: { ...britGrenadier, lace: GOLD, cords: GOLD, pack: null, shoulders: { kind: 'epaulette', color: GOLD } },
    grenadierBearer: { ...britBearer, facing: britGrenadier.facing, headgear: 'bearskin' },
    // 95th Rifles: rifle-green jackets, black facings and belts.
    light: britRifles,
    lightOfficer: { ...britRifles, headgear: 'bicorne', shoulders: { kind: 'strap', color: BLACK } },
    // Royal Artillery: dark blue with red facings and yellow lace.
    gunner: {
      coat: BRIT_NAVY, facing: BRIT_RED, lapels: null, lace: GOLD, turnbacks: BRIT_RED,
      trousers: BRIT_GREY, belts: WHITE, plume: WHITE, headgear: 'belgic', pack: null,
      shoulders: { kind: 'tuft', color: GOLD }, gaiters: 'short',
    },
    officer: { ...britLine, lace: GOLD, headgear: 'bicorne', pack: null, shoulders: { kind: 'epaulette', color: GOLD } },
    // Drummers wore "reversed colours": the regiment's facing colour as their coat.
    drummer: { ...britLine, coat: BRIT_BUFF, facing: BRIT_RED, lace: BRIT_RED, turnbacks: BRIT_RED, pack: null },
    marine: britMarine,
    marineOfficer: { ...britMarine, lace: GOLD, headgear: 'bicorne', shoulders: { kind: 'epaulette', color: GOLD }, straps: undefined },
    marineBearer: { ...britBearer, facing: britMarine.facing, trousers: britMarine.trousers, headgear: 'roundhat' },
    // The Rocket Troop belonged to the Royal Horse Artillery: laced blue jackets and crested helmets.
    rocketeer: {
      coat: BRIT_NAVY, facing: BRIT_RED, lapels: null, lace: GOLD, turnbacks: BRIT_RED,
      trousers: BRIT_GREY, belts: WHITE, plume: WHITE, headgear: 'tarleton', pack: null,
      shoulders: { kind: 'strap', color: BRIT_NAVY }, straps: BRIT_RED, gaiters: 'short',
    },
  },
  french: {
    line: frLine,
    bearer: frBearer,
    grenadier: frGrenadier,
    grenadierOfficer: { ...frGrenadier, cords: GOLD, pack: null, shoulders: { kind: 'epaulette', color: GOLD }, chevrons: undefined },
    grenadierBearer: { ...frBearer, collar: FR_BLUE, headgear: 'bearskin', plume: '#c0272d', cuffFlap: WHITE, turnbacks: FR_RED },
    // Voltigeurs: blue coats with chamois collars and yellow-green plumes.
    light: frVoltigeurs,
    lightOfficer: { ...frVoltigeurs, headgear: 'bicorne', shoulders: { kind: 'epaulette', color: GOLD } },
    // Artillerie à pied: all blue with red cuffs and epaulettes.
    gunner: {
      coat: FR_BLUE, facing: FR_RED, lapels: FR_BLUE, lace: null, turnbacks: FR_RED,
      trousers: FR_BLUE, belts: WHITE, plume: FR_RED, headgear: 'french', pack: null,
      shoulders: { kind: 'epaulette', color: FR_RED }, gaiters: 'long',
    },
    officer: { ...frLine, headgear: 'bicorne', pack: null, shoulders: { kind: 'epaulette', color: GOLD } },
    // 1812 Imperial livery: green coats with yellow lace.
    drummer: { ...frLine, coat: FR_GREEN, facing: FR_RED, lapels: FR_GREEN, lace: GOLD, pack: null },
    youngGuard: frYoungGuard,
  },
  prussian: {
    line: prLine,
    bearer: prBearer,
    grenadier: prGrenadier,
    grenadierOfficer: { ...prGrenadier, cords: SILVER, litzen: SILVER, pack: null, shoulders: { kind: 'epaulette', color: SILVER }, straps: undefined },
    grenadierBearer: { ...prBearer, plume: BLACK, tallPlume: true, cords: WHITE, litzen: WHITE, piping: undefined, trousers: WHITE, gaiters: 'long' },
    light: prJaeger,
    lightOfficer: { ...prJaeger, headgear: 'fieldcap', shoulders: { kind: 'epaulette', color: SILVER }, straps: undefined },
    // Artillery: blue with black collars and cuffs edged in red.
    gunner: { ...prLine, facing: BLACK, piping: PR_RED, belts: BLACK, straps: PR_RED, pack: null, greatcoat: undefined, cuffFlap: undefined },
    // Officers left their shakos behind for the peaked field cap.
    officer: { ...prLine, headgear: 'fieldcap', pack: null, greatcoat: undefined, shoulders: { kind: 'epaulette', color: SILVER }, straps: undefined },
    drummer: { ...prLine, pack: null, greatcoat: undefined, shoulders: { kind: 'nest', color: PR_RED }, straps: undefined },
    landwehr: prLandwehr,
    landwehrOfficer: { ...prLandwehr, greatcoat: undefined, shoulders: { kind: 'epaulette', color: SILVER }, straps: undefined },
    landwehrBearer: { ...prLandwehr, greatcoat: undefined, colourBelt: { cloth: SILESIAN, lace: SILVER } },
    volunteerJaeger: prVolunteer,
  },
  russian: {
    line: ruLine,
    bearer: ruBearer,
    grenadier: ruGrenadier,
    grenadierOfficer: { ...ruGrenadier, pack: null, shoulders: { kind: 'epaulette', color: GOLD }, straps: undefined },
    grenadierBearer: { ...ruBearer, headgear: 'mitre', plume: WHITE, litzen: GOLD, piping: undefined },
    light: ruJaeger,
    lightOfficer: { ...ruJaeger, cords: SILVER, shoulders: { kind: 'epaulette', color: GOLD }, straps: undefined },
    // Artillery: black collars and cuffs edged in red, red cords on the kiwer.
    gunner: { ...ruLine, facing: BLACK, piping: RU_RED, trousers: '#2f4a37', plume: RU_RED, cords: RU_RED, tallPlume: false, pack: null, gaiters: 'short' },
    officer: { ...ruLine, cords: SILVER, pack: null, shoulders: { kind: 'epaulette', color: GOLD }, straps: undefined },
    // Drummers were laced in white from collar to cuff.
    drummer: { ...ruLine, lace: WHITE, plume: RU_RED, pack: null, shoulders: { kind: 'nest', color: RU_RED }, straps: undefined },
  },
};

/** What a man of this kind wears; an army without such a regiment dresses him as its line. */
export const footUniform = (n: Nation, kind: FootKind): FootUniform => FOOT_UNIFORMS[n][kind] ?? FOOT_UNIFORMS[n].line;

/** What else sets an army's foot apart: how its kit is made rather than how it is coloured. */
export interface FootKitStyle {
  /** Knapsacks of hide or of painted canvas, and the colour of their straps. */
  pack: { surf: 'fur' | 'leather'; strap: string };
  /** Whether light infantry carry short rifles (with a powder horn) rather than muskets. */
  rifles: boolean;
  /** Musket furniture, and broad barrel bands or slim ramrod pipes. */
  fittings: 'brass' | 'steel';
  bands: boolean;
  /** The officers' waist sash and its stripes; the French wear a gorget and sword belt instead. */
  sash: { color: string; stripe: string | null } | null;
  drum: { surf: 'paint' | 'brass'; color: string };
  /** The staff of the regiment's colour, and what stands at its head. */
  pole: { color: string; finial: 'spear' | 'eagle' | 'blade' };
}

export const FOOT_KIT: Record<Nation, FootKitStyle> = {
  british: {
    pack: { surf: 'leather', strap: '#d8d3c6' }, rifles: true, fittings: 'brass', bands: false,
    sash: { color: '#a51d30', stripe: null }, drum: { surf: 'paint', color: '#e6dfcc' }, pole: { color: '#7a4a24', finial: 'spear' },
  },
  french: {
    pack: { surf: 'fur', strap: WHITE }, rifles: false, fittings: 'steel', bands: true,
    sash: null, drum: { surf: 'brass', color: '#c9983a' }, pole: { color: '#2c477f', finial: 'eagle' },
  },
  prussian: {
    pack: { surf: 'fur', strap: WHITE }, rifles: true, fittings: 'brass', bands: true,
    sash: { color: SILVER, stripe: BLACK }, drum: { surf: 'brass', color: '#c9983a' }, pole: { color: '#ded8c6', finial: 'blade' },
  },
  russian: {
    pack: { surf: 'leather', strap: WHITE }, rifles: false, fittings: 'brass', bands: true,
    sash: { color: SILVER, stripe: '#c27a2c' }, drum: { surf: 'brass', color: '#c9983a' }, pole: { color: '#2e2a26', finial: 'blade' },
  },
};

type CoreRiderBody = 'hussar' | 'chasseur';
/** Horse only one army has. */
type NationalRiderBody = 'lancer' | 'cossack';
export type RiderBody = CoreRiderBody | NationalRiderBody;

export interface RiderUniform {
  coat: string;
  facing: string;
  /** Hussar braiding across the dolman, or null. */
  braid: string | null;
  /** Fur-trimmed pelisse slung over the left shoulder, or null. */
  pelisse: { cloth: string; fur: string } | null;
  breeches: string;
  sash: string;
  headgear: 'busby' | 'colpack' | 'shako' | 'skull' | 'oilskin' | 'kiwer' | 'papakha' | 'czapka';
  /** Busby / colpack bag colour. */
  bag: string;
  plume: string;
  cloth: string;
  clothTrim: string;
  sheepskin: string | null;
  /** A closed coat in place of lapels: two rows of buttons in this colour, or null for hidden hooks. */
  buttons?: string | null;
  /** The coloured front of a lancer's jacket, edged with white. */
  plastron?: string;
  /** Overalls worn over the boots, with this stripe. */
  overalls?: string;
  /** Belts, gloves and scabbard, where they are not white, white and steel. */
  belts?: string;
  gloves?: string | null;
  scabbard?: string;
  shoulders?: FootUniform['shoulders'];
  straps?: string;
  piping?: string;
}

const RIDER_UNIFORMS: Record<Nation, Record<CoreRiderBody, RiderUniform> & Partial<Record<NationalRiderBody, RiderUniform>>> = {
  british: {
    // British hussars: blue dolman and pelisse, white fur, white breeches.
    hussar: {
      coat: BRIT_NAVY, facing: WHITE, braid: GOLD, pelisse: { cloth: BRIT_NAVY, fur: WHITE },
      breeches: '#e4dfd2', sash: '#b02a20', headgear: 'busby', bag: BRIT_RED, plume: WHITE,
      cloth: BRIT_NAVY, clothTrim: GOLD, sheepskin: WHITE,
    },
    // Light dragoons (1812 pattern): blue jackets with buff facings, grey overalls.
    chasseur: {
      coat: BRIT_NAVY, facing: BRIT_BUFF, braid: null, pelisse: null,
      breeches: BRIT_GREY, sash: GOLD, headgear: 'shako', bag: BRIT_BUFF, plume: WHITE,
      cloth: BRIT_NAVY, clothTrim: BRIT_BUFF, sheepskin: null,
    },
  },
  french: {
    // French hussars: green dolman, scarlet pelisse and breeches, yellow braid.
    hussar: {
      coat: FR_GREEN, facing: FR_RED, braid: GOLD, pelisse: { cloth: FR_RED, fur: BLACK },
      breeches: FR_RED, sash: GOLD, headgear: 'busby', bag: FR_RED, plume: BLACK,
      cloth: FR_GREEN, clothTrim: GOLD, sheepskin: BLACK,
    },
    // Chasseurs à cheval: dark green with scarlet facings, fur colpack.
    chasseur: {
      coat: FR_GREEN, facing: FR_RED, braid: null, pelisse: null,
      breeches: FR_GREEN, sash: FR_RED, headgear: 'colpack', bag: FR_RED, plume: '#2f7a46',
      cloth: FR_GREEN, clothTrim: WHITE, sheepskin: null,
    },
    // Polish Lancers of the Guard: dark blue kurtkas with crimson fronts, and square-topped czapkas.
    lancer: {
      coat: '#24315f', facing: PL_CRIMSON, braid: null, pelisse: null, plastron: PL_CRIMSON,
      breeches: '#24315f', sash: WHITE, headgear: 'czapka', bag: PL_CRIMSON, plume: WHITE,
      cloth: '#24315f', clothTrim: PL_CRIMSON, sheepskin: WHITE, overalls: PL_CRIMSON,
      shoulders: { kind: 'epaulette', color: WHITE },
    },
  },
  prussian: {
    // The Death's Head Hussars: black with white braid, a silver skull on the shako.
    hussar: {
      coat: '#2c2c31', facing: PR_RED, braid: WHITE, pelisse: { cloth: '#2c2c31', fur: WHITE },
      breeches: PR_GREY, sash: PR_RED, headgear: 'skull', bag: BLACK, plume: WHITE,
      cloth: '#2c2c31', clothTrim: PR_RED, sheepskin: BLACK, overalls: PR_RED,
    },
    // Lithuanian Dragoons: cornflower blue with red collars, and carbines.
    chasseur: {
      coat: '#5c7ca4', facing: PR_RED, braid: null, pelisse: null,
      breeches: PR_GREY, sash: WHITE, headgear: 'oilskin', bag: BLACK, plume: WHITE,
      cloth: '#5c7ca4', clothTrim: PR_RED, sheepskin: WHITE,
      buttons: '#d2a947', shoulders: { kind: 'strap', color: '#5c7ca4' }, straps: PR_RED,
    },
  },
  russian: {
    // The Akhtyrka Hussars: brown dolman and pelisse, yellow braid, blue breeches.
    hussar: {
      coat: '#70482c', facing: RU_YELLOW, braid: RU_YELLOW, pelisse: { cloth: '#70482c', fur: BLACK },
      breeches: '#33508f', sash: '#33508f', headgear: 'kiwer', bag: BLACK, plume: WHITE,
      cloth: '#33508f', clothTrim: RU_YELLOW, sheepskin: BLACK,
    },
    // The Nezhin Mounted Yegers: green from collar to overalls, piped in turquoise, with carbines.
    chasseur: {
      coat: RU_GREEN, facing: RU_GREEN, braid: null, pelisse: null,
      breeches: '#2f4a37', sash: WHITE, headgear: 'kiwer', bag: BLACK, plume: '#4f8a57',
      cloth: RU_GREEN, clothTrim: RU_TURQUOISE, sheepskin: BLACK,
      buttons: SILVER, overalls: RU_TURQUOISE,
      shoulders: { kind: 'strap', color: RU_GREEN }, straps: RU_TURQUOISE, piping: RU_TURQUOISE,
    },
    // Don Cossacks: long blue coats, fur caps with a red bag, and the lance.
    cossack: {
      coat: '#2d3d66', facing: '#2d3d66', braid: null, pelisse: null,
      breeches: '#2d3d66', sash: RU_RED, headgear: 'papakha', bag: RU_RED, plume: WHITE,
      cloth: '#2d3d66', clothTrim: RU_RED, sheepskin: null,
      buttons: null, overalls: RU_RED, belts: BLACK, gloves: null, scabbard: '#33291f',
      shoulders: { kind: 'strap', color: '#2d3d66' }, piping: RU_RED,
    },
  },
};

export const riderUniform = (n: Nation, body: RiderBody): RiderUniform => RIDER_UNIFORMS[n][body] ?? RIDER_UNIFORMS[n].chasseur;

/** Main coat colour per army, used for camp tents and the HQ marquee. */
export const ARMY_COAT: Record<Nation, string> = { british: BRIT_RED, french: FR_BLUE, prussian: PR_BLUE, russian: RU_GREEN };

/** Gun carriages: British blue-grey, French Gribeauval olive, Prussian light blue, Russian apple green. */
export const CARRIAGE: Record<Nation, string> = { british: '#5b6b79', french: '#5d6b3a', prussian: '#4d6f8e', russian: '#4a7040' };
