import {
  calculateDamage, createInitialRegiment, findPath, getTerrainMpCost, getZoCStatus,
  isTargetInFiringLine, SUPPLY_NODE_BONUS, SUPPLY_PER_TURN, UNIT_COSTS,
} from './engine';
import { Facing, GameState, Regiment, Tile, UnitType } from './types';

export interface CommandResult {
  newState: GameState;
  /** Battlefield messages, newest first. */
  logs: string[];
  /** Command line output, newest first. */
  cli: string[];
  error: string | null;
  /** The `export` command was used; saving a file is up to the interface. */
  exportRequested: boolean;
}

/** Commands that change the battle. The rest only answer questions, so they still work after it ends. */
const ORDERS = new Set(['mv', 'eg', 'ent', 'rtr', 'rtl', 'rlt', 'rtn', 'rte', 'rts', 'rtw', 'box', 'pal', 'spawn', 'end']);

/** The winner once a side has no regiments left. If both fall together, the side that attacked wins. */
const lastArmyStanding = (regiments: Regiment[], attacker: number): number | null => {
  const enemy = attacker === 1 ? 2 : 1;
  if (!regiments.some(r => r.owner === enemy)) return attacker;
  if (!regiments.some(r => r.owner === attacker)) return enemy;
  return null;
};

/** Passes the turn: capture point progress, supply income, and fresh MP for everyone. */
export const processEndTurn = (prev: GameState): GameState => {
  const nextPlayer = prev.currentPlayer === 1 ? 2 : 1;
  const isNewTurn = prev.currentPlayer === 2;
  
  // Capture Point Logic
  let newCapturePointTurns = prev.capturePointTurns;
  let winner = prev.winner;
  
  if (prev.capturePointOwner === prev.currentPlayer) {
    newCapturePointTurns += 1;
    if (newCapturePointTurns >= 5) {
      winner = prev.currentPlayer;
    }
  }

  // Check if next player has a Command Center and Supply Nodes
  let hasCC = false;
  let supplyNodesCount = 0;
  for (const row of prev.map) {
    for (const tile of row) {
      if (tile.terrain === 'command_center' && tile.owner === nextPlayer) {
        hasCC = true;
      }
      if (tile.terrain === 'supply_node' && tile.owner === nextPlayer) {
        supplyNodesCount++;
      }
    }
  }

  const supplyGain = (hasCC ? SUPPLY_PER_TURN : 0) + (supplyNodesCount * SUPPLY_NODE_BONUS);

  return {
    ...prev,
    currentPlayer: nextPlayer,
    turn: isNewTurn ? prev.turn + 1 : prev.turn,
    selectedUnitId: null,
    winner,
    capturePointTurns: newCapturePointTurns,
    supply: {
      ...prev.supply,
      [nextPlayer]: prev.supply[nextPlayer] + supplyGain
    },
    regiments: prev.regiments.map(r => ({
      ...r,
      mp: r.maxMp,
      hasAttacked: false
    })),
    cliHistory: []
  };
};

/**
 * Runs one or more text commands (one per line) for the player to move. This is
 * the only place the rules of a battle are applied; it stops at the first error.
 */
