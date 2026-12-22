# Campaign and scenario plan

Status: proposal. No game code has been changed yet.

## 1. Recommendation

Build three things, in this order:

1. **Scenarios**: single, hand-designed battles with their own map, forces, objectives and turn limit.
2. **An operation**: a WARNO-style campaign. About 11 regions, about 8 turns, fixed forces, permanent losses, a clear end.
3. **A grand campaign** (Total War style: economy, recruitment, diplomacy). Only if the operation turns out to be fun. It may never be worth it.

WARNO and Total War are different games, and "like WARNO or Total War" hides the biggest decision in this project:

| | WARNO-style operation | Total War-style grand campaign |
| :--- | :--- | :--- |
| Forces | Fixed at the start, losses are permanent | Recruited from an economy |
| End | Objectives met or time runs out | Open-ended, dozens to hundreds of turns |
| New systems needed | Map, movement, supply, battle hand-off | All of those, plus economy, buildings, recruitment, diplomacy, and an AI that handles all of it |
| Battles per playthrough | About 10 to 20 | Hundreds, mostly auto-resolved |
| Fit with this repo's goal (studying LLM generals) | Good: bounded, repeatable, comparable between models | Poor: too long and too noisy to compare runs |

The operation is also a strict subset of the grand campaign, so starting there wastes nothing.

**The blocker is not the campaign map. It is the battle layer.** Today it cannot be started from a given army, cannot report a result, and has rules that differ depending on who is playing. Phase 0 fixes that, and skipping it would make every later phase harder.

## 2. What the current code means for a campaign

I ran the current rules headlessly and checked the running app. These findings drive the plan.

### 2.1 "Player vs AI" is not a real mode

The menu offers *Manual Play* (one person moves both sides) and *AI Gameplay* (the LLM plays both sides). You can play against the AI only by accident: leave one side's API key blank, and the game logs an error and then lets you move that side by hand. A campaign needs a proper setting per side: human, LLM or bot.

### 2.2 The rules exist twice, and they disagree

Mouse clicks use `performMove` / `performAttack`. The CLI and the LLM use `applyCommands`. Both live inside the React component in `src/App.tsx` (2,277 lines).

| Situation | Mouse | CLI and LLM |
| :--- | :--- | :--- |
| Destroy the last enemy regiment | You win | **No winner, the battle continues** |
| Attack with 0 MP (for example after entrenching) | Refused | Allowed |
| Rotate a palisaded cannon | Refused | Allowed |
| Entrench on the capture point | Allowed | Refused |
| Move or attack after someone has won | Refused | Allowed |

A campaign hands results from one layer to the other, so the first row alone would leave it stuck.

### 2.3 Even battles are not even

I played 200 bot-vs-bot battles per row, equal armies, no reinforcements:

| Setup | Player 1 wins | Median length | Winner's losses |
| :--- | ---: | ---: | ---: |
| As shipped (capture point 10:10, P1 moves first) | **88%** | 6 turns | 55% |
| Exact mirror (capture point 10:9, P2 moves first) | 15% | 8 turns | 56% |
| Shipped map, P2 moves first | 39% | 9 turns | 68% |
| No capture point, P1 moves first | 53% | 16 turns | 83% |

On a 20-row map, 10:10 is one row closer to Player 1, who also moves first. Together those nearly decide the battle. Any existing LLM-vs-LLM results where sides were not swapped are suspect for the same reason.

The point also needs no garrison. A regiment that touches it once and leaves still wins five turns later.

*Limits of this evidence:* the bot is simple and aggressive. Humans and LLMs will get different numbers. The mirror row shows the bias comes from the setup and not from the bot, but treat the exact percentages as rough.

### 2.4 Losses are too heavy for persistent armies

The winner of an even fight loses about 55% of its men. Carry that over unchanged and every army is finished after one battle. The campaign therefore needs a retreat order, partial recovery of casualties, and unequal fights as the normal case (100% against 70% strength cost the winner 36%).

