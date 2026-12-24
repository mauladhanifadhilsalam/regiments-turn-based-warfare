# Campaign and scenario plan

Status: direction decided (WARNO-style operation). **Phases 0 to 4 are built**: the game has three scenarios, a computer opponent, auto-resolve, and an operation with its own map and screen ([how to play it](OPERATION.md)). Phase 4 still has to pass its own test: a new player has to finish the operation. Phase 5 (LLM high command) is next.

## 1. Direction

Two things get built, in this order:

1. **Scenarios**: single, hand-designed battles with their own map, forces, objectives and turn limit.
2. **An operation**: a WARNO-style campaign. 13 regions, 8 turns, fixed forces, permanent losses, a clear end.

A Total War-style grand campaign (economy, recruitment, diplomacy) is **out of scope**. It would need several more systems, and it runs too long to compare LLM generals fairly. Nothing here blocks adding one later.

**The blocker is not the campaign map. It is the battle layer.** It could not be started from a given army, could not report a result, and had rules that differed depending on who was playing. Phase 0 fixed the rules. Phase 1 added the other two.

## 2. What the current code means for a campaign

I ran the rules headlessly and checked the running app. These findings drive the plan. Findings marked *fixed* describe the game before the phase that fixed them.

### 2.1 "Player vs AI" was not a real mode (*fixed*)

The menu offered *Manual Play* (one person moves both sides) and *AI Gameplay* (the LLM plays both sides). You could play against the AI only by accident: leave one side's API key blank, and the game logged an error and then let you move that side by hand. Each side now has its own setting: human, computer or LLM.

### 2.2 The rules existed twice, and they disagreed (*fixed*)

Mouse clicks used `performMove` / `performAttack`. The CLI and the LLM used `applyCommands`. Both lived inside the React component in `src/App.tsx`. Now everything goes through `applyCommands` in `src/game/commands.ts`, and each row below has a test. The last column is the rule that was kept.

| Situation | Mouse | CLI and LLM | Now, for everyone |
| :--- | :--- | :--- | :--- |
| Destroy the last enemy regiment | You win | **No winner, the battle continues** | You win |
| Attack with 0 MP (for example after entrenching) | Refused | Allowed | Refused |
| Rotate a palisaded cannon | Refused | Allowed | Refused |
| Entrench on the capture point | Allowed | Refused | Refused |
| Step diagonally | One step, one tile's cost | Two steps, two tiles' cost | Two steps, two tiles' cost |
| Move or attack after someone has won | Refused | Allowed | Refused |

A campaign hands results from one layer to the other, so the first row alone would have left it stuck.

### 2.3 Even battles are not even

I played 400 bot-vs-bot battles per row on the fixed rules, equal armies, no reinforcements:

| Setup | Player 1 wins | Median length | Winner's losses |
| :--- | ---: | ---: | ---: |
| As shipped (capture point 10:10, P1 moves first) | **95%** | 6 turns | 49% |
| Exact mirror (capture point 10:9, P2 moves first) | 7% | 7 turns | 49% |
| Shipped map, P2 moves first | 38% | 9 turns | 60% |
| No capture point, P1 moves first | 60% | 19 turns | 86% |
| No capture point, P2 moves first | 45% | 20 turns | 86% |

On a 20-row map, 10:10 is one row closer to Player 1, who also moves first. Together those nearly decide the battle. Any existing LLM-vs-LLM results where sides were not swapped are suspect for the same reason.

The point also needs no garrison. A regiment that touches it once and leaves still wins five turns later.

*Limits of this evidence:* the bot is simple and aggressive. These numbers replace a first set measured on the old rules (88% as shipped, 15% mirrored). The bot also changed a little, because it now has to keep 1 MP back to fire, so the difference between the two sets is not purely the rules. Humans and LLMs will get different numbers. The mirror row shows the bias comes from the setup and not from the bot, but treat the exact percentages as rough.

**Measured again in phase 1 with a better bot** (300 battles per row): Player 1 wins 67% of skirmishes, and 51% if Player 2 moves first. The bias is real but much smaller than 95%. Skirmish still ships with it, so swap sides when you compare LLMs.

