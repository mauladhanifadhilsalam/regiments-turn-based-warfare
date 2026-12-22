# ⚔️ Regiments

Welcome to **Regiments**, a turn-based strategy game of maneuver, supply, and attrition.

The unit, terrain and supply tables below are checked against the game code by `src/game/docs.test.ts`.

---

## 🚩 Battles and How to Win Them
Pick a battle in the menu. The **Briefing** says exactly how each side can win it, and you can open it again at any time. The rules for units, terrain and combat are the same in every battle.

### Skirmish
Equal armies on a random map. The southern half mirrors the northern half, so both sides fight over the same ground. You win as soon as you do **one** of the following:
1.  **Decapitation Strike**: Capture the enemy **Command Center (CC)** by moving any unit onto it.
2.  **Strategic Dominance**: Own the **Strategic Point** (10:10) at the end of **5 of your own turns** in a row.
3.  **Annihilation**: Destroy every enemy regiment. If both armies fall in the same exchange, the attacker wins.

There is no time limit and no breaking point, because both sides can keep raising fresh regiments.

### Scenarios
| Scenario | Attacker | Turns | Hold for | British | French |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **The Two Farms** | Nobody | 10 | 3 turns | 10 regiments, 7150 men | 10 regiments, 7150 men |
| **The Village** | The British | 10 | 3 turns | 13 regiments, 9300 men | 8 regiments, 6150 men |
| **The Rearguard** | The French, who move first | 8 | 2 turns | 8 regiments, 5750 men | 10 regiments, 7150 men |

*   **Objectives**: The attacker wins by owning **all** of them at the end of the given number of its own turns in a row, or when time runs out. The defender only has to stop that. If nobody is the attacker, both sides can win by holding.
*   **Breaking Point**: An army that has lost **40%** of the men it brought breaks, and loses at once. Reserves that have not arrived count as part of the army. If both armies break in the same exchange, the attacker in that exchange wins.
*   **Time**: The battle ends after the last turn. If there is an attacker that does not own every objective by then, it loses. In The Two Farms nobody is the attacker, so points decide: every farm you own at the end of your turn is worth 1 point, each turn. If the points are equal, whoever lost the smaller share of its men wins. If that is equal too, it is a draw.

### In every battle
*   The turn you capture an objective counts as the first turn of holding it.
*   You do **not** need to leave a unit there. It stays yours until an enemy unit moves onto it, which resets the count to 0.
*   **Withdraw**: You can give up a battle on your own turn. You lose it, and 5% of the men you have left. An army that breaks pays the same price.

---

## 📦 Fresh Regiments
### Reserves (scenarios)
Each army has a fixed list of regiments, and some arrive later. From the turn a reserve is due, you can bring it on at the place where your army enters the map. It cannot move or attack on the turn it arrives. There is no supply, and nothing else can be raised.

### Supply (skirmish)
Player 1 starts with 100 supply. Player 2 starts with 150, because moving second is a disadvantage. You are paid at the start of your turn (Player 1 gets nothing on turn 1).

| Income | Supply |
| :--- | :--- |
| Your Command Center | 50 |
| Each supply node you own | 25 |

*   **Supply Nodes**: There are 3 within 4 tiles of the center: one on the road and one in each half. Move a unit onto one to capture it. Like an objective, it needs no garrison.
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
| **Capture Point** | 1 | -30% | Every objective is one. Exposed ground, and you cannot entrench here. |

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
*   **Entrench (at least 1 MP, uses all of it)**: +45% defense for any unit. Lost when the unit moves, kept when it turns. Not possible on an objective.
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
*   **Hold the Ways In**: Block the ways to an objective, because one enemy unit reaching it resets your count.
*   **Count Your Losses**: In a scenario, winning every exchange but breaking first still loses the battle.
*   **Supply is Key**: In a skirmish, two supply nodes double your income.
