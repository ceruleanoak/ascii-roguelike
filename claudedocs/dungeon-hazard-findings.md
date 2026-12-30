# Dungeon hazards for an under-equipped hero: findings (2026-12-30)

Question: which hazard can a hero with no weapon reliably knock enemies into, for real damage?

**Built: the Dungeon's own walls.** An enemy knocked into a wall or solid object on a Dungeon
floor takes 2 damage (1 elsewhere), or 3 on a **Spiked Wall**, and is dizzy. The bare Punch now shoves (200 px/s, along the
player's facing), and closing Crushers do 3 to enemies, landing even on one just knocked in.

## Results by player skill

The first tests used a bot that fights better than people do. These bots are handicapped: they see
late, decide slowly, press slowly, walk off line, rarely back away from a windup and sometimes stand
still. A fight is lost at 10 damage taken. Bare hands, 320 fights a row, all five zones: one, two and three
enemies of band 3, and two of band 6. None of them aims at walls.

| Player | Setup | Wins | Damage taken | Slam share |
|---|---|---|---|---|
| Beginner | old Punch, no shove | 31% | 7.8 | 3% |
| Beginner | walls 2 | 39% | 7.3 | 22% |
| Beginner | walls 2 + Spiked Walls 3 | 39% | 7.3 | 22% |
| Intermediate | old Punch, no shove | 64% | 5.6 | 2% |
| Intermediate | walls 2 | 66% | 5.3 | 18% |
| Intermediate | walls 2 + Spiked Walls 3 | 66% | 5.3 | 18% |
| Advanced | old Punch, no shove | 74% | 5.0 | 1% |
| Advanced | walls 2 | 78% | 4.7 | 17% |
| Advanced | walls 2 + Spiked Walls 3 | 78% | 4.6 | 18% |

(The unhandicapped bot won 83% of 120 fights with the old Punch.) Chance alone moves a win rate
here by about 3 points, so only the beginner's gain is clearly real.

- Slams help the weakest player most.
- These runs predate the player's own cost (added the same day): walking into a Spiked Wall does 1
  damage and knocks the player back.
- Spiked Walls add nothing measurable by accident: about one spiked slam in ten fights. They are
  for a player who chooses to use them.
- The bots can't show what choosing is worth. Told to line up shoves, the handicapped ones lost
  more (intermediate 23%, with an aim that circled enemies; a simpler one gave no gain).
  Whether people do better needs playtesting.
- Neither denser spikes nor a harder Punch (260 or 320 px/s) gave a clear gain at 140 fights.

## How the hazards were first compared

These runs had every Dungeon wall at 3 damage, before Spiked Walls existed; "Shipped" means that version.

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
- The unhandicapped bot's win rate barely moved (96-97%): its gain is less damage taken and faster kills.
