import { Random } from './rng';
import { Regiment, UnitType, Tile, Facing } from './types';

const MAP_SIZE = 20;

const getOrdinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

const generateRegimentName = (type: UnitType, owner: number, index: number): string => {
  const names = {
    line_infantry: owner === 1 ? ["Line Infantry", "Grenadiers", "Foot Guards"] : ["Garde Nationale", "Line Infantry", "Chasseurs à Pied"],
    light_infantry: owner === 1 ? ["Light Infantry", "Rifles"] : ["Voltigeurs", "Legion"],
    cannon: owner === 1 ? ["Royal Artillery", "Horse Artillery"] : ["Artillerie à Pied", "Artillerie de Marine"],
    hussars: owner === 1 ? ["Royal Hussars", "Light Dragoons"] : ["Hussards", "Chasseurs"],
    chasseurs: owner === 1 ? ["Chasseurs", "Mounted Rifles"] : ["Chasseurs à Cheval", "Dragons"]
  };

  const typeNames = names[type];
  const name = typeNames[index % typeNames.length];
  return `${getOrdinal(index + 1)} ${name}`;
};

const generateStandardColor = (random: Random) => {
  const colors = ["#b22222", "#4682b4", "#556b2f", "#daa520", "#4b0082", "#2f4f4f", "#8b4513", "#2e8b57"];
  return colors[Math.floor(random() * colors.length)];
};

export const UNIT_COSTS: { [key in UnitType]: number } = {
  line_infantry: 100,
  light_infantry: 120,
  cannon: 200,
  hussars: 150,
  chasseurs: 180,
};

/** Moving first is worth a lot when the ground is the same for both sides, so the other side starts with more. */
export const STARTING_SUPPLY = { movesFirst: 100, movesSecond: 150 };
export const SUPPLY_PER_TURN = 50;
export const SUPPLY_NODE_BONUS = 25;

