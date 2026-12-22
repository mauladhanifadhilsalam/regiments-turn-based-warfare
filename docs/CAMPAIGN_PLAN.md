# Campaign and scenario plan

Status: direction decided (WARNO-style operation). No game code has been changed yet.

## 1. Direction

Two things get built, in this order:

1. **Scenarios**: single, hand-designed battles with their own map, forces, objectives and turn limit.
2. **An operation**: a WARNO-style campaign. 11 regions, 8 turns, fixed forces, permanent losses, a clear end.

A Total War-style grand campaign (economy, recruitment, diplomacy) is **out of scope**. It would need several more systems, and it runs too long to compare LLM generals fairly. Nothing here blocks adding one later.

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
| Step diagonally | One step, one tile's cost | Two steps, two tiles' cost |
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

### 2.5 Attacking a defended position is close to hopeless

An operation is mostly one side attacking ground the other side holds, so I simulated exactly that: the defender starts on the objective and the attacker has 12 turns to take it (150 battles per cell).

| Regiments, attacker v defender | Today: attacker wins | Attacker's losses | With a 40% break point: attacker wins | Attacker's losses |
| :--- | ---: | ---: | ---: | ---: |
| 13 v 13 | 1% | 88% | 3% | 41% |
| 13 v 10 | 17% | 85% | 37% | 40% |
| 13 v 8 | 40% | 77% | 69% | 34% |
| 13 v 6 | 87% | 57% | 100% | 11% |

Under today's rules even a successful attack ruins the attacker. **One new rule fixes most of this: an army that has lost 40% of its men breaks and withdraws.** Bringing more troops then pays off, losing is survivable, and battles last about 4 turns instead of 12.

I also tried weakening entrenchment (60% to 30%) on top. It went too far: 13 v 10 became a 97% win for the attacker. So entrenchment stays as it is for now, although it is strong: a line volley does about 158 damage in the open, 50 to an entrenched target, and 8 to one entrenched on a hill or in a village.

*Limits:* the bot attacks clumsily, without massing or preparing with artillery, so real players should do better than these numbers. Results for small forces swing widely with the starting layout (8 v 8 gave 13%, 5 v 5 gave 72%), so each scenario must be tested on its own.

### 2.6 Free reinforcements would break the campaign

Base supply buys a new 1,000-man regiment every two turns, from nothing. In a campaign, `spawn` must draw on named reserves that really exist.

### 2.7 LLM battles are slow and expensive

Rough estimate, assuming 3 iterations per turn and 4 characters per token: 180,000 to 270,000 input tokens per battle, plus 3 to 5 minutes of fixed delays before any model latency. An operation with 16 battles would be 3 to 4 million tokens. The break point in 2.5 should cut this by about a third or more, which is still too much, so auto-resolve is required.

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
  objectives: Objective[];      // hold, capture, survive, destroy
  turnLimit: number;
  onTimeout: 1 | 2 | 'draw';
  breakPoint: { 1: number; 2: number };   // share of men lost before the army withdraws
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

Each region has terrain, a controller, an optional depot and a **fixed map seed**, so fighting twice at Ligny means fighting on the same ground.

### 3.3 Rules for the first version

All numbers are starting guesses to be tuned by simulation.