**Phase 2 found a bigger problem: the random maps** (*fixed after phase 2*). The averages above hid the maps. On 14 of 32 random maps, one side won at least 90% of 20 battles, on some of them all 20. Those were decided before anyone moved.

Mirroring the map was not enough by itself. A map of 20 rows has no middle row, so the Strategic Point and the road always sat a little closer to one side, and 4 to 6 of 32 maps were still lopsided. The map now mirrors around row 10. The road, the Strategic Point and one supply node lie exactly on that line, Player 2 starts one row further south, and row 0 is a ridge that nobody needs. After that, 1 of 32 maps was lopsided, against 15 of 32 for the old generator on the same seeds.

**What is left is the first move.** On the mirrored maps Player 1 won 56% of skirmishes and Player 2 37%, a gap of 19 points. The side that moves second now starts with 150 supply instead of 100, which brings that to 53% and 41% ([BALANCE.md](BALANCE.md)). A larger test of 1,920 battles on other seeds agrees: a gap of about 12 points, give or take 5. That is better, but still over the goal of 10.

More supply is not the answer. With 175 the gap was 10 points on the same seeds, which is no real difference from 150. So keep playing each seed twice with the sides swapped when you compare LLMs.

*The price of fair maps:* the ground no longer decides the battle early, so skirmishes last longer. Between two bots the median went from 24 turns to 44, and 6% are still undecided after 100 turns (3% before). A game against an LLM will probably take longer and cost more too.

**Since the merge with `main` the goal is met.** Reinforcements cost three times as much and the bayonet breaks up dug-in lines, so the first move had to be weighed again. With 200 supply for the side that moves second, the two sides win 49% and 51%. The median is back to 20 turns, and hardly any battle stays undecided.

### 2.4 Losses are too heavy for persistent armies

The winner of an even fight loses about 49% of its men. Carry that over unchanged and every army is finished after one battle. The campaign therefore needs a retreat order, partial recovery of casualties, and unequal fights as the normal case (100% against 70% strength cost the winner 31%).

### 2.5 Attacking a defended position is close to hopeless (*fixed for scenarios*)

An operation is mostly one side attacking ground the other side holds, so I simulated exactly that: the defender starts on the objective and the attacker has 12 turns to take it (400 battles per row, on the fixed rules).

| Regiments, attacker v defender | Today: attacker wins | Attacker's losses | With a 40% break point: attacker wins | Attacker's losses |
| :--- | ---: | ---: | ---: | ---: |
| 13 v 13 | 2% | 87% | 4% | 41% |
| 13 v 10 | 9% | 83% | 20% | 40% |
| 13 v 8 | 17% | 74% | 59% | 38% |
| 13 v 6 | 65% | 54% | 100% | 13% |

Under today's rules even a successful attack ruins the attacker. **One new rule fixes most of this: an army that has lost 40% of its men breaks and withdraws.** Bringing more troops then pays off, losing is survivable, and battles last about 5 turns instead of 12.

Defence is still very strong, more so than in my first measurements. I tried weaker entrenchment on top of the break point:

| Attacker wins, with a 40% break point | Entrench +60% (then) | +45% | +30% |
| :--- | ---: | ---: | ---: |
| 13 v 13 | 4% | 6% | 13% |
| 13 v 10 | 20% | 48% | 77% |
| 13 v 8 | 59% | 87% | 98% |
| 13 v 6 | 100% | 100% | 100% |

**45% looks best**: an even attack still fails, and a modest advantage makes a real contest. The first version of this plan advised leaving entrenchment alone. That was based on the old rules, and I no longer think it is right. **Decided: 45%**, in the game from phase 1 until the merge with `main`. Since then it is 60% again, with a different answer to it: the bayonet (section 4, "The merge").

For scale, a line volley does about 158 damage in the open, 50 to an entrenched target, and 8 to one entrenched on a hill or in a village.

*Limits:* the bot attacks clumsily, without massing or preparing with artillery, so real players should do better than these numbers. Results for small forces swing widely with the starting layout (with the break point, 8 v 8 gave 11% and 5 v 5 gave 61%), so each scenario must be tested on its own.

