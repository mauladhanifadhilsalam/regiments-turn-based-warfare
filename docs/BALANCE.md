# Balance

Written by `npm run balance`. Do not edit it by hand.

The bot played each battle 1200 times against itself, with another seed each time. Every general has its own temperament. A win rate can be off by about 3 points through chance alone, and people and LLMs will get different numbers from the bot.

| Battle | Attacker | Moves first | Player 1 wins | Player 2 wins | Turns (median) | Men lost (median) P1 / P2 | How it ends |
| :--- | :--- | :--- | ---: | ---: | ---: | ---: | :--- |
| Skirmish | nobody | Player 1 | 53% | 41% | 44 | 51% / 53% | objectives held 94%, time ran out 6% |
| The Two Farms | nobody | The British | 52% | 48% | 10 | 36% / 33% | time ran out 55%, army broke 45%, objectives held 1% |
| The Village | The British | The British | 54% | 46% | 9 | 35% / 39% | army broke 69%, time ran out 25%, objectives held 6% |
| The Rearguard | The French | The French | 53% | 47% | 8 | 35% / 34% | time ran out 50%, army broke 33%, objectives held 18% |

**Is moving first an advantage?** In two battles the ground and the armies are the same for both sides, so what sets them apart is who moves first. In the Skirmish, the side that moves second starts with more supply to make up for part of it. The goal is that swapping sides changes the win rate by less than 10 points.

- The Two Farms: 3 points, give or take 6 (**met**)
- Skirmish: 11 points, give or take 6 (**NOT met**)
