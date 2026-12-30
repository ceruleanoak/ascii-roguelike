# Dungeon hazards for an under-equipped hero: findings (2026-12-30)

Question: which hazard can a hero with no weapon reliably knock enemies into, for real damage?

**Built: the Dungeon's own walls.** An enemy knocked into a wall or solid object on a Dungeon
floor takes 3 damage (1 elsewhere) and is dizzy. The bare Punch now shoves (200 px/s, along the
player's facing), and closing Crushers do 3 to enemies, landing even on one just knocked in.

## How it was measured

Bots driving the real Game headlessly on generated corridor floors in all five zones: 20 fights
(packs of 3-4 from the Dungeon Bands, plus lone and paired heavies) at 4-9 seeds each. "Hazard
share" is the part of enemy HP the hazard took. "Aiming" means the bot steps round to line its shove up with the hazard.
The bots don't roll away or dodge, so read the numbers against each other, not as real win rates.

| Setup (bare hands) | Hazard share | Kill time | Damage taken |
|---|---|---|---|
| Old Punch, no shove | 0% | 8.3s | 3.4 |
| **Shipped, bot not aiming** | **18%** | **7.7s** | **1.6** |
| **Shipped, bot aiming at walls** | **32%** | **7.3s** | **1.3** |
| Shove with 1-damage slams, aiming | not counted | 8.3s | 2.2 |
| 6 spiked posts, 3 damage, aiming | 16% | 8.1s | 2.3 |
| 6 Crusher-like posts, 5 damage, aiming | 15% | 7.9s | 2.0 |
| 10 Crusher-like posts, 5 damage, aiming | 19% | 11.1s | 3.5 |
| 6 floor jaws (2x2), 3 damage, aiming | 14% | 7.8s | 1.9 |
| Spiked wall stretches, 3 damage, aiming | 4% | 7.6s | 1.3 |
| Waiting behind floor jaws for enemies to come | 14-22% | ~16s | 7-9 |

## Why walls won

- A hazard in a fixed spot is rarely where the fight is. Walls always are.
- Waiting at a hazard costs more than it earns: ranged enemies punish it.
- Posts add clutter: 10 of them made fights slower and deadlier.
- Doorway Crushers as a hazard are untested: only 3 of 80 test fights had a one-cell doorway.

## Limits

- Enemies of mass 2 or more (Troll, Ogre, Ice Golem) are never thrown fast enough by a Punch to slam.
  6 posts did 34-40% of the Troll's and Ogre's HP, so a post is the piece to add if heavies stay too hard.
- The Sword barely shoves, so it gets almost nothing from walls (0%). The Hammer gets 7%.
- Overall win rate barely moved (96-97%): the gain is less damage taken and faster kills.