**What phase 1 showed.** I wrote a stronger bot, which weighs threats, uses cover and masses on objectives, and gave each of the two bots in a battle its own random temperament. 600 battles per cell:

| Attacker wins | Entrench +60% | +45% (phases 1 to 4) |
| :--- | ---: | ---: |
| The Village | 52% | 53% |
| The Rearguard | 43% | 54% |

So 45% helps the attacker much less than the table above suggests, and in the Village not at all. The large effect came mostly from a clumsy bot that ran into entrenched lines. **The break point and the size of each force matter far more than the entrenchment value.** 45% is still a fair choice, but it is not what makes attacking possible.

**Why the Village does not care, found in phase 2:** line infantry dug in inside buildings reaches the cap of 95% defence at both values (12% own + 40% buildings + 45% = 97%). It loses one man where the same infantry in the open loses about eighteen. The cap is what makes that village so hard to take.

*Since the merge with `main`* this is no longer true for infantry that comes close. Earthworks do not count against a bayonet charge, so the same regiment has 52% defence instead of 95%.

Skill also matters far more than these percentages. The stronger bot beat the crude one in all 200 battles of the Two Farms, 100 on each side.

### 2.6 Free reinforcements would break the campaign

Base supply buys a new 1,000-man regiment every two turns, from nothing. In a campaign, `spawn` must draw on named reserves that really exist.

### 2.7 LLM battles are slow and expensive

Rough estimate, assuming 3 iterations per turn and 4 characters per token: 180,000 to 270,000 input tokens per battle, plus 3 to 5 minutes of fixed delays before any model latency. An operation with 16 battles would be 3 to 4 million tokens. The break point in 2.5 should cut this by about a third or more, which is still too much, so auto-resolve is required.

The good news: a headless bot battle takes about **10 ms** with the crude bot. The real bot from phase 2 thinks harder and needs 25 to 40 ms for a scenario and about 250 ms for a skirmish.

### 2.8 The LLM is playing partly blind (*fixed*)

The state sent each turn contains no terrain at all, so an LLM learns it only by asking tile by tile. The instructions also listed fixed supply node positions, although nodes are random: those positions were right in 0 of 2,000 generated maps. Phase 0 replaced them with advice to run `ls map`. With different maps per battle, the briefing has to be generated from the actual setup. It now is: every turn starts with the ways to win, the ground row by row, and the state of the battle.

**It can also see too much.** In AI vs AI, each prompt includes the last two monologues of *either* side, so each general reads the other's private reasoning. I confirmed this in the running game. Since phase 1 a general sees only its own. Any study of LLM tactics should treat earlier AI vs AI results with care.

### 2.9 API keys sat inside the game state (*fixed*)

`aiConfigs`, including the keys, was a field of `GameState`. A simple "save game" would have written the keys to browser storage and to any exported file. They now live in `MatchSettings` (`src/game/match.ts`), apart from the battle.

### 2.10 The 3D view limits which maps are possible

`src/three/` assumes a 20×20 map, one road running west to east, one river running north to south, and headquarters camps at column 10 beyond the top and bottom rows. The important gap: **a river between the two armies is drawn wrongly**. In my test, a west-to-east river also carved a false channel north to south through 17 dry tiles. Forcing a river line is a classic battle of the period, so this needs fixing eventually. Cannon also cannot ford at all (river costs 3 MP, they have 2), so such maps need bridges.

Phase 1 works around this: armies can now face each other east and west, and the view turns with them. The Rearguard is a river crossing drawn correctly. Maps without command centres also no longer get headquarters camps. A river between a northern and a southern army is still not possible.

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

Everything passes through two plain data types, both in `src/game/battle.ts` since phase 1. The battle never knows a campaign exists.

```ts
interface BattleSetup {
  seed: number;                 // same seed, same battle
  terms: BattleTerms;           // names, tasks, objectives, attacker, turn limit, break points
  map: Tile[][];
  regiments: Regiment[];        // starting positions and current strength
  reserves: { 1: Reserve[]; 2: Reserve[] };   // named regiments and arrival turn
}

interface BattleResult {
  winner: 1 | 2 | 'draw';
  ending: 'command_center' | 'held' | 'destroyed' | 'broke' | 'withdrew' | 'time';
  reason: string;               // one sentence for people
  turns: number;
  armies: { 1: { name; men; left }; 2: { name; men; left } };
  regiments: { id; name; type; owner; men; left; fate: 'held' | 'withdrew' | 'destroyed' | 'reserve' }[];
}
```

