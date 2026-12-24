# Regiments - CLI Reference

This document lists every command. For the rules behind them, see [RULES.md](RULES.md).

The mouse, the command line and the AI generals all use these same commands. You can paste several at once, one per line: they run in order and stop at the first error. Anything after a `#` is a comment.

## General Commands

| Command | Usage | Description |
| :--- | :--- | :--- |
| `help` | `help` | Displays the list of available commands. |
| `ls` | `ls [all\|idle\|types\|map\|supply\|reserves\|info <id>\|tile <x>:<y>\|costs]` | Lists information about the game state. |
| `whoami` | `whoami` | Shows your player ID and current supply. |
| `status` | `status` | Shows the turn, who is moving, who owns the objectives, and the losses and breaking point of both sides. |
| `clear` | `clear` | Clears the command log and the battlefield log. |
| `export` | `export` | Saves the logs to a file, including the seed the battle was made from. |
| `end` | `end` | Ends your current turn. Any lines after it are ignored. |
| `withdraw` | `withdraw` | Gives up the whole battle: you lose it, and 5% of the men you have left. To pull back one unit, use `mv`. |

### `ls` Sub-commands
- `ls`: Lists all regiments you currently control.
- `ls all`: Lists every regiment on the map (both yours and the enemy's).
- `ls idle` (or `idle`): Lists your regiments that have not moved, fought, turned, dug in, formed square or been told to hold this turn, with the enemies each can engage now and the nearest enemy.
- `ls types`: Lists valid unit types for the `spawn` command.
- `ls map`: Lists strategic locations (Command Centers, Supply Nodes and objectives) and their owners.
- `ls supply`: Shows the current supply levels for both players.
- `ls reserves`: Lists your regiments that have not come on yet, and when they arrive.
- `ls info <id>`: Shows the position, men, MP, attack, range and facing of a unit (e.g., `ls info p1-l1`).
- `ls tile <x>:<y>`: Shows the terrain and owner of a tile (e.g., `ls tile 10:10`).
- `ls costs`: Shows the supply cost to spawn each unit type.

---

## Unit Action Commands

| Command | Usage | Description |
| :--- | :--- | :--- |
| `sel` | `sel <id>` | Selects a unit on the map (visual only). |
| `hold` | `hold <id>` | Keeps a unit where it is this turn on purpose, so that it no longer counts as idle. Free, and the unit can still fight. |
| `mv` | `mv <id> <x>:<y>` | Moves a unit to any tile it can reach with its MP, by the cheapest route. Costs MP based on terrain. The unit ends up facing the way of its last step. |
| `eg` | `eg <id> <targetId>` | Engages (attacks) an enemy unit in range and in the firing line. Costs 1 MP, once per turn. Line infantry charge an adjacent enemy with the bayonet. |
| `ent` | `ent <id>` | Entrenches a unit: +60% defense, but it cannot move. Needs at least 1 MP and uses all of it. The same command leaves the earthworks again, for 1 MP. |
| `rtr` | `rtr <id>` | Rotates a unit 90° clockwise. Costs 1 MP. |
| `rtl` | `rtl <id>` | Rotates a unit 90° counter-clockwise. Costs 1 MP. |
| `rlt` | `rlt <id>` | Alias for `rtl`. |
| `rtn` `rte` `rts` `rtw` | `rtn <id>` | Turns a unit to face north, east, south or west. Costs 1 MP, or nothing if it already does. |
| `box` | `box <id>` | Toggles Box Formation (Line Infantry only): fires all around, has no flank, and cavalry do only a quarter of their damage. But it cannot move, does half damage to anything except cavalry, and takes double damage from cannon. Costs 1 MP. |
| `pal` | `pal <id>` | Toggles Palisades (Cannons only): +70% defense, but cannot move or turn, and fires only to the front. Needs at least 1 MP and uses all of it. |
| `spawn` | `spawn <type>` or `spawn <reserve id>` | In a skirmish, raises a new unit next to your Command Center, for example `spawn line infantry`. In a scenario, brings on a reserve that has arrived, for example `spawn p1-l3`. |

Units raised for supply go on counting where the army stopped, for example `p1-l7`. Reserves keep the id they have in `ls reserves`. Once the battle is over, only the commands that give information still work, and the same goes for a person while the enemy is moving.

---

## Starting Positions in a Skirmish

These are the places of two armies of combined arms. With another army, or in a scenario, use `ls all` to see where everyone stands.

### Player 1 (Bottom)
| ID | Unit Type | Position (X:Y) |
| :--- | :--- | :--- |
| `p1-cc` | Command Center | 10:19 |
| `p1-l1` | Line Infantry | 5:17 |
| `p1-l2` | Line Infantry | 7:17 |
| `p1-l3` | Line Infantry | 9:17 |
| `p1-l4` | Line Infantry | 11:17 |
| `p1-l5` | Line Infantry | 13:17 |
| `p1-l6` | Line Infantry | 15:17 |
| `p1-li1` | Light Infantry | 4:16 |
| `p1-li2` | Light Infantry | 16:16 |
| `p1-c1` | Cannon | 8:18 |
| `p1-c2` | Cannon | 12:18 |
| `p1-h1` | Hussars | 2:17 |
| `p1-h2` | Hussars | 18:17 |
| `p1-ch1` | Chasseurs | 10:18 |

### Player 2 (Top)
| ID | Unit Type | Position (X:Y) |
| :--- | :--- | :--- |
| `p2-cc` | Command Center | 10:1 |
| `p2-l1` | Line Infantry | 5:3 |
| `p2-l2` | Line Infantry | 7:3 |
| `p2-l3` | Line Infantry | 9:3 |
| `p2-l4` | Line Infantry | 11:3 |
| `p2-l5` | Line Infantry | 13:3 |
| `p2-l6` | Line Infantry | 15:3 |
| `p2-li1` | Light Infantry | 4:4 |
| `p2-li2` | Light Infantry | 16:4 |
| `p2-c1` | Cannon | 8:2 |
| `p2-c2` | Cannon | 12:2 |
| `p2-h1` | Hussars | 2:3 |
| `p2-h2` | Hussars | 18:3 |
| `p2-ch1` | Chasseurs | 10:2 |