export const applyCommands = (state: GameState, cmd: string): CommandResult => {
  let currentState = { ...state, animations: [] };
  let logsToAdd: string[] = [];
  let cliToAdd: string[] = [];
  let error: string | null = null;
  let exportRequested = false;

  const localAddBattlefieldLog = (msg: string) => {
    logsToAdd = [msg, ...logsToAdd];
  };

  const localAddCliOutput = (msg: string) => {
    cliToAdd = [msg, ...cliToAdd];
  };

  const lines = cmd.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));
  
  for (const line of lines) {
    if (error) break;
    const cleanLine = line.split('#')[0].trim();
    if (!cleanLine) continue;
    
    const parts = cleanLine.toLowerCase().split(' ');
    const action = parts[0];

    localAddCliOutput(`> ${cleanLine}`);

    if (currentState.winner && ORDERS.has(action)) { error = "The battle is over."; break; }

    if (action === 'end') {
      currentState = processEndTurn(currentState);
      currentState.battlefieldLogs = [`Turn ${currentState.turn}: Player ${currentState.currentPlayer}'s turn.`, ...currentState.battlefieldLogs].slice(0, 20);
      localAddCliOutput("Turn ended by command.");
      break;
    }

    if (action === 'help') {
      localAddCliOutput("Commands: ls [all|types|map|supply|info <id>|tile <x>:<y>|costs], whoami, status, mv <id> <x>:<y>, eg <id> <targetId>, ent <id>, rtr <id>, rtl <id>, rlt <id>, box <id>, pal <id>, sel <id>, spawn <type>, end, clear, help, export");
      continue;
    }

    if (action === 'export') {
      exportRequested = true;
      localAddCliOutput("Logs exported to file.");
      continue;
    }

    if (action === 'whoami') {
      localAddCliOutput(`You are Player ${currentState.currentPlayer}. Supply: ${currentState.supply[currentState.currentPlayer]}`);
      continue;
    }

    if (action === 'status') {
      localAddCliOutput(`Turn: ${currentState.turn} | Player: ${currentState.currentPlayer} | Supply: ${currentState.supply[currentState.currentPlayer]}`);
      if (currentState.capturePointOwner) {
        localAddCliOutput(`Capture Point: Player ${currentState.capturePointOwner} (${currentState.capturePointTurns}/5)`);
      } else {
        localAddCliOutput("Capture Point: Neutral");
      }
      continue;
    }

    if (action === 'clear') {
      currentState.cliHistory = [];
      currentState.battlefieldLogs = [];
      continue;
    }

    if (action === 'ls') {
      const sub = parts[1];
      if (sub === 'all') {
        localAddCliOutput("--- All Regiments ---");
        currentState.regiments.forEach(r => localAddCliOutput(`[${r.id}] ${r.name} (P${r.owner}) at (${r.x},${r.y})`));
      } else if (sub === 'types') {
        localAddCliOutput("Unit Types: line_infantry, light_infantry, cannon, hussars, chasseurs");
      } else if (sub === 'map') {
        localAddCliOutput("--- Strategic Map ---");
        currentState.map.forEach(row => row.forEach(tile => {
          if (tile.terrain === 'command_center' || tile.terrain === 'supply_node' || tile.terrain === 'capture_point') {
            localAddCliOutput(`${tile.terrain.replace('_', ' ')} at (${tile.x},${tile.y}) Owner: P${tile.owner || 0}`);
          }
        }));
      } else if (sub === 'supply') {
        localAddCliOutput(`Supply - P1: ${currentState.supply[1]} | P2: ${currentState.supply[2]}`);
      } else if (sub === 'info') {
        const targetId = parts[2];
        const target = currentState.regiments.find(r => r.id.toLowerCase() === targetId);
        if (!target) { error = `Unit "${targetId}" not found.`; break; }
        localAddCliOutput(`--- Unit Info: ${target.id} ---`);
        localAddCliOutput(`${target.name} (${target.type.replace('_', ' ')})`);
        localAddCliOutput(`Pos: (${target.x},${target.y}) | Men: ${target.men} | MP: ${target.mp}/${target.maxMp}`);
        localAddCliOutput(`Atk: ${target.attack} | Range: ${target.range} | Facing: ${target.facing}`);
      } else if (sub === 'tile') {
        const coords = parts[2]?.split(':');
        if (!coords || coords.length !== 2) { error = 'Usage: ls tile <x>:<y>'; break; }
        const x = parseInt(coords[0]), y = parseInt(coords[1]);
        const tile = currentState.map[y]?.[x];
        if (!tile) { error = `Tile (${x},${y}) not found.`; break; }
        localAddCliOutput(`--- Tile Info: (${x},${y}) ---`);
        localAddCliOutput(`Terrain: ${tile.terrain.replace('_', ' ')}`);
        if (tile.owner) localAddCliOutput(`Owner: P${tile.owner}`);
      } else if (sub === 'costs') {
        localAddCliOutput("--- Unit Costs ---");
        Object.entries(UNIT_COSTS).forEach(([type, cost]) => localAddCliOutput(`${type.replace('_', ' ')}: ${cost} supply`));
      } else {
        localAddCliOutput("--- Your Regiments ---");
        currentState.regiments.filter(r => r.owner === currentState.currentPlayer).forEach(r => localAddCliOutput(`[${r.id}] ${r.name} (${r.type.replace('_', ' ')}) at (${r.x},${r.y}) MP:${r.mp}`));
      }
      continue;
    }

    if (action === 'spawn') {
      const typeInput = parts.slice(1).join('_');
      let type = typeInput as UnitType;
      
      // Handle common variations
      if (typeInput === 'line' || typeInput === 'line_infantry') type = 'line_infantry';
      if (typeInput === 'light' || typeInput === 'light_infantry') type = 'light_infantry';
      
      const cost = UNIT_COSTS[type];
      if (!cost) { error = `Invalid unit type: ${typeInput}. Use: line infantry, light infantry, hussars, chasseurs, or cannon.`; break; }
      if (currentState.supply[currentState.currentPlayer] < cost) { error = `Insufficient supply. Need ${cost}.`; break; }
      
      let cc: Tile | null = null;
      for (const row of currentState.map) for (const tile of row) if (tile.terrain === 'command_center' && tile.owner === currentState.currentPlayer) cc = tile;
      if (!cc) { error = "No Command Center found."; break; }

      const neighbors = [{x:cc.x,y:cc.y-1},{x:cc.x,y:cc.y+1},{x:cc.x-1,y:cc.y},{x:cc.x+1,y:cc.y},{x:cc.x-1,y:cc.y-1},{x:cc.x+1,y:cc.y-1},{x:cc.x-1,y:cc.y+1},{x:cc.x+1,y:cc.y+1}];
      const emptyNeighbor = neighbors.find(n => currentState.map[n.y]?.[n.x] && !currentState.regiments.some(r => r.x === n.x && r.y === n.y) && currentState.map[n.y][n.x].terrain !== 'river' && currentState.map[n.y][n.x].terrain !== 'mountain');
      if (!emptyNeighbor) { error = "No space around CC."; break; }

      const newId = `${currentState.currentPlayer}-${type}-${Date.now()}`;
      const index = currentState.regiments.filter(r => r.owner === currentState.currentPlayer && r.type === type).length;
      const newUnit = createInitialRegiment(newId, type, currentState.currentPlayer, emptyNeighbor.x, emptyNeighbor.y, index);
      newUnit.mp = 0; newUnit.hasAttacked = true;
      currentState.regiments = [...currentState.regiments, newUnit];
      currentState.supply = { ...currentState.supply, [currentState.currentPlayer]: currentState.supply[currentState.currentPlayer] - cost };
      localAddBattlefieldLog(`Reinforcements arrived: ${newUnit.name} at (${emptyNeighbor.x}, ${emptyNeighbor.y}).`);
      continue;
    }

    const unitId = parts[1];
    const unit = currentState.regiments.find(r => r.id.toLowerCase() === unitId);
    if (!unit) { error = `Unit "${unitId}" not found.`; break; }
    if (unit.owner !== currentState.currentPlayer) { error = `Unit "${unitId}" belongs to P${unit.owner}.`; break; }

    switch (action) {
      case 'sel':
        currentState.selectedUnitId = unit.id;
        localAddCliOutput(`Selected [${unit.id}] ${unit.name}.`);
        break;
      case 'mv': {
        const coords = parts[2]?.split(':');
        if (!coords || coords.length !== 2) { error = "Invalid coords."; break; }
        const x = parseInt(coords[0]), y = parseInt(coords[1]);
        
        if (unit.isPalisaded) { error = "Unit is palisaded."; break; }
        if (unit.isBoxFormation) { error = "Unit is in box formation."; break; }

        const pathResult = findPath({ x: unit.x, y: unit.y }, { x, y }, unit, currentState.regiments, currentState.map);
        if (!pathResult) { error = "No valid path found."; break; }
        if (unit.mp < pathResult.cost) { error = `Insufficient MP. Need ${pathResult.cost}, have ${unit.mp}.`; break; }

        // Apply movement step by step to handle ZoC damage
        let currentX = unit.x;
        let currentY = unit.y;
        let currentMp = unit.mp;
        let currentMen = unit.men;
        let currentFacing = unit.facing;

        for (const step of pathResult.path) {
          if (step.x > currentX) currentFacing = 'east';
          else if (step.x < currentX) currentFacing = 'west';
          else if (step.y > currentY) currentFacing = 'south';
          else if (step.y < currentY) currentFacing = 'north';

          const tile = currentState.map[step.y][step.x];
          const cost = getTerrainMpCost(tile.terrain);
          const zocStatus = getZoCStatus(step.x, step.y, unit, currentState.regiments);
          
          let stepDamage = 0;
          if (zocStatus.takesDamage) {
            stepDamage = Math.floor(currentMen * 0.15);
            localAddBattlefieldLog(`[${unit.id}] took fire while bypassing enemy line at (${step.x}, ${step.y})! (-${stepDamage} men)`);
          }

          currentX = step.x;
          currentY = step.y;
          currentMp -= cost;
          currentMen = Math.max(0, currentMen - stepDamage);

          if (currentMen <= 0) {
            localAddBattlefieldLog(`[${unit.id}] ${unit.name} has been routed during movement!`);
            break;
          }
        }

        currentState.regiments = currentState.regiments.map(r => 
          r.id === unit.id ? { ...r, x: currentX, y: currentY, men: currentMen, mp: currentMp, isEntrenched: false, facing: currentFacing } : r
        ).filter(r => r.men > 0);

        if (currentMen > 0) {
          const targetTile = currentState.map[currentY][currentX];
          if (targetTile.terrain === 'command_center' && targetTile.owner !== unit.owner) {
            currentState.winner = unit.owner;
            localAddBattlefieldLog(`[${unit.id}] ${unit.name} has captured the enemy Command Center!`);
          } else if (targetTile.terrain === 'supply_node' && targetTile.owner !== unit.owner) {
            currentState.map = currentState.map.map((row, ty) => row.map((tile, tx) => {
              if (tx === currentX && ty === currentY) return { ...tile, owner: unit.owner };
              return tile;
            }));
            localAddBattlefieldLog(`[${unit.id}] ${unit.name} has captured a Supply Node!`);
          } else if (targetTile.terrain === 'capture_point' && targetTile.owner !== unit.owner) {
            currentState.map = currentState.map.map((row, ty) => row.map((tile, tx) => {
              if (tx === currentX && ty === currentY) return { ...tile, owner: unit.owner };
              return tile;
            }));
            currentState.capturePointOwner = unit.owner;
            currentState.capturePointTurns = 0;
            localAddBattlefieldLog(`[${unit.id}] ${unit.name} has captured the Strategic Point!`);
          }

          // Add movement animation
          currentState.animations = [
            ...currentState.animations,
            { id: Math.random().toString(36).substr(2, 9), timestamp: Date.now(), type: 'move', fromX: unit.x, fromY: unit.y, toX: currentX, toY: currentY, unitType: unit.type }
          ];

          localAddBattlefieldLog(`[${unit.id}] ${unit.name} moved to (${currentX}, ${currentY}).`);
          localAddCliOutput(`Moved [${unit.id}] to (${currentX},${currentY}). Cost: ${pathResult.cost} MP.`);
        } else {
          localAddCliOutput(`[${unit.id}] ${unit.name} was routed.`);
        }
        break;
      }
      case 'eg': {
        const targetId = parts[2];
        const target = currentState.regiments.find(r => r.id.toLowerCase() === targetId);
        if (!target) { error = "Target not found."; break; }
        if (target.owner === unit.owner) { error = "Cannot attack friendly."; break; }
        if (unit.hasAttacked) { error = "Already attacked."; break; }
        if (unit.mp < 1) { error = `Insufficient MP. Need 1, have ${unit.mp}.`; break; }
        const dist = Math.max(Math.abs(unit.x - target.x), Math.abs(unit.y - target.y));
        if (dist > unit.range) { error = "Out of range."; break; }
        if (!isTargetInFiringLine(unit, target.x, target.y)) { error = "Not in firing line."; break; }
        
        // Perform attack logic manually
        const damage = calculateDamage(unit, target, currentState.map[target.y][target.x].terrain);
        let counterDamage = (target.range >= dist && isTargetInFiringLine(target, unit.x, unit.y)) ? calculateDamage(target, unit, currentState.map[unit.y][unit.x].terrain) : 0;
        
        // Skirmishers (Light Infantry/Chasseurs) harass Line Infantry without taking return fire
        if ((unit.type === 'light_infantry' || unit.type === 'chasseurs') && target.type === 'line_infantry') {
          counterDamage = 0;
        }

        // Hussars are fast and hard to hit during a charge
        if (unit.type === 'hussars') {
          counterDamage = Math.floor(counterDamage * 0.4); // Take 60% less return fire when attacking
        }

        const actualDamage = Math.floor(Math.min(target.men, damage));
        const actualCounterDamage = Math.floor(Math.min(unit.men, counterDamage));
        
        currentState.regiments = currentState.regiments.map(r => {
          if (r.id === target.id) return { ...r, men: Math.max(0, r.men - actualDamage) };
          if (r.id === unit.id) return { ...r, men: Math.max(0, r.men - actualCounterDamage), hasAttacked: true, mp: Math.max(0, r.mp - 1) };
          return r;
        }).filter(r => r.men > 0);

        // Add animations
        const timestamp = Date.now();
        currentState.animations = [
          ...currentState.animations,
          { id: Math.random().toString(36).substr(2, 9), timestamp, type: 'attack', fromX: unit.x, fromY: unit.y, toX: target.x, toY: target.y, unitType: unit.type },
          { id: Math.random().toString(36).substr(2, 9), timestamp, type: 'damage', fromX: target.x, fromY: target.y, damage: actualDamage }
        ];
        if (actualCounterDamage > 0) {
          currentState.animations.push({ id: Math.random().toString(36).substr(2, 9), timestamp, type: 'damage', fromX: unit.x, fromY: unit.y, damage: actualCounterDamage });
        }

        localAddBattlefieldLog(`[${unit.id}] engaged [${target.id}]. Casualties: Enemy ${actualDamage}, Own ${actualCounterDamage}`);
        for (const r of [target, unit]) {
          if (!currentState.regiments.some(left => left.id === r.id)) localAddBattlefieldLog(`[${r.id}] ${r.name} has been routed!`);
        }
        currentState.winner = lastArmyStanding(currentState.regiments, unit.owner) ?? currentState.winner;
        localAddCliOutput(`Attacked [${target.id}] with [${unit.id}].`);
        break;
      }
      case 'ent': {
        const tile = currentState.map[unit.y][unit.x];
        if (unit.mp < 1 || unit.isEntrenched || tile.terrain === 'capture_point') { 
          error = tile.terrain === 'capture_point' ? "Cannot entrench on Strategic Point." : "Cannot entrench."; 
          break; 
        }
        currentState.regiments = currentState.regiments.map(r => r.id === unit.id ? { ...r, isEntrenched: true, mp: 0 } : r);
        currentState.animations = [
          ...currentState.animations,
          { id: Math.random().toString(36).substr(2, 9), timestamp: Date.now(), type: 'entrench', fromX: unit.x, fromY: unit.y }
        ];
        localAddBattlefieldLog(`[${unit.id}] entrenched.`);
        localAddCliOutput(`[${unit.id}] entrenched.`);
        break;
      }
      case 'rtr':
      case 'rtl':
      case 'rlt':
      case 'rtn':
      case 'rte':
      case 'rts':
      case 'rtw': {
        if (unit.isPalisaded) { error = "Unit is palisaded."; break; }
        if (unit.mp < 1) { error = "Insufficient MP."; break; }
        const directions: Facing[] = ['north', 'east', 'south', 'west'];
        const currentIndex = directions.indexOf(unit.facing);
        let newFacing: Facing;
        
        if (action === 'rtn') newFacing = 'north';
        else if (action === 'rte') newFacing = 'east';
        else if (action === 'rts') newFacing = 'south';
        else if (action === 'rtw') newFacing = 'west';
        else {
          const nextIndex = (action === 'rtr') ? (currentIndex + 1) % 4 : (currentIndex + 3) % 4;
          newFacing = directions[nextIndex];
        }

        if (newFacing === unit.facing) {
          localAddCliOutput(`[${unit.id}] is already facing ${newFacing}.`);
          break;
        }

        currentState.regiments = currentState.regiments.map(r => r.id === unit.id ? { ...r, facing: newFacing, mp: r.mp - 1 } : r);
        localAddCliOutput(`[${unit.id}] rotated to face ${newFacing}.`);
        break;
      }
      case 'box':
        if (unit.type !== 'line_infantry' || unit.mp < 1) { error = "Cannot form Box."; break; }
        currentState.regiments = currentState.regiments.map(r => r.id === unit.id ? { ...r, isBoxFormation: !r.isBoxFormation, mp: r.mp - 1 } : r);
        currentState.animations = [
          ...currentState.animations,
          { id: Math.random().toString(36).substr(2, 9), timestamp: Date.now(), type: 'box_formation', fromX: unit.x, fromY: unit.y }
        ];
        localAddBattlefieldLog(`[${unit.id}] ${unit.name} has ${unit.isBoxFormation ? 'disbanded' : 'formed'} Box Formation.`);
        localAddCliOutput(`[${unit.id}] toggled Box Formation.`);
        break;
      case 'pal':
        if (unit.type !== 'cannon' || unit.mp < 1) { error = "Cannot build Palisades."; break; }
        currentState.regiments = currentState.regiments.map(r => r.id === unit.id ? { ...r, isPalisaded: !r.isPalisaded, mp: 0 } : r);
        currentState.animations = [
          ...currentState.animations,
          { id: Math.random().toString(36).substr(2, 9), timestamp: Date.now(), type: 'palisade', fromX: unit.x, fromY: unit.y }
        ];
        localAddBattlefieldLog(`[${unit.id}] ${unit.name} has ${unit.isPalisaded ? 'removed' : 'erected'} palisades.`);
        localAddCliOutput(`[${unit.id}] toggled Palisades.`);
        break;
      default:
        error = `Unknown command: ${action}`;
    }
  }

  return {
    newState: {
      ...currentState,
      battlefieldLogs: [...logsToAdd, ...currentState.battlefieldLogs].slice(0, 20),
      cliHistory: [...cliToAdd, ...currentState.cliHistory].slice(0, 50)
    },
    logs: logsToAdd,
    cli: cliToAdd,
    error,
    exportRequested
  };
};