The skirmish is just another `BattleSetup`. It has no break point and no turn limit: both sides can raise fresh regiments without end there, so a share of the starting army would mean little.

### 3.2 The campaign map

**A graph of named regions joined by roads and tracks**, not hexes or free movement. This is the choice I would defend hardest:

- An LLM can reason about "Ligny connects to Gembloux by road". It is poor at spatial maths, which the current instructions already admit.
- It produces clear decisions: hold the junction, or cover both roads?
- It needs far less UI and pathfinding, and region shapes can be drawn over it later.

Each region has terrain, a controller, an optional depot and a **fixed map seed**, so fighting twice at Ligny means fighting on the same ground.

### 3.3 Rules for the first version

This is the design from before phase 3. Simulation changed several of these rules and most of the numbers. [OPERATION.md](OPERATION.md) has the rules as they are played now, and "Phase 3 in detail" says what changed and why.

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

Run the real battle rules with two bots, not a separate formula. A formula is a second rulebook that will drift from the first, which is the problem in 2.2 again. At 25 to 40 ms each, spread over a few background workers, the game shows the odds of 100 battles in about 3 seconds before you commit (10 seconds for a skirmish, both on a machine with 4 cores), then play one more for the actual result.

The same bot is also the free opponent that needs no API key (done).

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

As with 3.3, this is the design from before phase 3. The map, the armies and the ways to win have changed since.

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

The coalition has 52 regiments against 29, but on turn 1 the French are together and their enemies are not. By the table in 2.5, 13 French regiments should beat Zieten's 8 alone far more often than not (the crude bot managed 87%). Against two joined Prussian corps the odds collapse. That is the operation in one sentence: win early, or lose.

**Victory**, checked at the end of turn 8 unless noted:

| Result | Condition |
| :--- | :--- |
| French decisive | Hold Brussels while in supply. Ends the game at once. |
| French minor | Either the Anglo-Allied or the Prussian army is below 40% of its starting men. |
| Coalition decisive | The French army is below 40%, or the coalition holds Charleroi. Ends the game at once. |
| Coalition minor | None of the above. |

None of this had been played or simulated as a whole when it was written.

### 3.7 Code layout

```text
src/game/       rules only: no React, no Date.now, no Math.random
  commands.ts   the single rules path (done)
  battle.ts     createBattle(setup), getResult(state) (done)
  describe.ts   ways to win and terrain in words, for people and LLMs (done)
  rng.ts        seeded random numbers (done)
  match.ts      who commands each side, and API keys (done)
  bot.ts        rule-based player (done)
  resolve.ts    auto-resolve and odds (done)
src/scenarios/  one file per scenario (done)
src/campaign/   (done)
  hundredDays.ts  the map, the armies and the ways to win
  rules.ts      every rule and number of the campaign
  field.ts      the battlefield of each region
  commands.ts   the single way to give orders; saving and loading
  bot.ts        the computer's commander
  terminal.ts   the text game, played with scripts/campaign.ts
src/ai/         generated briefings (done); LLM runner shared by battle and campaign
src/ui/         menu, battle screen, campaign screen
src/three/      mostly unchanged; map limits from 2.10 lifted later
```

## 4. Phases

Sizes are relative. Each phase ends with something you can check.