### 2.5 Entrenching nearly stops damage

A full-strength line volley does about 158 damage in the open, 50 to an entrenched target, and 8 to one entrenched on a hill or in a village. A defender who only has to survive would be close to unbeatable, so defenders need an objective or a clock working against them.

### 2.6 Free reinforcements would break the campaign

Base supply buys a new 1,000-man regiment every two turns, from nothing. In a campaign, `spawn` must draw on named reserves that really exist.

### 2.7 LLM battles are slow and expensive

Rough estimate, assuming 3 iterations per turn and 4 characters per token: 180,000 to 270,000 input tokens per battle, plus 3 to 5 minutes of fixed delays before any model latency. An operation with 16 battles would be 3 to 4 million tokens. Auto-resolve is therefore required, not a convenience.

The good news: a headless bot battle takes about **8 ms**.

### 2.8 The LLM is playing partly blind

The state sent each turn contains no terrain at all. The instructions list fixed supply node positions, but nodes are random: those positions were right in 0 of 2,000 generated maps. With different maps per battle, the briefing has to be generated from the actual setup.

### 2.9 API keys sit inside the game state

`aiConfigs`, including the keys, is a field of `GameState`. A simple "save game" would write the keys to browser storage and to any exported file. They must move out before saving exists.

### 2.10 The 3D view limits which maps are possible

`src/three/` assumes a 20×20 map, one road running west to east, one river running north to south, and headquarters at column 10 on the top and bottom rows. The important gap: **a river between the two armies is drawn wrongly**. In my test, a west-to-east river also carved a false channel north to south through 17 dry tiles. Forcing a river line is a classic battle of the period, so this needs fixing eventually. Cannon also cannot ford at all (river costs 3 MP, they have 2), so such maps need bridges.

## 3. Design

### 3.1 How the layers connect

```mermaid
flowchart LR
  S[Scenario file] --> B[BattleSetup]
  C[Campaign state] -->|two armies meet| B
  B --> P{How is it fought?}
  P -->|human / LLM / bot| G[Battle: 2D or 3D]
  P -->|auto-resolve| H[Same rules, headless bots]
  G --> R[BattleResult]
  H --> R
  R -->|losses, retreat, region control| C
```

Everything passes through two plain data types. The battle never knows a campaign exists.

```ts
interface BattleSetup {
  id: string;
  seed: number;                 // same seed, same battle
  map: Tile[][];
  regiments: Regiment[];        // starting positions and current strength
  reserves: { 1: Reserve[]; 2: Reserve[] };   // named regiments and arrival turn
  objectives: Objective[];      // hold, capture, survive, destroy, exit
  turnLimit: number;
  onTimeout: 1 | 2 | 'draw';
  firstPlayer: 1 | 2;
  economy: 'skirmish' | 'reserves';   // free supply, or named reserves only
  briefing: string;
}

interface BattleResult {
  winner: 1 | 2 | 'draw';
  reason: string;
  turns: number;
  regiments: { id: string; menLeft: number; fate: 'held' | 'withdrew' | 'destroyed' }[];
}
```

Today's skirmish becomes just another `BattleSetup`.

### 3.2 The campaign map

**A graph of named regions joined by roads and tracks**, not hexes or free movement. This is the choice I would defend hardest:

- An LLM can reason about "Ligny connects to Gembloux by road". It is poor at spatial maths, which the current instructions already admit.
- It produces clear decisions: hold the junction, or cover both roads?
- It needs far less UI and pathfinding, and region shapes can be drawn over it later.

Each region has terrain, a controller, an optional depot, victory points and a **fixed map seed**, so fighting twice at Ligny means fighting on the same ground.

### 3.3 Rules for the first version

All numbers are starting guesses to be tuned by simulation.

