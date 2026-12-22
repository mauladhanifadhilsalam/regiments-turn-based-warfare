# Balance

Written by `npm run balance`. Do not edit it by hand.

The bot played each battle 1200 times against itself, with another seed each time. Every general has its own temperament. A win rate can be off by about 3 points through chance alone, and people and LLMs will get different numbers from the bot.

| Battle | Attacker | Moves first | Player 1 wins | Player 2 wins | Turns (median) | Men lost (median) P1 / P2 | How it ends |
| :--- | :--- | :--- | ---: | ---: | ---: | ---: | :--- |
| Skirmish | nobody | Player 1 | 56% | 37% | 45 | 51% / 52% | objectives held 93%, time ran out 7%, command centre taken 0% |
| The Two Farms | nobody | The British | 52% | 48% | 10 | 36% / 33% | time ran out 55%, army broke 45%, objectives held 1% |
| The Village | The British | The British | 54% | 46% | 9 | 35% / 39% | army broke 69%, time ran out 25%, objectives held 6% |
| The Rearguard | The French | The French | 53% | 47% | 8 | 35% / 34% | time ran out 50%, army broke 33%, objectives held 18% |

**Is moving first an advantage?** In two battles the ground and the armies are the same for both sides, so only the first move sets them apart. The goal is that swapping sides changes the win rate by less than 10 points.

- The Two Farms: 3 points, give or take 6 (**met**)
- Skirmish: 19 points, give or take 6 (**NOT met**)