| Phase | Work | Size | Done when |
| :--- | :--- | :---: | :--- |
| **0. Foundations** (done) | One rules path for mouse, CLI and LLM. Seeded randomness. Human / LLM setting per side. API keys out of `GameState`. Add tests. Fix 2.2 and make the docs match the code. | M | Every row in 2.2 has a test. The same seed and orders give the same battle. Skirmish looks and plays as before, apart from the fixes. |
| **1. Scenarios** (done) | `BattleSetup` / `BattleResult`, objectives, turn limits, the 40% break point, `withdraw`, scenario menu, generated LLM briefings that include terrain and hide the enemy's monologue. Settle entrenchment (2.5) and the box formation (section 6). Three scenarios: a meeting engagement, a village defence, a rearguard action. | M | All three can be played by a human or an LLM on either side. |
| **2. Bot and auto-resolve** (done) | A competent bot, headless runner, odds preview, balance report. | M | You can play against the bot with no API key. Swapping sides on a symmetrical map changes the win rate by less than 10 points. |
| **3. Campaign rules, no graphics** (done) | Regions, movement, supply, battle hand-off, casualties, victory, save/load. Played by text commands. | L | Bots finish 100 full operations without errors. |
| **4. Campaign screen** (built, not yet tried by a new player) | 2D tile map, formation panel, battle prompt (fight / auto / withdraw), results, save slots. | L | A new player finishes the Hundred Days without using the CLI. |
| **5. LLM high command** | Campaign briefing and commands, run logs, side-swapped matches, cost cap. | M | Two models finish an operation, and the log can replay it. |
| **6. Depth** | Fog of war, regiment experience and battle honours, rivers between armies in 3D, a second operation. | L | Decided after playing phase 4. |

**Checkpoint after phase 3, before any UI work.** Using the simulated campaigns, ask:

- Does the winner of the first battle win more than about 75% of campaigns? Then losses snowball and the later turns are pointless.
- Do most campaigns end on the last turn with little fighting? Then defence is still too strong (2.5).
- Does one opening move win nearly always? Then the map has no real decision in it.

Fix these while the campaign is still a text program. They cost far more to fix under a finished interface.

The answers are in "Phase 3 in detail": no, no and no, but only as far as bots can tell.

### Phase 0 in detail (done)

One commit each. The game stayed playable after every step.

1. Added a test runner (Vitest) and tests that recorded how the rules behaved, known bugs included.
2. Moved `applyCommands` and `processEndTurn` out of `src/App.tsx` into `src/game/commands.ts`. Checked with 60,000 random commands that behaviour did not change.
3. Fixed the rows in 2.2, each with its test.
4. Sent mouse clicks and buttons through the same commands, and deleted the duplicate mouse versions. Diagonal steps follow the CLI rule, the one change mouse players will feel.
5. Replaced `Math.random` and `Date.now` in the rules with a seeded generator stored in the game state. Tests replay whole battles, also after saving and loading.
6. Replaced the *manual / ai* switch with a setting per side, and moved API keys out of `GameState`.
7. Corrected `RULES.md`, `commands.md` and the LLM instructions. A test checks the tables in `RULES.md` against the code.

Steps 3 and 4 were planned the other way round. Swapped, no version of the game had a mouse that could not win by annihilation.

Bugs found and fixed on the way: a reset did not stop an AI turn in progress, which then overwrote the new battle. An AI that wrote a comment after `end` went on to give orders for the other side. The unit panel showed entrenchment as +6 instead of +60.

Not tested: a real API key. The AI modes were checked against a stand-in for the Gemini server.

### Phase 1 in detail (done)

1. Entrenchment went from 60% to 45%. A box formation now stops hussars: they do a quarter of their damage and take full return fire, and in exchange the box fires at half strength.
2. Battles start from a setup and report a result. New: several objectives, an attacker and a defender, turn limits, the 40% break point, `withdraw`, and named reserves. 90 random skirmishes (52,000 commands) played exactly as before.
3. Three scenarios, balanced with throwaway bots. Player 1 won 56% of the Two Farms, 53% of the Village and 46% of the Rearguard, over 600 battles each.
4. The AI briefing is generated from the battle, with terrain and without the enemy's thoughts.
5. Menu, briefing, status strip, reserves, result screen, and a view that turns to each army's front.

Checked in the browser: all three scenarios played to the end with a human as player 1, with a human as player 2, and AI against AI. The AI was a stand-in for the Gemini server that reads its prompt and answers with orders. **No real LLM has played a scenario yet**, and no person has played one through.

The balance in point 3 did not survive phase 2, because it came from weaker bots.

### Phase 2 in detail (done)

