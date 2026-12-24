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

**Swap the generals** in the window that opens gives you the other side. While a machine moves you can watch, select regiments to inspect them and use the information commands (`ls`, `status` and so on), but your orders wait until your turn. **Players** in the header can hand either side to a human, the computer or an AI in the middle of a battle.

Facing a human, an AI general is held to account for every regiment: each reply shows it a roll call of the regiments it has not used yet (`ls idle`), and its `end` is refused while any remain unless it orders them to `hold`, up to its fifth and last reply. AI vs AI keeps the generals unassisted, so model comparisons stay clean.

AI generals need your own API key, see [AI Generals](#ai-generals). It is kept in memory only: it is not saved, and it is not part of the battle state or the logs.

The briefing shows the odds: how the battle would go between two computer generals. **Auto-Resolve** lets them fight it to the end from where it stands, by the normal rules, and **Watch It** then shows that same battle move by move. Open **Briefing** during a battle to do this halfway.

## Rules
The rules are in [RULES.md](RULES.md) and the commands in [commands.md](commands.md). What the AI generals are told is in [public/llm_instruction.md](public/llm_instruction.md). The plan for the campaign is in [docs/CAMPAIGN_PLAN.md](docs/CAMPAIGN_PLAN.md).

# Commanders, Armies and Records
**Commanders.** In a single battle, each army is led by a named general: General Wellington and Emperor Napoléon unless you choose otherwise. In the menu, type any name for each army's commander, or roll another marshal or general of the period (Picton, Hill, Uxbridge… for the British; Ney, Davout, Soult, Murat… for the French). Names are kept in this browser and appear in the turn banner, the header, the AI's dispatches, the battle report and the records. When an AI general's turn begins, the banner shows the commander's portrait and names its model with its provider's logo, e.g. *Marshal Ney is thinking with Claude Sonnet 5.5*. The sixteen historical commanders have portraits, cropped from public-domain paintings on Wikimedia Commons (Lawrence's Wellington, David's Napoléon, Gérard's Ney and Murat, and others; credits in `src/assets/portraits/README.md`); a name you type yourself is drawn as an officer's silhouette in the army's colours.

**Your own generals.** Tap a commander's portrait in the menu to give them a picture of your choosing, a painting or a photo: pick or drop the file, drag it and zoom to frame the head and shoulders in the circle, and save. The portrait is kept in this browser under the general's name (up to 24 of them, as 256×256 JPEGs), and appears everywhere the general does: the turn banner, the dispatch bubble, the *Players* window and the battle report. It replaces the game's portrait for a historical commander until you remove it, and generals you made are offered again in the name list for their army. Pictures never leave the browser.

**Armies.** In a skirmish, player 1 chooses to command the British or the French, and player 2 takes the other. Below each commander, choose the army they field. All four cost about the same at reinforcement prices (5,040 to 5,160 supply), but they play differently, and they are not equally strong: between two computer generals, combined arms beats each of the others in about 9 of 10 skirmishes. A clever player may get more out of them. For a fair fight, let both sides field the same army.

| Army | Order of battle | Plays as |
| :--- | :--- | :--- |
| Combined arms | 6 line · 2 light · 2 guns · 2 hussars · 1 chasseur (13 regiments, 8,700 men) | The standard army, deployed as before |
| Cavalry corps | 4 line · 1 light · 1 gun · 4 hussars · 2 chasseurs (12, 7,150) | Swift flanking: the horse rides round the flanks for guns, skirmishers and exposed lines |
| Light division | 4 line · 5 light · 1 gun · 1 hussar · 2 chasseurs (13, 8,350) | A skirmishing battle from woods and villages, out of reach of line musketry |
| Grand battery | 5 line · 2 light · 4 guns · 1 hussar (12, 7,200) | Attrition: guns break the enemy as it crosses the killing ground before an entrenched line |

An AI general gets a short briefing on how to fight with its army, and a note on how to answer the enemy's. When both sides field combined arms nothing is added, so standard games keep the standard prompts and comparisons between models stay valid. The choice is kept per army in this browser, like the commander; a rematch keeps each side's army, and the report and the records name them.