export const createInitialRegiment = (
  id: string,
  type: UnitType,
  owner: number,
  x: number,
  y: number,
  index: number,
  random: Random,
  facing: Facing = owner === 1 ? 'north' : 'south'
): Regiment => {
  const stats = {
    line_infantry: { maxMen: 1000, attack: 0.18, defense: 0.12, maxMp: 3, range: 2 },
    light_infantry: { maxMen: 600, attack: 0.14, defense: 0.06, maxMp: 4, range: 3 },
    cannon: { maxMen: 150, attack: 0.35, defense: 0.02, maxMp: 2, range: 8 },
    hussars: { maxMen: 400, attack: 0.35, defense: 0.05, maxMp: 6, range: 1 },
    chasseurs: { maxMen: 400, attack: 0.12, defense: 0.05, maxMp: 6, range: 3 },
  }[type];

  return {
    id,
    name: generateRegimentName(type, owner, index),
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

export const ENTRENCH_DEFENSE = 0.45;
export const PALISADE_DEFENSE = 0.7;
/** A box faces every way at once, so only part of its men can fire at one target. */
export const BOX_FIREPOWER = 0.5;
/** What is left of a hussar charge that meets a wall of bayonets. */
export const CHARGE_AGAINST_BOX = 0.25;

export const getTerrainMpCost = (terrain: Tile['terrain']): number => {
  switch (terrain) {
    case 'mountain': return 2;
    case 'river': return 3;
    case 'road': return 0.5;
    default: return 1;
  }
};

export const calculateDamage = (attacker: Regiment, defender: Regiment, defenderTerrain: Tile['terrain'], random: Random): number => {
  const terrainBonus = getTerrainDefenseFor(defender.type, defenderTerrain);
  const baseDefense = defender.defense;
  const entrenchBonus = defender.isEntrenched ? ENTRENCH_DEFENSE : 0;
  const palisadeBonus = defender.isPalisaded ? PALISADE_DEFENSE : 0;
  
  // Flanking damage
  let flankingBonus = 1.0;
  if (!defender.isBoxFormation) {
    const dx = attacker.x - defender.x;
    const dy = attacker.y - defender.y;
    let isBehind = false;
    switch (defender.facing) {
      case 'north': isBehind = dy > 0; break;
      case 'south': isBehind = dy < 0; break;
      case 'east': isBehind = dx < 0; break;
      case 'west': isBehind = dx > 0; break;
    }
    if (isBehind) {
      if (attacker.type === 'hussars' && defender.type === 'line_infantry') {
        flankingBonus = 2.0; // Hussars double damage vs Line Infantry flanks
      } else {
        flankingBonus = 1.5;
      }
    }
  }

  // Cavalry vs Light Infantry bonus
  let bonus = 1.0 * flankingBonus;
  if (attacker.type === 'hussars' && defender.type === 'light_infantry') {
    bonus = 2.5 * flankingBonus; // Hussars are devastating against skirmishers in the open
  } else if (attacker.type === 'chasseurs' && defender.type === 'light_infantry') {
    bonus = 1.5 * flankingBonus;
  }
  if (attacker.isBoxFormation) bonus *= BOX_FIREPOWER;
  if (attacker.type === 'hussars' && defender.isBoxFormation) bonus *= CHARGE_AGAINST_BOX;

  // Cannon vs close range penalty
  if (attacker.type === 'cannon') {
    const dist = Math.max(Math.abs(attacker.x - defender.x), Math.abs(attacker.y - defender.y));
    if (dist <= 1) bonus = 0.3;
    
    if (defender.isEntrenched) {
      bonus *= 0.5; // Cannons less effective vs entrenched
    }
  }

  const effectiveDefense = Math.min(baseDefense + terrainBonus + entrenchBonus + palisadeBonus, 0.95);
  const rawDamage = (attacker.men * attacker.attack * bonus) * (1 - effectiveDefense);
  const variance = 0.9 + random() * 0.2;
  return Math.floor(rawDamage * variance);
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

/** What the target of an attack does to the attacker at the same moment, before anyone falls. */
export const calculateReturnFire = (attacker: Regiment, target: Regiment, attackerTerrain: Tile['terrain'], random: Random): number => {
  const dist = Math.max(Math.abs(attacker.x - target.x), Math.abs(attacker.y - target.y));
  if (target.range < dist || !isTargetInFiringLine(target, attacker.x, attacker.y)) return 0;
  const damage = calculateDamage(target, attacker, attackerTerrain, random);
  // Skirmishers (Light Infantry/Chasseurs) harass Line Infantry without taking return fire
  if ((attacker.type === 'light_infantry' || attacker.type === 'chasseurs') && target.type === 'line_infantry') return 0;
  // Hussars are fast and hard to hit during a charge, unless the infantry is waiting in a box
  return attacker.type === 'hussars' && !target.isBoxFormation ? Math.floor(damage * 0.4) : damage;
};

export const getZoCStatus = (x: number, y: number, movingUnit: Regiment, regiments: Regiment[]) => {
  const enemyRegiments = regiments.filter(r => r.owner !== movingUnit.owner && r.type === 'line_infantry');
  
  // Check horizontal gap
  const left = enemyRegiments.find(r => r.x === x - 1 && r.y === y);
  const right = enemyRegiments.find(r => r.x === x + 1 && r.y === y);
  
  // Check vertical gap
  const top = enemyRegiments.find(r => r.x === x && r.y === y - 1);
  const bottom = enemyRegiments.find(r => r.x === x && r.y === y + 1);

  const isGap = (left && right) || (top && bottom);

  if (!isGap) return { canPass: true, takesDamage: false };

  const isCavalry = movingUnit.type === 'hussars' || movingUnit.type === 'chasseurs';
  
  if (isCavalry) {
    return { canPass: true, takesDamage: true };
  } else {
    return { canPass: false, takesDamage: false };
  }
};