1. **The bot** (`src/game/bot.ts`) takes its regiments one at a time. For each it weighs every tile in reach: damage done, damage likely to be taken in return, and the value of the ground. It gives the same text commands as everyone else, and in testing none of its orders was refused. Against the best phase 1 bot, taking each side in turn, it won 80% on the Two Farms, 62% in the Rearguard, 57% in the Village (400 battles each) and 93% in the skirmish (120).
2. **Auto-resolve and odds** play the real battle with two bots. Watching a resolved battle ends exactly as it was resolved.
3. **A rule changed.** In the Two Farms, time used to favour whoever owned more farms at the very end. Player 2 moves last and could simply walk onto a farm with nobody left to answer. Between capable players that was worth a swing of about 40 points. Now every farm owned at the end of your own turn is worth a point, each turn.
4. **Forces changed.** The bot wins and loses different battles from the phase 1 bots, so the British got one more line regiment in the Village and one more light regiment in the Rearguard. The last reserves in the Two Farms arrive a turn earlier.
5. **The balance report** is [BALANCE.md](BALANCE.md), written by `npm run balance`. Swapping sides on the Two Farms changes the win rate by 3 points, give or take 6, so the goal of less than 10 is met.

What to keep in mind:

- *The balance is fragile.* Moving both armies in the Two Farms forward or back by one row gives the first player 80 to 87%.
- *The balance is the bot's.* It has been measured against itself only. No person and no real LLM has played it yet.
- *The bot looks one move ahead.* In the battle I followed move by move, it attacked the village in a column instead of going around it. A good player should beat it.

### Phase 3 in detail (done)

The Hundred Days can be played in the terminal with `npm run campaign`, by a person or by the computer on either side. Battles can be fought move by move or resolved.

**Done when: bots finish 100 full operations without errors.** They finished 880 for the last report, with no order refused.

**The checkpoint.** `npm run operations` answers the three questions above, and adds a fourth. The full numbers are in [OPERATION_REPORT.md](OPERATION_REPORT.md).

| Question | Goal | Found in phase 3 | Since the merge |
| :--- | :--- | :--- | :--- |
| Does the winner of the first battle win the operation? | at most 75% | 59%, give or take 5 | 64% |
| Does it last to the end with no battle in the second half? | less than 50% | 17% | 25% |
| Does one opening nearly always win? The best of 6 forced on the French: | at most 75% | 56%, give or take 11 | 49% |
| Can both sides win? The French win: | 40 to 60% | 43%, give or take 5 | 41% |

**What changed from 3.3 and 3.6, and why**

| Change | Because |
| :--- | :--- |
| Thuin and Beaumont were added, and the French depot moved to Beaumont. | From Charleroi alone there was one sensible way north. |
| Forces are nearly even in men (28,350 to 26,650, and 27,650 since the merge with `main`). 1815 was almost 2 to 1. | With the real proportions the French hardly ever won. The game has no quality of troops, so newly raised units have half their men. |
| Roads and regions count regiments, not corps. | Corps differ too much in size. |
| Stragglers replaced fatigue. | A forced march, a retreat or a lack of supply now has one price, in men who come back if they rest. |
| Pursuit takes prisoners, and falling back costs stragglers. The winner of a battle gets 60% of his losses back, the loser 20%. | Without it, throwing 900 men at 6,000 was a good trade. |
| Only corps of one army fight together. | Otherwise the Coalition is one big army, and beating it in parts is impossible. |
| A broken army leaves the campaign, but breaking one is not a victory. | As a victory it gave the French a safe way to win in three turns, and the rest was dead time. |
| Holding Mont-Saint-Jean at the end is a minor French victory. | The French need something to fight for when Brussels is out of reach. |
| Corps that are surprised wake up when the enemy is one march away by road. | Everybody to Quatre Bras on the first turn won 92%. |
| A corps has to rest for a turn after a forced march. | The French walked into Brussels on 16 June without a battle. |

**What to keep in mind**

- *The balance is the bot's, even more than in phase 2.* One corrected mistake in the bot took the strongest French opening from 88% to 42%, without any change to the rules. A person who plays better than the bot may find a very different campaign.
- *The first turn hardly matters.* Bots that sat still for the first turn won as often as those that marched (58% and 53%). Hurry sets in later: 40% after two idle turns, 22% after three, 2% after four (45 operations each, so give or take 15). The French reserves only arrive on turn 2, which is part of the reason.
- *No person has reported playing an operation from start to finish.* That should have happened before phase 4 put an interface on this version. It did not.
- *The bot looks one enemy turn ahead.* It has no plan for the whole campaign, and it nearly always opens at Ligny.