Each AI dispatch appears as a speech bubble from its general over the top right of the map, beside the HUD: three lines at first, **Read full dispatch** for the rest. **−** minimises it to a tab (remembered, with a dot when a new dispatch arrives) and **×** closes it until the next one. The last dispatch stays up during your turn so you can read it; every dispatch is kept under *Dispatches* in the HUD.

AI generals play **in character**: each knows its own name and its opponent's, and writes its dispatches in the voice of its army, a French marshal with the odd *Mon Dieu !* or *En avant !*, a British general with a dry *Steady, lads!*. The persona only colours the dispatches; orders are the same commands. Each general has an *In character* switch in the *Players* window; turn it off to send the neutral prompts, for example when comparing models. The Claude and Gemini logos come from [Simple Icons](https://simpleicons.org), and the OpenAI, OpenRouter and model makers' logos from [Lobe Icons](https://github.com/lobehub/lobe-icons) (see `src/assets/providers/`).

**On a phone or tablet.** On a narrow screen, or a phone held sideways, the header shrinks to one line (view, briefing, players and leaving move into its ⋮ menu). The Intel and HUD panels slide over the map from a command bar at the bottom, which also carries the selected regiment's orders (turn, entrench, square, palisade) and End Turn. In 3D, drag to pan, pinch to zoom, twist with two fingers to rotate, and double-tap to focus.

**Map codes.** The battlefield of a skirmish comes from a map code such as `K7QM2X`, shown in the menu with a preview, and in the HUD during the battle. The same code always gives the same map, so you can replay it, share it, or compare generals on it. The dice are new each time. Leave the code as it is for a new random map, roll another with **New map**, or type one in.

**Battle statistics.** The *Casualties* panel shows each army's regiments and men standing and lost as the battle goes on. When a battle ends, a report shows:
- who won and how;
- each side's general, regiments and men standing and lost, reinforcements raised, attacks (and bayonet charges), supply earned, turns holding the objectives, and orders the game rejected;
- a chart of each army's strength turn by turn, with a table view;
- the earlier battles on the same ground.

From the report you can export it all as JSON (with the generals' dispatches), or start a rematch on the same ground. **Rematch, swap sides** lets each general take the other's place. In a skirmish it keeps its own army and moves second instead of first, or the other way round; in a scenario it commands the other army. That is the fair way to compare two generals. Finished battles are kept in this browser, except those of an operation, those that were auto-resolved, and those in which somebody else took command halfway.

**Records and leaderboard.** *Records & leaderboard* in the menu (or *Leaderboard* in a battle report) opens every finished battle kept in this browser, filtered by who fought and by rules version. It has three tabs:
- **Leaderboard**: each general (an AI model at a thinking level, the built-in computer, or you) with an Elo rating (everyone starts at 1500), won–lost–drawn, swapped-side maps (won from both ends, or split one each), win rates as Player 1 and as Player 2, men lost and killed per battle, and turns to win. Battles with the same general on both sides, including human against human, are not ranked. It also shows how often Player 1, who moves first, wins.
- **Head to head**: each pair of generals' score and swapped-side maps.
- **History**: every battle, with a button to fight on its ground again or delete it.

Records only compare battles fought under the current rules (`RULES_VERSION` in `src/game/engine.ts`, bumped whenever combat, economy or AI rules change); switch to *All rules* to include older ones. Nothing leaves your browser: **Export** saves the records as JSON, **Import** merges a file from another browser (battles already present are skipped), and **Clear all** deletes them.

**Pause** in the header stops the computer and the AI generals once the current turn ends. If an AI general's turn fails, for example because of a missing key, an API error or a rate limit, the battle waits for you: **Retry** runs it again from where it stopped, and so does applying new settings in *Players*.

# AI Generals
In the *Players* window, each AI general runs on **Gemini** (Google), **Claude** (Anthropic), **GPT** (OpenAI), or one of many models on **OpenRouter**, so you can pit any of them against another:

| Provider | Models | Key |
| :--- | :--- | :--- |
| Gemini | Gemini 3.8 Flash (`gemini-3.8-flash`) | [Google AI Studio](https://aistudio.google.com), or Vertex AI |
| Claude | Claude Sonnet 5.5 (`claude-sonnet-5-5`, default), Claude Opus 5.5 (strongest), Claude Haiku 5.5 (fastest and cheapest) | [Claude Platform](https://platform.claude.com) |
| OpenAI | GPT-6.1 Sol (`gpt-6.1-sol`, default), GPT-6 Astra (strongest), GPT-6 Luna (fastest and cheapest) | [OpenAI Platform](https://platform.openai.com) |
| OpenRouter | GLM 5.3 (`z-ai/glm-5.3`, default), Llama 4 Maverick, Muse Spark 1.3, Gemma 4 31B, DeepSeek V4 Pro, Qwen3.8 Max, Kimi K3, Mistral Large 4, gpt-oss-120b, Nemotron 3 Ultra, Grok 4.7, MiniMax M3, or any other model by its OpenRouter ID | [OpenRouter](https://openrouter.ai/keys) |

Each player also picks a thinking level: Low, Medium (the default) or High. It is sent as Gemini's thinking level, which Gemini 3.8 Flash requires, as Claude's effort, or as the reasoning effort of GPT and OpenRouter models. Higher levels plan more carefully, but turns take longer and cost more. Some OpenRouter models take only some levels (GLM 5.3 offers Low and High), and the menu shows just those; Gemma 4 and MiniMax M3 reason with no levels to choose, and Llama 4 Maverick does not reason.

Requests go straight from the browser to Google, Anthropic, OpenAI or OpenRouter, using the player's own key. Because the key sits in the browser, use a dedicated key with a spending limit. On Claude, the game caches the instructions and the turn so far between a turn's requests. If Claude Sonnet 5.5 or Opus 5.5 declines a request, Anthropic's server-side fallback tries another model in the same call. A general whose request is still declined ends its turn, and the battle log says why.

GPT generals use OpenAI's Responses API with nothing stored at OpenAI (`store: false`): the game resends the turn so far with the model's encrypted reasoning, so each reply in a turn builds on the reasoning before it, as Claude's does. OpenRouter generals use its Chat Completions API and pass back the reasoning blocks the model returns. The OpenRouter list is a selection of capable models from several makers, most with open weights; pick *Another OpenRouter model…* to type any ID from [openrouter.ai/models](https://openrouter.ai/models), such as a `:free` variant. Smaller models may struggle to give valid orders. In the banner, the records and the leaderboard, an OpenRouter general shows its maker's logo (Meta, Z.ai, Gemma…) rather than OpenRouter's. Which providers serve a model, and what they do with your prompts, follows your OpenRouter account settings.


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

The rules live in `src/game/`, without any React, clock or unseeded randomness. The mouse, the command line, the computer and the AI generals all go through `applyCommands` in `src/game/commands.ts`. `src/ui/battle/useBattle.ts` runs a battle on the screen, and `src/ai/turn.ts` a turn of an AI general. Every battle is made from a seed, so the same seed and the same orders always give the same battle.

A scenario is one file in `src/scenarios/`: a map drawn as text, two armies and the terms of the battle. Add it to the list in `src/scenarios/index.ts` and it appears in the menu. The briefing for people and for the AI generals is written from those terms (`src/game/describe.ts`), and `scenarios.test.ts` checks that the map and the armies are playable. Then run `npm run balance`: one regiment more or less can decide a battle before it starts. The last results are in [docs/BALANCE.md](docs/BALANCE.md).

The campaign lives in `src/campaign/`, and its only way into a battle is a `BattleSetup` and out of it a `BattleResult`. `hundredDays.ts` is the map and the armies, `rules.ts` the rules with every number in one place, `commands.ts` the text orders, and `bot.ts` the computer's commander. `play.ts` lets one person play against that commander, `choices.ts` says what he can order, and `chart.ts` draws the regions and roads as tiles. The terminal game and the screen (`src/ui/campaign/`) both play through these. After a change to any of them, run `npm run operations`: it checks that bots can still finish the operation, and whether both sides can win it.

# 3D Battlefield
The battle now plays out on a fully 3D field (toggle **3D / 2D** in the header; 3D is the default). It is a view over the exact same engine: rules, the CLI and the AI generals are unchanged, and everything is generated procedurally in code with no model, texture or audio files.

**The map.** The 20×20 tile map becomes a continuous landscape with rolling hills, wooded copses, villages with churches and garden walls, a river that winds across the field (stone bridges wherever the road crosses it), and dirt roads lined with poplars beyond the battlefield. In a skirmish, each army's headquarters (a manor, tents, an artillery park and horse lines) sits behind its command centre. Supply depots have wagons and crates and fly their owner's banner. The braziers around the objectives are lit one by one as a side comes closer to winning by holding them.

**The regiments.** Napoleonic miniatures, about half a unit tall, in period uniforms. British regiments wear red coats, with rifle-green Rifles and blue Royal Artillery and hussars. French regiments wear imperial blue, with chamois-collared voltigeurs and green hussars and chasseurs à cheval. Team colours across the 2D and 3D views follow the army: British red, French blue. The Prussians of the campaign have no uniform of their own yet and fight in British red.
- Line infantry stand in three ranks with their colours (painted with each regiment's own `standardColor`), an officer and a drummer.
- Light infantry deploy in a loose skirmish chain.
- Gunners crew their field pieces.
- Hussars ride in busbies and pelisses, chasseurs carry carbines, and each squadron has a guidon.

The number of figures tracks each regiment's strength. Shakos, crossbelts, lapels, packs and saddlery are modelled, and wool, leather, walnut, brass, steel and horsehide each have their own surface. Faces are left plain on purpose, since the men are seen from afar. Figures switch to simpler models with distance; zoom right in to inspect a regiment.

**The animations.**
- Line infantry march in column and deploy back into line, and they form a two-rank hollow square in box formation.
- Men and horses are jointed: soldiers march, make ready, present, prime, ram and shoulder arms, and horses walk and gallop.
- Line volleys ripple down the ranks. Each musket flashes at the pan and the muzzle, and the smoke is lit by the sun and by the flashes, rolls out, drifts and frays. The target returns fire.
- Cannon recoil, and the round shot arcs, grazes and bounces through its target. The crew stop their ears as it fires, then heave the gun back into line, sponge and ram.
- Hussars charge in with sabres raised and cut left and right. Their blades leave a gleam in the air and strike sparks. Then they wheel back.
- Cavalry riding through a gap in an enemy line draw a volley from the regiments either side, which wheel to fire into the gap as the riders pass.
- Line infantry engaging an adjacent enemy level their bayonets and charge to the drum behind their officer; the defenders brace to meet them, and both sides' losses fall at the clash.
- Men fall when the shot lands and stay on the field. Regiments that are wiped out drop their colours with a "ROUTED" marker.
- Entrenching throws up earthworks, cannon erect palisades, units wade through fords, and fresh regiments march out of the command centre, or in from the edge of the map.
- Flags, trees and grass move in the wind, and the water flows.
- Sound is synthesised with WebAudio, with a field reverb, and distant fire is muffled by distance. It covers:
  - gritty, crackling musket volleys and ragged skirmish fire
  - cannon, and round shot landing
  - boots marching behind the drum, and the Rifles' bugle-horn
  - galloping squadrons and gun teams rumbling into place
  - sabres whistling and clashing in a charge, and a bayonet charge going in with a cheer
  - bugle calls when the capture point or a depot changes hands, a flare-up as each capture-point brazier is lit, and a victory fanfare

**Playing in 3D.** Hovering a tile shows its terrain, MP cost and defence, plus a march path or an "engage" hint. The selected regiment's march range, dangerous gaps in the enemy line, firing arc and attackable targets are painted on the ground. Clicking a distant reachable tile marches there using the same `mv` command the CLI and the AI use. With two people, or two AI generals, the camera swings round behind the army whose turn it is; against a machine it stays on your side. The **Follow** camera (on while a machine moves) flies to the action, and a minimap shows where you are looking.

| Input | Action |
| :--- | :--- |
| Click | Select / move / attack (a click on a unit label selects it too) |
| Drag · Right-drag · Wheel | Pan · Rotate · Zoom |
| WASD / arrows · Q / E | Pan · Rotate |
| Double-click / `F` | Focus a tile / the selected regiment |
| `Home` | Overview of the whole field |

**Picture quality.** The **High / Low** button switches shadows, bloom, colour grading and full resolution on or off. On *High*, a machine that cannot keep up gives things up by itself, one step at a time: first sharpness, then the glow, then shadows and detail. Pressing the button starts again from the top.

The 3D code lives in `src/three/`, and three.js is code-split so the 2D view stays light. The folders are:
- `world/`: the landscape, water, sky and scenery.
- `materials/`: the surfaces of cloth, leather, metal, hide, stone, turf and water, painted in code.
- `models/`: procedural soldiers, horses, guns, flags, trees and buildings.
- `units/`: formations, the jointed rig and its poses, and per-figure animation.
- `scene/`: the renderer, camera, effects, bloom and grading, audio and overlays.

# Deploy to Google Cloud (Cloud Run)
Regiments is a static single-page app, so it deploys as a small nginx container on [Cloud Run](https://cloud.google.com/run). Cloud Run scales to zero, so you only pay while someone is playing. The repo includes:
- `Dockerfile`: builds the app with Node 22, then serves `dist/` with unprivileged nginx on Cloud Run's `$PORT`.
- `deploy/nginx.conf.template`: SPA fallback, gzip, long-lived caching for fingerprinted `/assets`, and no caching for `index.html`.
- `cloudbuild.yaml`: build → push to Artifact Registry → deploy to Cloud Run, for continuous deployment.

**API keys stay in the browser.** Players type their Gemini, Claude, OpenAI, OpenRouter and LangSmith keys into the *Players* window, and the deployed site never sees them. Don't put keys in a `.env` for the build: Vite inlines `define`d variables into the public JavaScript. `.dockerignore` keeps `.env*` files out of the image anyway.

### One-time setup
```bash
gcloud auth login
gcloud config set project YOUR_PROJECT_ID
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com
```

### Option A: deploy from your machine (one command)
```bash
gcloud run deploy regiments --source . --region us-central1 --allow-unauthenticated
```
Cloud Build builds the `Dockerfile` remotely, so you don't need Docker installed. The command prints the service URL when it finishes. Run it again to ship a new version.

### Option B: deploy automatically on every push to `main`
1. Create the image repository once:
   ```bash
   gcloud artifacts repositories create regiments --repository-format=docker --location=us-central1
   ```
2. Let Cloud Build deploy to Cloud Run. New projects build as the Compute Engine default service account; older projects use `PROJECT_NUMBER@cloudbuild.gserviceaccount.com` instead.
   ```bash
   PROJECT_ID=$(gcloud config get-value project)
   SA="$(gcloud projects describe $PROJECT_ID --format='value(projectNumber)')-compute@developer.gserviceaccount.com"
   for role in roles/run.admin roles/iam.serviceAccountUser roles/artifactregistry.writer; do
     gcloud projects add-iam-policy-binding $PROJECT_ID --member="serviceAccount:$SA" --role=$role
   done
   ```
3. In the console, open **Cloud Build → Triggers → Create trigger**:
   - Connect this GitHub repository.
   - Event: *Push to a branch*, branch `^main$`.
   - Configuration: *Cloud Build configuration file* `cloudbuild.yaml`.

You can also run the pipeline by hand with `gcloud builds submit --config cloudbuild.yaml`. To change the region, service name or repository name, pass `--substitutions=_REGION=europe-west1,_SERVICE=regiments,_REPOSITORY=regiments`.

### Test the container locally
```bash
docker build -t regiments .
docker run --rm -p 8080:8080 regiments   # open http://localhost:8080
```

> If `--allow-unauthenticated` fails with a policy error, your organisation restricts public services (Domain Restricted Sharing). Ask an org admin for an exception, or keep the service private and put it behind IAP.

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
