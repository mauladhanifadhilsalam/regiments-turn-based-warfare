# The Hundred Days: how to play the operation

An operation is a short campaign on a map of regions. You move whole corps from region to region, and where two armies meet, a normal battle of Regiments is fought. Losses carry over: a corps that is beaten on 16 June is still beaten on 18 June.

It is a text game for now. The map on the screen comes later (phase 4 of the [plan](CAMPAIGN_PLAN.md)).

```bash
npm run campaign                        # command the French
npm run campaign -- --side coalition    # command the Coalition
npm run campaign -- --seed 7            # the same operation every time
npm run campaign -- --watch             # let the computer play both sides
```

## The situation

15 June 1815, morning. Napoleon has crossed the border with one army, and two enemy armies are spread out in front of him. Together they are stronger than he is. One at a time, they are not.

```
              Brussels*
             /    |    \
          Hal     |      Wavre
           |      |     .   |
           |  Mont-Saint-Jean
           |   /     |      |
         Nivelles  Genappe  |
          :    \     |      Gembloux
          :     Quatre Bras   |   \
          :    /     |    \   |    \
          Thuin      |     Ligny -- Namur*
            |  \     |    /
            |   Charleroi
            |   /
           Beaumont*              * depot   . : track
```

The operation lasts 8 turns, two a day. The French move first.

| | The French | The Coalition |
| :--- | :--- | :--- |
| **Decisive victory** | Hold Brussels, in supply, through the enemy's next turn. Or break both enemy armies. | Hold Beaumont, in supply, through the enemy's next turn. Or break the French army. |
| **Minor victory**, on the evening of 18 June | Hold Mont-Saint-Jean, in supply. | Anything else. |

An army is **broken** once it has lost 35% of its men for good. It leaves the campaign with every corps it has. Breaking the Prussians wins nothing by itself, but it gives the French time to turn on Wellington.

## Your turn

| Order | What it does |
| :--- | :--- |
| `march <corps> <region>` | Go to a region next door. If the enemy is there, this is an attack. |
| `force <corps> <region>` | One more region in the same turn. 10% of the men fall behind, and the corps rests until the end of your next turn. |
| `attack <region> <corps> <corps>` | Attack together, also from different regions. The first corps leads. |
| `end` | End your turn. |
| `map`, `corps`, `corps <corps>`, `region <region>`, `status`, `help` | Look around. This costs nothing. |

You can shorten names as long as only one fits: `march rei quat`.

**Marching.** A corps marches one region per turn, and cavalry two. A road takes 16 regiments of a side per turn, and a region feeds 24. On a **track** a march takes two turns: order it again on the second. A forced march borrows from the next turn: it makes a corps arrive earlier, not travel further. Cavalry cannot do it, and it cannot end in an attack.

**Surprise.** On the first turn the Prussians at Namur do not know yet that the war has begun, and Wellington does not react until the morning of 16 June. Until then their corps do not move or help, unless their turn begins with a French corps next door by road.

**Supply.** A corps is in supply if friendly regions connect it to a depot by road. Out of supply, 10% of its men fall behind each turn, and nobody comes back.

**Stragglers** are not lost, but they do not fight. At the end of your turn they all come back if the corps rested, and half of them if it marched or fought.

## When you are attacked

| Answer | What it does |
| :--- | :--- |
| `stand` | Fight. |
| `stand <corps> <corps>` | Fight, and call in corps from next door. They arrive on battle turn 4, and cannot march in your next turn. |
| `yield <region>` | Fall back without a fight. 10% of the men fall behind. A corps can do this once per turn. |

The two Coalition armies never help each other, and never attack together. That is what the French plan is built on.

## The battle

Before it starts you can ask for the `odds` (the computer fights it 20 times on paper), `fight` it yourself with the normal battle orders, or let two computer generals settle it with `auto`.

- The attacker has 10 turns to take the objective and hold it for 3 turns, to hold it when time runs out, or to break the enemy. A side breaks once it has lost 40% of its men.
- Each side starts with 13 regiments on the field at most. The rest come on during battle turn 2. Corps that attack from another region than the first one arrive on battle turn 4.
- Afterwards, 60% of the winner's losses and 20% of the loser's come back as stragglers. The others are gone.
- **Pursuit:** the loser also loses prisoners: 10% of his last men for each time the winner outnumbers him, and 50% at most. Throwing a weak corps at a strong army is a bad idea.
- A beaten defender retreats to a friendly region next door (`retreat <region>` if there is a choice). If there is none, he surrenders. **Encirclement is the best way to destroy a corps.**
- A corps with less than 25% of its men left is dispersed.

## Is it a good game?

Bots have played it many times, and [this report](OPERATION_REPORT.md) says what came out.

## How it differs from history

- One regiment in the game stands for a division or a brigade. The road network is simplified, and Beaumont and Thuin stand for all the roads into France.
- The numbers are bent towards the French. In 1815 the Coalition had almost twice as many men. Here it has 28,350 against 26,650. Part of the reason is quality: the French were veterans, while many Belgian, Dutch, German and Prussian units had just been raised. The game has no quality of troops, so new units have only half of their men. The other part is that with the real proportions the French hardly ever won.
- Both sides always see everything. Real generals knew far less, and Napoleon lost the campaign in part because of it.
