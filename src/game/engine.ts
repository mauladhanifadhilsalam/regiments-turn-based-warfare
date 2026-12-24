import { Random, randomStream } from './rng';
import { Regiment, UnitType, Tile, GameState, Facing, Nation, ArmyDoctrine } from './types';

const MAP_SIZE = 20;

/**
 * Bump whenever combat, economy or AI rules change, so the leaderboard only compares
 * battles fought under the same rules. 1: reinforcement prices ×3, bayonet charges,
 * flank cones, and the Human vs AI roll call. 2: mirrored maps, more supply for whoever
 * moves second, 1 MP for every attack, and battles that can end on time or in a draw.
 */
export const RULES_VERSION = 2;

// -- Map codes -----------------------------------------------------------------

/** Letters and digits that cannot be misread for one another (no 0/O, 1/I/L). */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** A six-character map code, such as "K7QM2X". */
export const randomMapCode = (random: Random) =>
  Array.from({ length: 6 }, () => CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length)]).join('');

/** A map code as typed: upper case, letters and digits only, at most 12 characters. Empty means none. */
export const normalizeMapCode = (input: string) => input.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);

/** The random numbers a map code stands for: always the same ones for the same code. */
export const streamOfMapCode = (code: string) => {
  let h = 1779033703 ^ code.length;
  for (let i = 0; i < code.length; i++) {
    h = Math.imul(h ^ code.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return randomStream(h);
};

const getOrdinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

/** Id prefixes per unit type, as in the starting regiments (p1-l1, p2-li2, p1-c1, p2-h1, p1-ch1). */
export const ID_PREFIX: Record<UnitType, string> = { line_infantry: 'l', light_infantry: 'li', cannon: 'c', hussars: 'h', chasseurs: 'ch' };

/**
 * A short id for a new regiment in the same style as the starting ones (p1-l7),
 * never reusing one a destroyed regiment had.
 */
export const nextRegimentId = (state: Pick<GameState, 'regiments' | 'idCounters'>, owner: number, type: UnitType) => {
  const prefix = `p${owner}-${ID_PREFIX[type]}`;
  const used = Math.max(
    state.idCounters[prefix] ?? 0,
    ...state.regiments.map(r => (r.id.startsWith(prefix) ? Number(r.id.slice(prefix.length)) || 0 : 0)),
  );
  return { id: `${prefix}${used + 1}`, idCounters: { ...state.idCounters, [prefix]: used + 1 } };
};

/** Spawn names the CLI accepts, mapped to unit types. */
export const parseUnitType = (input: string): UnitType | null => {
  const t = input.trim().toLowerCase().replace(/[\s-]+/g, '_');
  const aliases: Record<string, UnitType> = {
    line: 'line_infantry', line_infantry: 'line_infantry',
    light: 'light_infantry', light_infantry: 'light_infantry',
    cannon: 'cannon', cannons: 'cannon', artillery: 'cannon',
    hussar: 'hussars', hussars: 'hussars',
    chasseur: 'chasseurs', chasseurs: 'chasseurs',
  };
  return aliases[t] ?? null;
};

export const NATIONS: Record<Nation, { name: string; adjective: string }> = {
  british: { name: 'Britain', adjective: 'British' },
  french: { name: 'France', adjective: 'French' },
};

/** Player 1 commands the British unless they chose France on the start screen. */
export const DEFAULT_NATIONS: { [player: number]: Nation } = { 1: 'british', 2: 'french' };

export const nationsFor = (player1: Nation): { [player: number]: Nation } =>
  ({ 1: player1, 2: player1 === 'british' ? 'french' : 'british' });

export const nationOf = (state: Pick<GameState, 'nations'>, player: number): Nation =>
  state.nations?.[player] ?? DEFAULT_NATIONS[player] ?? 'british';

/** Famous commanders of each army of the period, offered as names for the generals. */
export const COMMANDERS: Record<Nation, string[]> = {
  british: [
    'General Wellington', 'General Picton', 'General Hill', 'General Uxbridge',
    'General Moore', 'General Graham', 'General Beresford', 'General Craufurd',
  ],
  french: [
    'Emperor Napoléon', 'Marshal Ney', 'Marshal Davout', 'Marshal Soult',
    'Marshal Murat', 'Marshal Lannes', 'Marshal Masséna', 'Marshal Grouchy',
  ],
};

/**
 * The starting armies. Each costs about the same at reinforcement prices (5,040 to 5,160
 * supply), so none is simply stronger. Deployments are Player 1's (the south); Player 2's
 * mirror them around the middle row. Combined arms is the original army.
 */
export const DOCTRINES: Record<ArmyDoctrine, { name: string; blurb: string; deploy: [UnitType, number, number][] }> = {
  balanced: {
    name: 'Combined arms',
    blurb: 'A solid line with skirmishers, guns and horse in support',
    deploy: [
      ['line_infantry', 5, 17], ['line_infantry', 7, 17], ['line_infantry', 9, 17], ['line_infantry', 11, 17], ['line_infantry', 13, 17], ['line_infantry', 15, 17],
      ['light_infantry', 4, 16], ['light_infantry', 16, 16],
      ['cannon', 8, 18], ['cannon', 12, 18],
      ['hussars', 2, 17], ['hussars', 18, 17],
      ['chasseurs', 10, 18],
    ],
  },
  cavalry: {
    name: 'Cavalry corps',
    blurb: 'Six regiments of horse for swift flanking; a thin line and one gun',
    deploy: [
      ['line_infantry', 7, 17], ['line_infantry', 9, 17], ['line_infantry', 11, 17], ['line_infantry', 13, 17],
      ['light_infantry', 10, 16],
      ['cannon', 10, 18],
      ['hussars', 2, 17], ['hussars', 4, 17], ['hussars', 16, 17], ['hussars', 18, 17],
      ['chasseurs', 3, 18], ['chasseurs', 17, 18],
    ],
  },
  light: {
    name: 'Light division',
    blurb: 'A screen of five skirmisher battalions and mounted rifles ahead of the line',
    deploy: [
      ['line_infantry', 7, 17], ['line_infantry', 9, 17], ['line_infantry', 11, 17], ['line_infantry', 13, 17],
      ['light_infantry', 2, 16], ['light_infantry', 6, 16], ['light_infantry', 10, 16], ['light_infantry', 14, 16], ['light_infantry', 18, 16],
      ['cannon', 8, 18],
      ['hussars', 12, 18],
      ['chasseurs', 3, 17], ['chasseurs', 17, 17],
    ],
  },
  artillery: {
    name: 'Grand battery',
    blurb: 'Four guns behind a strong line, for a battle of attrition',
    deploy: [
      ['line_infantry', 6, 17], ['line_infantry', 8, 17], ['line_infantry', 10, 17], ['line_infantry', 12, 17], ['line_infantry', 14, 17],
      ['light_infantry', 3, 16], ['light_infantry', 17, 16],
      ['cannon', 6, 18], ['cannon', 8, 18], ['cannon', 12, 18], ['cannon', 14, 18],
      ['hussars', 2, 17],
    ],
  },
};

export const isDoctrine = (v: unknown): v is ArmyDoctrine => typeof v === 'string' && Object.prototype.hasOwnProperty.call(DOCTRINES, v);

export const doctrineOf = (state: Pick<GameState, 'doctrines'>, player: number): ArmyDoctrine => state.doctrines?.[player] ?? 'balanced';

/** "6 line · 2 light · 2 guns · 2 hussars · 1 chasseurs" for a doctrine's starting army. */
export const doctrineSummary = (doctrine: ArmyDoctrine) => {
  const count = (t: UnitType) => DOCTRINES[doctrine].deploy.filter(([u]) => u === t).length;
  const parts: [UnitType, string, string][] = [
    ['line_infantry', 'line', 'line'], ['light_infantry', 'light', 'light'], ['cannon', 'gun', 'guns'],
    ['hussars', 'hussar', 'hussars'], ['chasseurs', 'chasseur', 'chasseurs'],
  ];
  return parts.filter(([t]) => count(t)).map(([t, one, many]) => `${count(t)} ${count(t) === 1 ? one : many}`).join(' · ');
};

/** The men a doctrine's army starts with. */
export const doctrineMen = (doctrine: ArmyDoctrine) =>
  DOCTRINES[doctrine].deploy.reduce((sum, [type]) => sum + STATS[type].maxMen, 0);

/** Waterloo's two commanders, until a player chooses others. */
export const DEFAULT_COMMANDERS: Record<Nation, string> = { british: 'General Wellington', french: 'Emperor Napoléon' };

/** A commander's name as typed: single spaces, at most 40 characters. */
export const normalizeCommander = (name: string) => name.replace(/\s+/g, ' ').trim().slice(0, 40);

/** Who commands a player's army in this battle: the chosen name, or the army's default. */
export const commanderOf = (state: Pick<GameState, 'nations' | 'commanders'>, player: number) =>
  normalizeCommander(state.commanders?.[player] ?? '') || DEFAULT_COMMANDERS[nationOf(state, player)];

const generateRegimentName = (type: UnitType, nation: Nation, index: number): string => {
  const british = nation === 'british';
  const names = {
    line_infantry: british ? ["Line Infantry", "Grenadiers", "Foot Guards"] : ["Garde Nationale", "Line Infantry", "Chasseurs à Pied"],
    light_infantry: british ? ["Light Infantry", "Rifles"] : ["Voltigeurs", "Legion"],
    cannon: british ? ["Royal Artillery", "Horse Artillery"] : ["Artillerie à Pied", "Artillerie de Marine"],
    hussars: british ? ["Royal Hussars", "Light Dragoons"] : ["Hussards", "Chasseurs"],
    chasseurs: british ? ["Chasseurs", "Mounted Rifles"] : ["Chasseurs à Cheval", "Dragons"]
  };

  const typeNames = names[type];
  const name = typeNames[index % typeNames.length];
  return `${getOrdinal(index + 1)} ${name}`;
};

const generateStandardColor = (random: Random) => {
  const colors = ["#b22222", "#4682b4", "#556b2f", "#daa520", "#4b0082", "#2f4f4f", "#8b4513", "#2e8b57"];
  return colors[Math.floor(random() * colors.length)];
};

/**
 * Supply cost of a reinforcement: deliberately steep, so generals fight with the army they
 * have. On +50 base income a side can afford a new line regiment about every six turns.
 */
export const UNIT_COSTS: { [key in UnitType]: number } = {
  line_infantry: 300,
  light_infantry: 360,
  cannon: 600,
  hussars: 450,
  chasseurs: 540,
};

/** Moving first is worth a lot when the ground is the same for both sides, so the other side starts with more. */
export const STARTING_SUPPLY = { movesFirst: 100, movesSecond: 200 };
export const SUPPLY_PER_TURN = 50;
export const SUPPLY_NODE_BONUS = 25;

const STATS: Record<UnitType, Pick<Regiment, 'maxMen' | 'attack' | 'defense' | 'maxMp' | 'range'>> = {
  line_infantry: { maxMen: 1000, attack: 0.18, defense: 0.12, maxMp: 3, range: 2 },
  light_infantry: { maxMen: 600, attack: 0.14, defense: 0.06, maxMp: 4, range: 3 },
  cannon: { maxMen: 150, attack: 0.35, defense: 0.02, maxMp: 2, range: 8 },
  hussars: { maxMen: 400, attack: 0.35, defense: 0.05, maxMp: 6, range: 1 },
  chasseurs: { maxMen: 400, attack: 0.12, defense: 0.05, maxMp: 6, range: 3 },
};

export const createInitialRegiment = (
  id: string,
  type: UnitType,
  owner: number,
  x: number,
  y: number,
  index: number,
  random: Random,
  facing: Facing = owner === 1 ? 'north' : 'south',
  nation: Nation = DEFAULT_NATIONS[owner] ?? 'british'
): Regiment => {
  const stats = STATS[type];

  return {
    id,
    name: generateRegimentName(type, nation, index),
    type,
    owner,
    standardColor: generateStandardColor(random),
    x,
    y,
    facing,
    men: stats.maxMen,
    maxMen: stats.maxMen,
    attack: stats.attack,
    defense: stats.defense,
    mp: stats.maxMp,
    maxMp: stats.maxMp,
    range: stats.range,
    isEntrenched: false,
    isBoxFormation: false,
    isPalisaded: false,
    hasAttacked: false,
  };
};

/** The row in the middle of a random map. The ground south of it mirrors the ground north of it. */
export const MIDDLE_ROW = 10;

/**
 * A random map with the same ground for both sides. Everything that can only be
 * there once is on the middle row: the road, the capture point and one of the
 * three supply nodes. Row 0 has no partner in the south, so it is only hills,
 * where nobody has any business.
 *
 * Do not add anything to one half alone. Even a single forest beside the capture
 * point can decide a battle before the first move.
 */
export const generateMap = (random: Random): Tile[][] => {
  const below = (n: number) => Math.floor(random() * n);
  const north: Tile['terrain'][][] = [];
  for (let y = 0; y <= MIDDLE_ROW; y++) {
    north.push(Array.from({ length: MAP_SIZE }, () => {
      const rand = random();
      return y === 0 ? 'mountain' : rand < 0.1 ? 'forest' : rand < 0.18 ? 'mountain' : 'grass';
    }));
  }

  // Generate continuous river
  let riverX = below(MAP_SIZE - 4) + 2;
  for (const row of north) {
    row[riverX] = 'river';
    const move = random();
    if (move < 0.2 && riverX > 1) riverX--;
    else if (move > 0.8 && riverX < MAP_SIZE - 2) riverX++;
    if (random() > 0.5 && riverX < MAP_SIZE - 1) row[riverX + 1] = 'river';
  }

  // Generate building clusters (villages), two in each half
  for (let i = 0; i < 2; i++) {
    const startX = below(MAP_SIZE - 4) + 2;
    const startY = below(MIDDLE_ROW - 3) + 2;
    for (const y of [startY, startY + 1]) {
      for (const x of [startX, startX + 1]) if (north[y][x] !== 'river') north[y][x] = 'buildings';
    }
  }

  const isBridge = north[MIDDLE_ROW].map(terrain => terrain === 'river');
  north[MIDDLE_ROW] = north[MIDDLE_ROW].map((_, x) => (x === MAP_SIZE / 2 ? 'capture_point' : 'road'));

  // One supply node on the road, but not on a bridge, and one in each half, all within 4 tiles of the center
  for (const rows of [[MIDDLE_ROW], [6, 7, 8, 9]]) {
    const free = rows.flatMap(y => [6, 7, 8, 9, 10, 11, 12, 13, 14].map(x => ({ x, y })))
      .filter(({ x, y }) => (y === MIDDLE_ROW ? north[y][x] === 'road' && !isBridge[x] : north[y][x] === 'grass' || north[y][x] === 'forest'));
    const { x, y } = free[below(free.length)];
    north[y][x] = 'supply_node';
  }

  const south = north.slice(1, MIDDLE_ROW).reverse();
  return [...north, ...south].map((row, y) => row.map((terrain, x) =>
    (terrain === 'supply_node' || terrain === 'capture_point' ? { x, y, terrain, owner: 0 } : { x, y, terrain })));
};

export const findPath = (
  start: { x: number, y: number },
  end: { x: number, y: number },
  movingUnit: Regiment,
  regiments: Regiment[],
  map: Tile[][]
): { path: { x: number, y: number }[], cost: number } | null => {
  // Simple Dijkstra for shortest path with terrain costs
  const queue: { x: number, y: number, path: { x: number, y: number }[], cost: number }[] = [
    { ...start, path: [], cost: 0 }
  ];
  const visited = new Map<string, number>();
  visited.set(`${start.x},${start.y}`, 0);

  let bestPath: { path: { x: number, y: number }[], cost: number } | null = null;

  while (queue.length > 0) {
    queue.sort((a, b) => a.cost - b.cost);
    const current = queue.shift()!;

    if (current.x === end.x && current.y === end.y) {
      if (!bestPath || current.cost < bestPath.cost) {
        bestPath = { path: current.path, cost: current.cost };
      }
      continue;
    }

    if (bestPath && current.cost >= bestPath.cost) continue;

    const neighbors = [
      { x: current.x + 1, y: current.y },
      { x: current.x - 1, y: current.y },
      { x: current.x, y: current.y + 1 },
      { x: current.x, y: current.y - 1 },
    ];

    for (const neighbor of neighbors) {
      if (neighbor.x < 0 || neighbor.x >= map[0].length || neighbor.y < 0 || neighbor.y >= map.length) continue;
      
      // Check if tile is occupied by another unit (except the moving unit itself at the start)
      if (regiments.some(r => r.x === neighbor.x && r.y === neighbor.y && r.id !== movingUnit.id)) continue;

      const tile = map[neighbor.y][neighbor.x];
      const terrainCost = getTerrainMpCost(tile.terrain);
      
      // ZoC check
      const zoc = getZoCStatus(neighbor.x, neighbor.y, movingUnit, regiments);
      if (!zoc.canPass) continue;

      const newCost = current.cost + terrainCost;
      const key = `${neighbor.x},${neighbor.y}`;
      
      if (!visited.has(key) || visited.get(key)! > newCost) {
        visited.set(key, newCost);
        queue.push({
          ...neighbor,
          path: [...current.path, neighbor],
          cost: newCost
        });
      }
    }
  }

  return bestPath;
};

export const getTerrainDefenseBonus = (terrain: Tile['terrain']): number => {
  switch (terrain) {
    case 'forest': return 0.5;
    case 'mountain': return 0.3;
    case 'buildings': return 0.4;
    case 'river': return -0.2;
    case 'command_center': return 0.6;
    case 'supply_node': return 0.3;
    case 'capture_point': return -0.3;
    default: return 0;
  }
};

/** Terrain defence as it applies to one kind of unit: only infantry can use buildings. */
export const getTerrainDefenseFor = (type: UnitType, terrain: Tile['terrain']): number =>
  terrain === 'buildings' && type !== 'line_infantry' && type !== 'light_infantry' ? 0 : getTerrainDefenseBonus(terrain);

export const getTerrainMpCost = (terrain: Tile['terrain']): number => {
  switch (terrain) {
    case 'mountain': return 2;
    case 'river': return 3;
    case 'road': return 0.5;
    default: return 1;
  }
};

// -- Idle regiments ------------------------------------------------------------------

/**
 * A player's regiments that have done nothing yet this turn: not moved, fought, turned,
 * dug in, formed square, raised palisades or been told to hold. Fresh reinforcements
 * (which cannot act yet) never count.
 */
export const idleRegiments = (state: Pick<GameState, 'regiments'>, player: number) =>
  state.regiments.filter(r =>
    r.owner === player && r.mp === r.maxMp && !r.hasAttacked &&
    !r.isEntrenched && !r.isPalisaded && !r.isBoxFormation && !r.holding);

/** One line for the roll call: where a regiment is, and what it could do right now. */
export const describeIdle = (state: Pick<GameState, 'regiments'>, r: Regiment) => {
  const dist = (e: Regiment) => Math.max(Math.abs(e.x - r.x), Math.abs(e.y - r.y));
  const enemies = state.regiments.filter(e => e.owner !== r.owner).sort((a, b) => dist(a) - dist(b));
  const targets = enemies.filter(e => dist(e) <= r.range && isTargetInFiringLine(r, e.x, e.y));
  const nearest = enemies[0];
  return `${r.id} (${r.type.replace('_', ' ')}) at ${r.x}:${r.y} facing ${r.facing}, ${r.men} men, ${r.mp} MP` +
    (targets.length ? ` · can engage now: ${targets.slice(0, 4).map(e => e.id).join(', ')}` : ' · no enemy in range and arc') +
    (nearest ? ` · nearest enemy ${nearest.id} at ${nearest.x}:${nearest.y} (${dist(nearest)} away)` : '');
};

// -- Combat --------------------------------------------------------------------

/**
 * Whether an attack from (x, y) hits a regiment in the flank. Its front is the 90° cone
 * ahead of its facing (facing north: a smaller y, and no more columns to the side than
 * rows ahead); an attack from anywhere else, the side or the rear, is a flank attack.
 */
export const isFlankAttack = (defender: Pick<Regiment, 'x' | 'y' | 'facing'>, x: number, y: number) => {
  const dx = x - defender.x, dy = y - defender.y;
  const [ahead, aside] =
    defender.facing === 'north' ? [-dy, dx] :
    defender.facing === 'south' ? [dy, dx] :
    defender.facing === 'east' ? [dx, dy] : [-dx, dy];
  return !(ahead > 0 && Math.abs(aside) <= ahead);
};

/**
 * Line infantry that attacks an adjacent enemy closes with the bayonet instead of
 * firing a volley. A square holds its ground and fires.
 */
export const isBayonetCharge = (attacker: Pick<Regiment, 'type' | 'isBoxFormation' | 'x' | 'y'>, defender: Pick<Regiment, 'x' | 'y'>) =>
  attacker.type === 'line_infantry' && !attacker.isBoxFormation && gap(attacker, defender) === 1;

export const ENTRENCH_DEFENSE = 0.6;
export const PALISADE_DEFENSE = 0.7;
/** Shock of a bayonet charge: the charging side hits harder and the side receiving it replies weaker. */
export const BAYONET_CHARGE_BONUS = 1.2;
export const BAYONET_REPLY_FACTOR = 0.9;
/** Only one face of a square can fire at anything that is not cavalry. */
export const SQUARE_FIREPOWER = 0.5;
/** What is left of a cavalry charge that meets a hedge of bayonets. */
export const CAVALRY_AGAINST_SQUARE = 0.25;
/** A packed square is a perfect artillery target. */
export const CANNON_AGAINST_SQUARE = 2;

const isCavalry = ({ type }: Pick<Regiment, 'type'>) => type === 'hussars' || type === 'chasseurs';
const gap = (a: Pick<Regiment, 'x' | 'y'>, b: Pick<Regiment, 'x' | 'y'>) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/**
 * `melee` marks the two halves of a bayonet charge: 'charge' for the charging
 * regiment's blow and 'reply' for the defender fighting back. In a melee neither
 * side is protected by earthworks or palisades.
 */
export const calculateDamage = (attacker: Regiment, defender: Regiment, defenderTerrain: Tile['terrain'], random: Random, melee?: 'charge' | 'reply'): number => {
  const terrainBonus = getTerrainDefenseFor(defender.type, defenderTerrain);
  const entrenchBonus = defender.isEntrenched && !melee ? ENTRENCH_DEFENSE : 0;
  const palisadeBonus = defender.isPalisaded && !melee ? PALISADE_DEFENSE : 0;
  
  // Flanking damage: an attack from the side or the rear. A square has no flank.
  let flankingBonus = 1.0;
  if (!defender.isBoxFormation && isFlankAttack(defender, attacker.x, attacker.y)) {
    if (attacker.type === 'hussars' && defender.type === 'line_infantry') {
      flankingBonus = 2.0; // Hussars double damage vs Line Infantry flanks
    } else {
      flankingBonus = 1.5;
    }
  }

  // Cavalry vs Light Infantry bonus
  let bonus = 1.0 * flankingBonus;
  if (attacker.type === 'hussars' && defender.type === 'light_infantry') {
    bonus = 2.5 * flankingBonus; // Hussars are devastating against skirmishers in the open
  } else if (attacker.type === 'chasseurs' && defender.type === 'light_infantry') {
    bonus = 1.5 * flankingBonus;
  }
  // Cannon vs close range penalty
  if (attacker.type === 'cannon') {
    if (gap(attacker, defender) <= 1) bonus = 0.3;
    
    if (defender.isEntrenched && !melee) {
      bonus *= 0.5; // Cannons less effective vs entrenched
    }
    if (defender.isBoxFormation) bonus *= CANNON_AGAINST_SQUARE;
  }

  if (defender.isBoxFormation && isCavalry(attacker)) bonus *= CAVALRY_AGAINST_SQUARE;
  if (attacker.isBoxFormation && !isCavalry(defender)) bonus *= SQUARE_FIREPOWER;

  if (melee === 'charge') bonus *= BAYONET_CHARGE_BONUS;
  if (melee === 'reply') bonus *= BAYONET_REPLY_FACTOR;

  const effectiveDefense = Math.min(defender.defense + terrainBonus + entrenchBonus + palisadeBonus, 0.95);
  const rawDamage = (attacker.men * attacker.attack * bonus) * (1 - effectiveDefense);
  const variance = 0.9 + random() * 0.2;
  return Math.floor(rawDamage * variance);
};

/**
 * Resolves one engagement: the attacker's damage and the defender's return
 * fire, after the special rules for bayonet charges, skirmishers, charging hussars
 * and squares. The `eg` command and the computer's estimates both use it, so they
 * can never disagree.
 */
export const resolveAttack = (attacker: Regiment, defender: Regiment, map: Tile[][], random: Random) => {
  const defenderTerrain = map[defender.y][defender.x].terrain, attackerTerrain = map[attacker.y][attacker.x].terrain;
  const atMost = (men: number, damage: number) => Math.floor(Math.min(men, damage));

  if (isBayonetCharge(attacker, defender)) {
    // Hand to hand: the defender always fights back, but a regiment caught in
    // the flank or rear (a square has none) fights back at half strength.
    const caughtInFlank = !defender.isBoxFormation && isFlankAttack(defender, attacker.x, attacker.y);
    const damage = calculateDamage(attacker, defender, defenderTerrain, random, 'charge');
    const reply = calculateDamage(defender, attacker, attackerTerrain, random, 'reply');
    return {
      damage: atMost(defender.men, damage),
      counterDamage: atMost(attacker.men, caughtInFlank ? reply * 0.5 : reply),
      bayonet: true,
    };
  }

  const damage = calculateDamage(attacker, defender, defenderTerrain, random);
  let counterDamage = (defender.range >= gap(attacker, defender) && isTargetInFiringLine(defender, attacker.x, attacker.y))
    ? calculateDamage(defender, attacker, attackerTerrain, random)
    : 0;

  // Skirmishers (Light Infantry/Chasseurs) harass Line Infantry without taking return
  // fire, except that a square always answers cavalry.
  const squareVsCavalry = defender.isBoxFormation && attacker.type === 'chasseurs';
  if ((attacker.type === 'light_infantry' || attacker.type === 'chasseurs') && defender.type === 'line_infantry' && !squareVsCavalry) {
    counterDamage = 0;
  }

  // Hussars are fast and hard to hit during a charge, but not when riding at a square.
  if (attacker.type === 'hussars' && !defender.isBoxFormation) {
    counterDamage = Math.floor(counterDamage * 0.4); // Take 60% less return fire when attacking
  }

  return {
    damage: atMost(defender.men, damage),
    counterDamage: atMost(attacker.men, counterDamage),
    bayonet: false,
  };
};

export const isTargetInFiringLine = (attacker: Regiment, targetX: number, targetY: number): boolean => {
  if (attacker.isPalisaded) {
    const dx = targetX - attacker.x;
    const dy = targetY - attacker.y;
    
    switch (attacker.facing) {
      case 'north': return dy < 0 && Math.abs(dx) <= Math.abs(dy);
      case 'south': return dy > 0 && Math.abs(dx) <= Math.abs(dy);
      case 'east': return dx > 0 && Math.abs(dy) <= Math.abs(dx);
      case 'west': return dx < 0 && Math.abs(dy) <= Math.abs(dx);
    }
  }

  if (attacker.type !== 'line_infantry' || attacker.isBoxFormation) return true; // Other units and Box have 360 firing

  const dx = targetX - attacker.x;
  const dy = targetY - attacker.y;

  switch (attacker.facing) {
    case 'north': return dy < 0 && Math.abs(dx) <= 1;
    case 'south': return dy > 0 && Math.abs(dx) <= 1;
    case 'east': return dx > 0 && Math.abs(dy) <= 1;
    case 'west': return dx < 0 && Math.abs(dy) <= 1;
    default: return false;
  }
};

export const getZoCStatus = (x: number, y: number, movingUnit: Regiment, regiments: Regiment[]) => {
  const enemyRegiments = regiments.filter(r => r.owner !== movingUnit.owner && r.type === 'line_infantry');
  
  // Check horizontal gap
  const left = enemyRegiments.find(r => r.x === x - 1 && r.y === y);
  const right = enemyRegiments.find(r => r.x === x + 1 && r.y === y);
  
  // Check vertical gap
  const top = enemyRegiments.find(r => r.x === x && r.y === y - 1);
  const bottom = enemyRegiments.find(r => r.x === x && r.y === y + 1);

  const pair = left && right ? [left, right] : top && bottom ? [top, bottom] : null;

  if (!pair) return { canPass: true, takesDamage: false };

  if (isCavalry(movingUnit)) {
    // The two regiments either side fire into the gap as the horsemen ride through.
    return { canPass: true, takesDamage: true, shooters: pair.map(r => ({ x: r.x, y: r.y })) };
  } else {
    return { canPass: false, takesDamage: false };
  }
};
