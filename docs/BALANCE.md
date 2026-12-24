# Balance

Written by `npm run balance`. Do not edit it by hand.

The bot played each battle 1200 times against itself, with another seed each time. Every general has its own temperament. A win rate can be off by about 3 points through chance alone, and people and LLMs will get different numbers from the bot.

| Battle | Attacker | Moves first | Player 1 wins | Player 2 wins | Turns (median) | Men lost (median) P1 / P2 | How it ends |
| :--- | :--- | :--- | ---: | ---: | ---: | ---: | :--- |
| Skirmish | nobody | The British | 49% | 51% | 20 | 77% / 75% | objectives held 100%, command centre taken 0% |
| The Two Farms | nobody | The British | 49% | 51% | 10 | 36% / 37% | army broke 63%, time ran out 35%, objectives held 2% |
| The Village | The British | The British | 50% | 50% | 6 | 40% / 40% | army broke 98%, objectives held 2%, time ran out 0% |
| The Rearguard | The French | The French | 46% | 54% | 8 | 34% / 26% | time ran out 60%, army broke 25%, objectives held 15% |

**Is moving first an advantage?** In two battles the ground and the armies are the same for both sides, so what sets them apart is who moves first. In the Skirmish, the side that moves second starts with more supply to make up for part of it. The goal is that swapping sides changes the win rate by less than 10 points.

- The Two Farms: 2 points, give or take 6 (**met**)
- Skirmish: 1 points, give or take 6 (**met**)