### Phase 4 in detail (built)

The Hundred Days can be played from the main menu, against the computer, on either side.

1. **The map is made of tiles, like the battlefield.** Each of the 13 regions is a patch of about 60 tiles with its town, roads, woods and hills. Corps still march from region to region. Marching from tile to tile would need new rules for movement, supply, support and surprise, a new bot, and all the balancing of phase 3 again. The tiles are drawn from the regions and links (`src/campaign/chart.ts`), so a second operation gets its map for free. Tests check that every road runs only through the two regions it joins, and that no two roads touch.
2. **The screen can only offer what the rules allow.** It asks the rules about every possible order (`src/campaign/choices.ts`), and gives its orders as the same text as the terminal game.
3. **Orders without a price happen at once and can be taken back.** Forced marches, tracks and attacks are shown first, with their price or their chances.
4. **The computer's moves are worked out at once and then shown one by one.** Skipping them, or closing the page, changes nothing.
5. **Battles are fought on the existing battlefield,** in 2D or 3D. They can be left and continued later. A result can only be undone by loading an earlier save.
6. **Saves:** one that the game writes after every order, and three for the player, in the browser.

Checked in a browser: nine whole operations played with clicks only, by a script that chooses at random, on both sides and on a desktop and a phone screen. No order it was offered was refused, and the page had no errors. The script never won, which says nothing about the balance: it plays badly.

**What to keep in mind**

- *"Done when" is not shown yet.* A script that knows every button is not a new player. Somebody who has never seen the game has to finish an operation without help.
- *A battle is much harder to read than the campaign.* The battle screen was built for people who know the command line. Since the merge with `main` it fits on a phone, but whoever starts with the operation still meets it unprepared. Auto-resolve is the way around it for now.
- *The estimate of an attack is the bot's own formula.* It looks at men and types of troops, not at the ground.
- *Two people cannot play against each other yet,* and LLM generals can only take over a single battle. Phase 5 is about the second.

### The merge with `main` (done)

While phases 0 to 4 were built, `main` got a visual overhaul, phone layout, records, portraits, more AI providers, and new rules of battle. **Decided: `main` sets the rules of battle, this branch the structure.**

| Taken from `main` | Kept from the campaign branch |
| :--- | :--- |
| Entrenching gives +60%, holds a regiment in place, and costs 1 MP to leave | Battles made from a seed: the same orders give the same battle |
| The bayonet charge, which ignores earthworks | `applyCommands` as the only way to the rules |
| A flank is everything outside the 90° front cone, not only the rear | Mirrored maps, and more supply for whoever moves second |
| Squares stop all cavalry and suffer double from cannon | Scenarios, break points, reserves, `withdraw` |
| Prices of 300 to 600 | The built-in general, auto-resolve and odds |
| British red and French blue, and everything to do with looks | The operation |

`main` kept rules, screens and AI calls in one file. They are separate now: `src/ui/battle/` for the screen, `src/ai/turn.ts` for the turn of an AI general, `src/game/` for the rules.

**What the new rules did to the balance**

1. *The bot had to learn them.* It charges, leaves its earthworks when that pays, and no longer keeps attackers close together, which only cost time. Over 40 battles from each side it beats the bot from before the merge in 94% of them: all skirmishes, 99% on the Two Farms, 88% in the Village and 90% in the Rearguard.
2. *Three battles needed other forces.* The Two Farms start two rows closer together. The British have one gun less in the Village and one line regiment less in the Rearguard. All four battles are now between 46% and 54% ([BALANCE.md](BALANCE.md)).
3. *The odds before a campaign battle were too hopeful.* Where the old formula said 71%, the attacker won 55%. It was fitted again to 2,400 battles.
4. *The French Guard got one more regiment.* With honest odds the computer attacks less, which suits the side that only has to hold out: the French won 35% of the operations. A bolder French bot did not help, a regiment did. Now they win 41%, give or take 5, about as often as before the merge. All four questions of phase 3 still have a good answer ([OPERATION_REPORT.md](OPERATION_REPORT.md)), but this one only just.