| Topic | Rule |
| :--- | :--- |
| **Formation** | The unit you move. A corps of 4 to 10 named regiments with fatigue and supply status. |
| **Movement** | 2 action points per turn. Road 1, track 2. Entering an enemy-held region starts a battle and ends movement. |
| **Battle size** | At most 13 regiments per side deploy (today's number, which fits the map). The rest are reserves. |
| **Reinforcement** | A neighbouring formation with 1 action point left can march to the battle. Its regiments arrive from turn 3 through the existing `spawn` route. |
| **Avoiding battle** | A defender can withdraw to a free friendly region, giving up ground and a small rearguard loss. |
| **Retreat in battle** | New `withdraw` order: regiments that reach their own map edge survive. |
| **Casualties** | Whoever holds the field recovers 40% of losses, the other side 20%, over two turns and only if in supply. |
| **Supply** | Trace a path through friendly regions to a depot. Without one: no recovery, and fatigue builds. |
| **Attack and defence** | The defender starts on the objective and the attacker has a turn limit. This replaces the symmetrical race in 2.3. |
| **Winning** | Victory points at the turn limit, or an instant objective such as taking the enemy capital. |

Left out of version 1 on purpose: economy, buildings, diplomacy, more than two sides, weather, naval, generals with skills. Fog of war and regiment experience come in phase 6.

### 3.4 Auto-resolve

Run the real battle rules with two bots, not a separate formula. A formula is a second rulebook that will drift from the first, which is the problem in 2.2 again. At about 8 ms each, the game can run 100 battles to show the odds before you commit, then play one more for the actual result.

The same bot also provides a free opponent that needs no API key, which the game lacks today.

### 3.5 LLM generals on the campaign map

Reuse the existing pattern of text commands, iterations and monologue:

```text
map                      regions, links, control
ls corps                 your formations
info <corps|region>      details, supply, odds
march <corps> <region>   move or attack
support <corps> <region> commit to a neighbouring battle
rest <corps>             recover
fight | auto | withdraw  answer a pending battle
end
```

For research, log every run with its seed, side, model, orders and results. Always play each match-up twice with sides swapped (see 2.3).

### 3.6 First operation: the Hundred Days, 15 to 18 June 1815

Two turns per day, 8 turns. It suits this game: small, famous, two coalitions, and one real strategic problem (the French must beat two armies separately before they join). The existing regiment names are already British and French.

```mermaid
graph TD
  BRU[Brussels - Allied depot] --- HAL[Hal]
  BRU --- MSJ[Mont-Saint-Jean]
  BRU --- WAV[Wavre]
  HAL --- NIV[Nivelles]
  MSJ --- NIV
  MSJ --- GEN[Genappe]
  MSJ -. track .- WAV
  GEN --- QB[Quatre Bras]
  NIV --- QB
  QB --- LIG[Ligny]
  QB --- CHA[Charleroi - French depot]
  CHA --- LIG
  LIG --- GEM[Gembloux]
  LIG --- NAM[Namur - Prussian depot]
  GEM --- NAM
  GEM --- WAV
```

The map is simplified from the real road network. Forces and victory points still need design work.

### 3.7 Code layout

```text
src/game/       rules only: no React, no Date.now, no Math.random
  commands.ts   the single rules path (moved out of App.tsx)
  battle.ts     createBattle(setup), getResult(state)
  rng.ts        seeded random numbers
  bot.ts        rule-based player, also used for auto-resolve
src/scenarios/  one file per scenario
src/campaign/   types, rules, commands, supply; hundredDays.ts
src/ai/         LLM runner shared by battle and campaign; generated briefings
src/ui/         menu, battle screen, campaign screen
src/three/      mostly unchanged; map limits from 2.10 lifted later
```

## 4. Phases

Sizes are relative. Each phase ends with something you can check.

| Phase | Work | Size | Done when |
| :--- | :--- | :---: | :--- |
| **0. Foundations** | One rules path for mouse, CLI and LLM. Seeded randomness. Human / LLM / bot setting per side. API keys out of `GameState`. Add tests. Fix 2.2 and make the docs match the code. | M | Every row in 2.2 has a test. The same seed and orders give the same battle. Skirmish looks and plays as before, apart from the fixes. |
| **1. Scenarios** | `BattleSetup` / `BattleResult`, objectives, turn limits, `withdraw`, scenario menu, generated LLM briefings that include terrain. Three scenarios: a meeting engagement, a village defence, a rearguard action. | M | All three can be played by a human or an LLM on either side. |
| **2. Bot and auto-resolve** | A competent bot, headless runner, odds preview, balance report. | M | You can play against the bot with no API key. Swapping sides on a symmetrical map changes the win rate by less than 10 points. |
| **3. Campaign rules, no graphics** | Regions, movement, supply, battle hand-off, casualties, victory, save/load. Played by text commands. | L | Bots finish 100 full operations without errors. |
| **4. Campaign screen** | 2D map, formation panel, battle prompt (fight / auto / withdraw), results, save slots. | L | A new player finishes the Hundred Days without using the CLI. |
| **5. LLM high command** | Campaign briefing and commands, run logs, side-swapped matches, cost cap. | M | Two models finish an operation, and the log can replay it. |
| **6. Depth** | Fog of war, regiment experience and battle honours, rivers between armies in 3D, a second operation. | L | Decided after playing phase 4. |
| **7. Grand campaign** | Economy, recruitment, diplomacy. | XL | Only if phase 6 leaves you wanting it. |

**Checkpoint after phase 3, before any UI work.** Using the simulated campaigns, ask:

- Does the winner of the first battle win more than about 75% of campaigns? Then losses snowball and the later turns are pointless.
- Do most campaigns end on the last turn with little fighting? Then defence is too strong (2.5).
- Does one opening move win nearly always? Then the map has no real decision in it.

Fix these while the campaign is still a text program. They cost far more to fix under a finished interface.

## 5. Risks

| Risk | Answer |
| :--- | :--- |
| The refactor in phase 0 breaks the working game | Write tests against current behaviour first, then move the code. |
| Losses snowball | Recovery, withdrawal, reinforcements, and the checkpoint above. |
| Battles feel repetitive, since only five unit types exist | Vary ground, objectives and force mix. This is the reason scenarios come first. |
| Auto-resolve feels unfair compared with fighting it yourself | Show the odds first. Let the player replay the auto-resolved battle in 3D. |
| Too much scope for one project | Every phase ships something playable or testable. Stopping after phase 2 still leaves a clearly better game. |

## 6. Decisions needed

1. **Operation or grand campaign?** This plan assumes the operation.
2. **Setting:** the Hundred Days, another historical campaign, or an invented one?
3. **Main audience: human players or LLM research?** If research comes first, phase 5 should move ahead of phase 4.
4. **Which rules are right where docs and code disagree?** I suggest the code, with one exception: box formation is documented as a massive defence against cavalry, but in code it only cancels the rear-attack bonus. A frontal hussar charge does the same damage either way (about 123).

| Rule | Docs say (`RULES.md`) | Code does |
| :--- | :--- | :--- |
| Base supply per turn | 100 | 50 |
| Entrench | +20% | +60% |
| Forest | 2 MP, +20% | 1 MP, +50% |
| Buildings | 2 MP, +30% | 1 MP, +40% (infantry only) |
| Mountain | 3 MP, +40% | 2 MP, +30% |
| Cannon range | 5 | 8 |
| Hussar MP | 5 | 6 |
| Flanking bonus | Side or rear (`commands.md`) | Rear only |

## Notes on sources

The WARNO description (persistent losses, action points, objectives with a time limit, auto-resolve) comes from reviews and community guides, not official documentation: [Matchstick Eyes review](https://www.matchstickeyes.com/series/warno/), [Steam guide](https://steamcommunity.com/sharedfiles/filedetails/?id=2727549821), [Steel Division wiki on Army General](https://steeldivision.fandom.com/wiki/Army_General). None of the numbers in this plan are copied from it.