| Topic | Rule |
| :--- | :--- |
| **Turn order** | The French move all formations, then the coalition. Same pattern as a battle turn, so the LLM loop carries over. |
| **Formation** | The unit you move. A corps of 2 to 8 named regiments with fatigue and supply status. |
| **Movement** | One region per turn by road. A track takes two turns. Cavalry corps may move two regions. A forced march adds one region and costs fatigue. |
| **Road capacity** | At most two formations use the same link in a turn, so the whole army cannot pour down one road. |
| **Battle** | Entering an enemy-held region starts one and ends movement. |
| **Battle size** | At most 13 regiments per side deploy (today's number, which fits the map): the lead corps plus one supporting corps. The rest are reserves. |
| **Reinforcement** | A neighbouring formation that has not moved can march to the battle. Its regiments arrive from turn 2 through the existing `spawn` route. |
| **Breaking** | An army that has lost 40% of its starting men withdraws, and the battle ends (see 2.5). |
| **Choosing to retreat** | `withdraw` ends the battle at any time for a small rearguard loss. Before the battle, a defender can also give up the region without fighting. |
| **After a defeat** | The loser retreats to a neighbouring friendly region. If there is none, the formation is destroyed. Cutting off a corps is the main way to win big. |
| **Casualties** | Whoever holds the field recovers 40% of losses, the other side 20%, over two turns and only if in supply. |
| **Supply** | Trace a path through friendly regions to a depot. Without one: no recovery, and fatigue builds. |
| **Attack and defence** | The defender starts on the objective and the attacker has a turn limit. |

One region per turn matters. My first draft allowed two, which let the French march from Charleroi to Brussels in a single day. At one region it takes 4 of the 8 turns, leaving room for both sides to react.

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

The map is simplified from the real road network.

**Forces.** One game regiment stands for about 4,000 men, which gives 81 regiments in 15 formations.

| Side | Formation | Regiments | Starts at |
| :--- | :--- | ---: | :--- |
| French (29) | I d'Erlon | 5 | Charleroi |
| | II Reille | 6 | Charleroi |
| | III Vandamme | 4 | Charleroi |
| | IV Gérard | 4 | Charleroi, turn 2 |
| | VI Lobau | 2 | Charleroi, turn 2 |
| | Imperial Guard | 5 | Charleroi |
| | Reserve cavalry, Grouchy | 3 | Charleroi |
| Anglo-Allied (22) | I Orange | 7 | Nivelles |
| | II Hill | 6 | Hal, turn 2 |
| | Reserve, Wellington | 6 | Brussels |
| | Cavalry, Uxbridge | 3 | Hal, turn 2 |
| Prussian (30) | I Zieten | 8 | Ligny |
| | II Pirch | 8 | Namur |
| | III Thielemann | 6 | Namur, turn 2 |
| | IV Bülow | 8 | Gembloux, turn 4 |

The coalition has 52 regiments against 29, but on turn 1 the French are together and their enemies are not. By the table in 2.5, 13 French regiments should beat Zieten's 8 alone about two times in three. Against two joined Prussian corps the odds collapse. That is the operation in one sentence: win early, or lose.

**Victory**, checked at the end of turn 8 unless noted:

| Result | Condition |
| :--- | :--- |
| French decisive | Hold Brussels while in supply. Ends the game at once. |
| French minor | Either the Anglo-Allied or the Prussian army is below 40% of its starting men. |
| Coalition decisive | The French army is below 40%, or the coalition holds Charleroi. Ends the game at once. |
| Coalition minor | None of the above. |

None of this has been played or simulated as a whole yet. That is the job of the checkpoint after phase 3.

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
| **0. Foundations** | One rules path for mouse, CLI and LLM. Seeded randomness. Human / LLM setting per side. API keys out of `GameState`. Add tests. Fix 2.2 and make the docs match the code. | M | Every row in 2.2 has a test. The same seed and orders give the same battle. Skirmish looks and plays as before, apart from the fixes. |
| **1. Scenarios** | `BattleSetup` / `BattleResult`, objectives, turn limits, the 40% break point, `withdraw`, scenario menu, generated LLM briefings that include terrain. Three scenarios: a meeting engagement, a village defence, a rearguard action. | M | All three can be played by a human or an LLM on either side. |
| **2. Bot and auto-resolve** | A competent bot, headless runner, odds preview, balance report. | M | You can play against the bot with no API key. Swapping sides on a symmetrical map changes the win rate by less than 10 points. |
| **3. Campaign rules, no graphics** | Regions, movement, supply, battle hand-off, casualties, victory, save/load. Played by text commands. | L | Bots finish 100 full operations without errors. |
| **4. Campaign screen** | 2D map, formation panel, battle prompt (fight / auto / withdraw), results, save slots. | L | A new player finishes the Hundred Days without using the CLI. |
| **5. LLM high command** | Campaign briefing and commands, run logs, side-swapped matches, cost cap. | M | Two models finish an operation, and the log can replay it. |
| **6. Depth** | Fog of war, regiment experience and battle honours, rivers between armies in 3D, a second operation. | L | Decided after playing phase 4. |

**Checkpoint after phase 3, before any UI work.** Using the simulated campaigns, ask:

- Does the winner of the first battle win more than about 75% of campaigns? Then losses snowball and the later turns are pointless.
- Do most campaigns end on the last turn with little fighting? Then defence is still too strong (2.5).
- Does one opening move win nearly always? Then the map has no real decision in it.

Fix these while the campaign is still a text program. They cost far more to fix under a finished interface.

### Phase 0 in detail

One commit each, in this order. The game stays playable after every step.

1. Add a test runner (Vitest) and tests that record how the rules behave today, including the known bugs.
2. Move `applyCommands` and `processEndTurn` out of `src/App.tsx` into `src/game/commands.ts`. No behaviour change.
3. Send mouse clicks and buttons through the same commands, and delete the duplicate mouse versions.
4. Fix the rows in 2.2, each with its test. Diagonal steps follow the CLI rule. This is the one change mouse players will feel.
5. Replace `Math.random` and `Date.now` in the rules with a seeded generator stored in the game state.
6. Replace the *manual / ai* switch with a setting per side, and move API keys out of `GameState`.
7. Correct `RULES.md`, `commands.md` and the LLM instructions to match the code.

## 5. Risks

| Risk | Answer |
| :--- | :--- |
| The refactor in phase 0 breaks the working game | Write tests against current behaviour first, then move the code. |
| Losses snowball | Recovery, withdrawal, reinforcements, and the checkpoint above. |
| Battles feel repetitive, since only five unit types exist | Vary ground, objectives and force mix. This is the reason scenarios come first. |
| Auto-resolve feels unfair compared with fighting it yourself | Show the odds first. Let the player replay the auto-resolved battle in 3D. |
| Too much scope for one project | Every phase ships something playable or testable. Stopping after phase 2 still leaves a clearly better game. |

## 6. Decisions

| Question | Status |
| :--- | :--- |
| Operation or grand campaign? | **Decided: operation.** |
| Setting | Assumed: the Hundred Days. Easy to change until phase 3. |
| Human players or LLM research first? | Assumed: human players. If research matters more, swap phases 4 and 5. |
| Which rules are right where docs and code disagree? | Assumed: the code. |

The rule conflicts are listed below. Box formation is one more: it is documented as a massive defence against cavalry, but in code it only cancels the rear-attack bonus, and a frontal hussar charge does the same damage either way (about 123). I would strengthen it in phase 1 rather than change the docs.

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

Corps strengths come from Wikipedia: [order of battle](https://en.wikipedia.org/wiki/Waterloo_campaign_order_of_battle) and [Waterloo campaign](https://en.wikipedia.org/wiki/Waterloo_campaign). The two pages disagree on several corps by up to about 5,000 men, and I found no total for the Imperial Guard, so its 5 regiments are my estimate. Starting regions are simplified for play. Check both before the operation is final.