**What to keep in mind**

- *The balance is even more fragile than before.* In the Two Farms, one row more or less between the armies moves the result by about 20 points.
- *Guns and cavalry are poor buys for the bot.* If it spends all its supply on cannon instead of line infantry it wins 8% of its skirmishes, on hussars 16%, on light infantry 29% (80 battles each). That may say as much about the bot as about the prices.
- *The bot hardly ever forms a square.* Forbidding it to do so made it win 48% instead of 50%, which is within chance.
- *The four armies of the skirmish are not equal.* They cost about the same, but between two bots combined arms beats each of the others in about 9 of 10 battles (60 battles for each pair and side). [BALANCE.md](BALANCE.md) only covers combined arms against itself.
- *The Prussians wear British red,* because there is no Prussian uniform yet.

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
| Setting | The Hundred Days, since phase 3. The map, the armies and the goals are one file, so a second operation does not need new rules. |
| Regions or tiles on the campaign map? | **Decided: both.** Tiles to look at, regions to march through (phase 4 in detail). |
| Human players or LLM research first? | Assumed: human players. If research matters more, swap phases 4 and 5. |
| Which rules are right where docs and code disagree? | Assumed: the code. The docs now say what the code does. |
| Entrenchment: keep 60% or lower it to 45%? | **60%, since the merge with `main`**, and it holds a regiment in place. It was 45% in phases 1 to 4. |
| Whose rules of battle after the merge? | **Decided: those of `main`** (section 4, "The merge"). |
| Should a square stop cavalry? | **Yes, since phase 1**, at the price of half its firepower. Since the merge also chasseurs, and cannon do it double damage. |
| Random skirmish maps | **Decided: mirrored** (2.3). |
| Should Player 2 start a skirmish with more supply? | **Decided: yes**, 200 instead of 100 at the new prices. That makes it even (2.3). |
| The 95% defence cap | Kept. It still stops shot, but a bayonet charge ignores the earthworks (2.5). |
| The four armies of the skirmish | Open. Combined arms is far stronger, at least for the bot (section 4, "The merge"). More starting supply for the others would be the simplest answer. |
| Uniform colours | **Decided: British red, French blue**, from `main`. Open: a uniform for the Prussians. |

The rule conflicts were these. Box formation was one more: it was documented as a massive defence against cavalry, but in code it only cancels the rear-attack bonus, and a frontal hussar charge does the same damage either way (about 123). Phase 1 changed the code to match the idea, because a square that does not stop cavalry is a strange thing in this period.

| Rule | Docs said (`RULES.md`) | Code does |
| :--- | :--- | :--- |
| Base supply per turn | 100 | 50 |
| Entrench | +20% | +60% |
| Forest | 2 MP, +20% | 1 MP, +50% |
| Buildings | 2 MP, +30% | 1 MP, +40% (infantry only) |
| Mountain | 3 MP, +40% | 2 MP, +30% |
| Cannon range | 5 | 8 |
| Hussar MP | 5 | 6 |
| Flanking bonus | Side or rear (`commands.md`) | Rear only. Side or rear since the merge |

## Notes on sources

The WARNO description (persistent losses, action points, objectives with a time limit, auto-resolve) comes from reviews and community guides, not official documentation: [Matchstick Eyes review](https://www.matchstickeyes.com/series/warno/), [Steam guide](https://steamcommunity.com/sharedfiles/filedetails/?id=2727549821), [Steel Division wiki on Army General](https://steeldivision.fandom.com/wiki/Army_General). None of the numbers in this plan are copied from it.

Corps strengths come from Wikipedia: [order of battle](https://en.wikipedia.org/wiki/Waterloo_campaign_order_of_battle) and [Waterloo campaign](https://en.wikipedia.org/wiki/Waterloo_campaign). The two pages disagree on several corps by up to about 5,000 men, and I found no total for the Imperial Guard, so its size in 3.6 is my estimate. The sizes in the game are not historical at all: they were set to make the operation even (see "Phase 3 in detail"). Starting regions are simplified for play.
