# Regiments | Turn Based Line-infantry Warfare
It's kinda mix of chess and Total War mechanics, you move your Regiments per turn, manage supply and capture points.
This game specifically made to be playable by Large-Language Model, my purpose is to study LLM tactical awareness and how LLM compete strategically to achieve desired objectives with resource in mind.


# How to Play
Play a whole operation, or a single battle.

## The operation
**The Hundred Days** is a short campaign against the computer: Napoleon against two armies, on a tile map of 13 regions, in 8 turns. Choose a side at the top of the menu. You march whole corps from region to region, and every battle on the way is fought by the normal rules: command it yourself, or let two computer generals fight it. Losses carry over.

The game saves itself after every order, also in the middle of a battle, and there are three more places to save. Saves stay in your browser. The same operation can be played as text with `npm run campaign`.

How to play it, and what it takes to win, is in [docs/OPERATION.md](docs/OPERATION.md).

## Single battles
Pick a battle in the menu:
- **Skirmish**: a random map that is the same for both sides, equal armies, and reinforcements for supply.
- **The Two Farms**: a meeting engagement. Two equal armies arrive piece by piece.
- **The Village**: the British storm a village that the French have fortified.
- **The Rearguard**: a small British force has to deny the French a bridge for 8 turns.

Then pick who fights it:
- **Two Players**: take turns at the same screen.
- **Player vs Computer**: you against the built-in general. It needs no API key.
- **Player vs AI**: you against an LLM general.
- **AI vs AI**: watch two LLM generals fight.

AI generals need your own Gemini API key. It is kept in memory only: it is not saved, and it is not part of the battle state or the logs. **Players** in the header can hand either side to a human, the computer or an AI in the middle of a battle.

The briefing shows the odds: how the battle would go between two computer generals. **Auto-Resolve** lets them fight it to the end from where it stands, by the normal rules, and **Watch It** then shows that same battle move by move. Open **Briefing** during a battle to do this halfway.

## Rules
The rules are in [RULES.md](RULES.md) and the commands in [commands.md](commands.md). What the AI generals are told is in [public/llm_instruction.md](public/llm_instruction.md). The plan for the campaign is in [docs/CAMPAIGN_PLAN.md](docs/CAMPAIGN_PLAN.md).

# Development
```bash
npm install
npm run dev     # http://localhost:3000
npm test        # rules, replay and documentation tests
npm run lint    # type check
npm run balance # lets the bot play every battle 1200 times, writes docs/BALANCE.md
npm run campaign   # the operation as a text game
npm run operations # lets bots play the operation 400 times, writes docs/OPERATION_REPORT.md
```

The rules live in `src/game/`, without any React, clock or unseeded randomness. The mouse, the command line, the computer and the AI generals all go through `applyCommands` in `src/game/commands.ts`. Every battle is made from a seed, so the same seed and the same orders always give the same battle.

A scenario is one file in `src/scenarios/`: a map drawn as text, two armies and the terms of the battle. Add it to the list in `src/scenarios/index.ts` and it appears in the menu. The briefing for people and for the AI generals is written from those terms (`src/game/describe.ts`), and `scenarios.test.ts` checks that the map and the armies are playable. Then run `npm run balance`: one regiment more or less can decide a battle before it starts. The last results are in [docs/BALANCE.md](docs/BALANCE.md).

The campaign lives in `src/campaign/`, and its only way into a battle is a `BattleSetup` and out of it a `BattleResult`. `hundredDays.ts` is the map and the armies, `rules.ts` the rules with every number in one place, `commands.ts` the text orders, and `bot.ts` the computer's commander. `play.ts` lets one person play against that commander, `choices.ts` says what he can order, and `chart.ts` draws the regions and roads as tiles. The terminal game and the screen (`src/ui/campaign/`) both play through these. After a change to any of them, run `npm run operations`: it checks that bots can still finish the operation, and whether both sides can win it.

