# ⚔️ Regiments

Welcome to **Regiments**, a turn-based strategy game of maneuver, supply, and attrition.

The unit, terrain and supply tables below are checked against the game code by `src/game/docs.test.ts`.

---

## 🚩 Objectives
You win as soon as you do **one** of the following:
1.  **Decapitation Strike**: Capture the enemy **Command Center (CC)** by moving any unit onto it.
2.  **Strategic Dominance**: Own the central **Capture Point** (10:10) at the end of **5 of your own turns** in a row.
    *   The turn you capture it counts as the first.
    *   You do **not** need to leave a unit there. It stays yours until an enemy unit moves onto it, which resets the count to 0.
3.  **Annihilation**: Destroy every enemy regiment. If both armies fall in the same exchange, the attacker wins.

---

## 📦 Supply & Reinforcements
Both sides start with 100 supply. You are paid at the start of your turn (Player 1 gets nothing on turn 1).

| Income | Supply |
| :--- | :--- |
| Your Command Center | 50 |
| Each supply node you own | 25 |

*   **Supply Nodes**: There are 3, placed at random within 4 tiles of the center. Move a unit onto one to capture it. Like the capture point, it needs no garrison.
*   **Reinforcements**: A new unit appears on a free tile next to your Command Center, diagonals included, but never on a river or a hill. It cannot move or attack on the turn it arrives.

---

## 💂 Regiment Types

| Unit Type | Men | Attack | Defense | MP | Range | Cost |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Line Infantry** | 1000 | 18 | 12 | 3 | 2 | 100 |
| **Light Infantry** | 600 | 14 | 6 | 4 | 3 | 120 |
| **Cannon** | 150 | 35 | 2 | 2 | 8 | 200 |
| **Hussars** | 400 | 35 | 5 | 6 | 1 | 150 |
| **Chasseurs** | 400 | 12 | 5 | 6 | 3 | 180 |

*   **Line Infantry**: The main battle force. Fires only forwards. Can form a **Box Formation**, and blocks gaps in its line.
*   **Light Infantry**: Fires in all directions. Line infantry cannot return its fire.
*   **Cannon**: Very long range, but weak against adjacent and entrenched targets. Can erect **Palisades**. Cannot cross a river.
*   **Hussars**: Light cavalry. Deadly against light infantry and against the rear of line infantry.
*   **Chasseurs**: Fast mounted skirmishers. Fire in all directions. Line infantry cannot return their fire.

---

## 🗺️ Terrain & Movement

| Terrain | MP Cost | Defense Bonus | Notes |
| :--- | :--- | :--- | :--- |
| **Grass** | 1 | 0% | Standard terrain. |
| **Road** | 0.5 | 0% | Rapid movement. |
| **Forest** | 1 | +50% | The best natural cover, for every unit. |
| **Buildings** | 1 | +40% | Line and light infantry only. Other units get no bonus. |
| **Mountain** | 2 | +30% | Shown as "Hills" in the game. |
| **River** | 3 | -20% | A unit standing in the water is vulnerable. |
| **Command Center** | 1 | +60% | |
| **Supply Node** | 1 | +30% | |
| **Capture Point** | 1 | -30% | Exposed ground. You cannot entrench here. |

*   Every unit gets all its MP back each turn. Unused MP is lost.
*   Units move up, down, left and right. A diagonal step is two steps and costs two tiles.
*   You cannot move through any other unit, friend or enemy.
*   A unit ends up facing the way it last moved, at no extra cost.
*   **Gaps in the line**: The single tile between two enemy **line infantry**, side by side or one above the other, is guarded. Infantry and cannon cannot enter it. Hussars and chasseurs can, but lose 15% of their men each time.

---

## ⚙️ Combat Mechanics
*   **Attacking** costs **1 MP**, once per turn. So attack *before* you entrench, and keep 1 MP back when you move up to fire.
*   **Range**: Diagonal tiles count as one. Nothing blocks a shot: not terrain, and not other units.
*   **Firing Line**: Line infantry fire forwards only, into a strip three tiles wide (straight ahead, and one tile to either side). All other units fire all around.
*   **Rotation**: Turning to any direction costs **1 MP**.
*   **Damage** = men × attack × bonuses × (1 − defense), give or take 10%.
*   **Defense** adds up the unit's own value, terrain, entrenchment and palisades, up to 95%.
*   **Return Fire**: The target shoots back at the same moment if the attacker is in its range and firing line.
    *   Line infantry cannot return fire against light infantry or chasseurs.
    *   Attacking hussars take 60% less return fire, unless they attack a box formation.

| Bonus | Damage |
| :--- | :--- |
| Attack from **behind** (anywhere to the rear of the target; its sides do not count) | ×1.5 |
| Hussars attacking line infantry from behind | ×2 instead |
| Hussars against light infantry | ×2.5, multiplied by any bonus from behind |
| Chasseurs against light infantry | ×1.5, multiplied by any bonus from behind |
| Hussars against a box formation | ×0.25 |
| Any attack or return fire **by** a box formation | ×0.5 |
| Cannon against an adjacent target | ×0.3, and no other bonus |
| Cannon against an entrenched target | ×0.5 |

---

## 🛡️ Special Abilities
*   **Entrench (at least 1 MP, uses all of it)**: +45% defense for any unit. Lost when the unit moves, kept when it turns. Not possible on the Capture Point.
*   **Box Formation (1 MP to form, 1 MP to disband)**: Line infantry only.
    *   Fires in all directions, but at half strength.
    *   Has no rear, so attacks from behind get no bonus.
    *   Hussars do a quarter of their usual damage to it, and take its return fire in full.
    *   Cannot move, and is no better protected against infantry or cannon.
*   **Palisades (at least 1 MP, uses all of it, to erect or remove)**: Cannon only.
    *   +70% defense.
    *   Cannot move or turn, and fires only into a 90° cone to the front.

---

## 💡 Tactical Tips
*   **Watch Your Rear**: Damage from behind is half as much again, and double from hussars.
*   **Dig In**: An entrenched line regiment takes about half the damage it would take in the open. On good ground it is close to untouchable.
*   **Form a Box in Time**: A box formation shrugs off hussars, but loses a firefight against a line.
*   **Combined Arms**: Use hussars to hunt down light infantry, and skirmishers to wear down line infantry without losses.
*   **Supply is Key**: Two supply nodes double your income.
*   **The Center Holds**: The Capture Point is the fastest way to win. Block the ways to it, because one enemy unit reaching it resets your count.