# 3D Battlefield
The battle now plays out on a fully 3D field (toggle **3D / 2D** in the header; 3D is the default). It is a view over the exact same engine: rules, the CLI and the AI generals are unchanged, and everything is generated procedurally in code with no model, texture or audio files.

**The map.** The 20×20 tile map becomes a continuous landscape with rolling hills, wooded copses, villages with churches and garden walls, a river that winds across the field (stone bridges wherever the road crosses it), and dirt roads lined with poplars beyond the battlefield. In a skirmish, each army's headquarters (a manor, tents, an artillery park and horse lines) sits behind its command centre. Supply depots have wagons and crates and fly their owner's banner. The braziers around the objectives are lit one by one as a side comes closer to winning by holding them.

**The regiments.** Napoleonic miniatures, about half a unit tall:
- Line infantry stand in three ranks with their colours (painted with each regiment's own `standardColor`), an officer and a drummer.
- Light infantry deploy in a loose skirmish chain.
- Gunners crew their field pieces.
- Hussars ride in busbies and pelisses, chasseurs carry carbines, and each squadron has a guidon.

The number of figures tracks each regiment's strength.

**The animations.**
- Line infantry march in column and deploy back into line, and they form a two-rank hollow square in box formation.
- Line volleys ripple down the ranks with muzzle flashes and drifting powder smoke, and the target returns fire.
- Cannon recoil, and the round shot arcs, grazes and bounces through its target.
- Hussars charge in with sabres raised, clash, and wheel back.
- Men fall when the shot lands and stay on the field. Regiments that are wiped out drop their colours with a "ROUTED" marker.
- Entrenching throws up earthworks, cannon erect palisades, units wade through fords, and fresh regiments march out of the command centre, or in from the edge of the map.
- Flags, trees and grass move in the wind, and the water flows.
- Sound (volleys, cannon, hooves, sabres, drums, a bugle) is synthesised with WebAudio.

**Playing in 3D.** Hovering a tile shows its terrain, MP cost and defence, plus a march path or an "engage" hint. The selected regiment's march range, dangerous gaps in the enemy line, firing arc and attackable targets are painted on the ground. Clicking a distant reachable tile marches there using the same `mv` command the CLI and the AI use. The **Follow** camera (on by default when an AI plays either side) flies to the action, and a minimap shows where you are looking.

| Input | Action |
| :--- | :--- |
| Click | Select / move / attack (a click on a unit label selects it too) |
| Drag · Right-drag · Wheel | Pan · Rotate · Zoom |
| WASD / arrows · Q / E | Pan · Rotate |
| Double-click / `F` | Focus a tile / the selected regiment |
| `Home` | Overview of the whole field |

The 3D code lives in `src/three/`, and three.js is code-split so the 2D view stays light. The folders are:
- `world/`: the landscape, water, sky and scenery.
- `models/`: procedural soldiers, horses, guns, flags and buildings.
- `units/`: formations and per-figure animation.
- `scene/`: the renderer, camera, effects, audio and overlays.

# Starting Point
<img width="1470" height="677" alt="Screenshot 2026-03-26 at 10 48 48" src="https://github.com/user-attachments/assets/281a4ac0-ea71-4b05-8af7-d1a1dcf43990" />

# Langsmith Trace of AI Interaction
<img width="961" height="525" alt="Screenshot 2026-03-26 at 14 00 12" src="https://github.com/user-attachments/assets/32d2b873-1dbc-4654-926f-f351578a988f" />

# AI General Monologues
Watching the AI monologuing about art of war is quite fascinating, ...and frightening.
<img width="1465" height="674" alt="Screenshot 2026-03-27 at 09 57 07" src="https://github.com/user-attachments/assets/260b5634-7c28-40b8-8f6f-543504731729" />
<img width="1470" height="665" alt="Screenshot 2026-03-27 at 09 58 01" src="https://github.com/user-attachments/assets/5ac6f396-9a1e-459e-bd99-1c41d850f8b0" />


# Setting
![WhatsApp Image 2026-03-26 at 16 32 59](https://github.com/user-attachments/assets/eccab639-81ac-4a99-82ae-65ca923bd6d7)
