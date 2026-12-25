// What the review page says about each enemy that has no death sound yet, and
// why each candidate sounds the way it does. Read by make-review.mjs.
//
//   key     the enemy's ENEMIES key
//   does    how it behaves, read from its data and mechanics
//   doubt   what is uncertain about who it is
//   takes   candidate -> why this waveform. `<slug>-<letter>` is a template in
//           templates/candidates/enemies/. One with `from` is an approved death
//           played at `rate`: below 1 it is lower and longer, 1 is the same sound.
//
// Delete an enemy's entry (and its templates) once its sound is in the game.

export const ENEMY_DEATHS = [
  { family: 'Already kin to an enemy you gave a sound', enemies: [
    { key: '7', slug: 'maze_rat', does: 'Lives only in the Maze. Swims, runs the corridors cell by cell, and its bite poisons.',
      doubt: 'Little. It is a Rat by glyph and by name; only the place and the poison are its own.',
      takes: {
        a: { from: 5, rate: .8, why: "Your Rat's noise, lower and longer: the same animal, bigger and in a stone corridor." },
        b: { why: 'A tick of noise, then a short square squeak falling. Sets it apart from the Rat, in case the Maze should feel different.' } } },
    { key: 'B', slug: 'goblin_brute', does: 'Green boss. Walks behind four armed Goblins, rallies them, charges, and swings a stone hammer.',
      doubt: 'Little. A big Goblin and a chief. The question is only whether a boss may share its followers\' sound.',
      takes: {
        a: { from: 13, rate: .7, why: "Your Goblin's sound, lower and slower: more weight, same family. After four small ones it reads as the big one." },
        b: { why: 'The body falls first (square, dropping), then a second, lower hit with rumble: the hammer landing after him.' } } },
    { key: 'W', slug: 'wizard', does: 'Keeps far back, waits, backs away while casting, then fires three missiles.',
      doubt: 'It is the plain caster. Storm Caller, Voltaic Golem and Mourner fire exactly its shot, so it has nothing of its own except patience.',
      takes: {
        a: { from: 17, rate: 1, why: 'Your caster sound unchanged. You gave it to the Shaman, Hex Witch and Cryomancer, so this makes one rule for all casters.' },
        b: { why: 'The same held tone built from three voices that go out one at a time, for its three missiles. Nothing falls: he is patient to the end.' } } },
    { key: 'D', slug: 'frozen_duelist', does: 'Fences at mid range with a parry raised on all sides, and counters. It is open only while winding up.',
      doubt: 'It is the Duelist, harder and colder. Nothing in how it fights is about ice.',
      takes: {
        a: { from: 20, rate: .75, why: "Your Duelist's short noise, lower: heavier and slower, same fencer." },
        b: { why: 'A tick, then two high clashing squares ringing out: the blade is heard, not the body, because the parry is what you fought.' } } },
  ] },
  { family: 'Clear identity: the sound can follow it', enemies: [
    { key: '1', slug: 'sniper', does: 'Cyan boss. Stands still and tracks you, locks on, and fires an instant beam. Vanishes when you come near; pulls a dagger if cornered.',
      doubt: 'None. Distance, patience, one shot.',
      takes: {
        a: { why: 'One dry crack, a gap of silence, then a low fall. The shot arrives before the body does: his own weapon turned on him.' },
        b: { why: 'A steady aiming tone that breaks into shorter and weaker blips, then drops: the lock is lost.' } } },
    { key: 'R', slug: 'rockwarden', does: 'Red boss-tier. Sleeps as a boulder, bursts awake, charges like a landslide. Dying, it shakes 0.8 s and then throws eight rocks.',
      doubt: 'Little. It overlaps the Living Rock, which also sleeps as a boulder, but the eruption is its own.',
      takes: {
        a: { why: 'This plays at the eruption, not at the kill, so it is a burst: deep noise and a fall to the lowest note. Then eight small clicks thin out, one for each rock.' },
        b: { from: 8, rate: .75, why: "Your heavy sound (Ogre, Living Rock), lower: keeps it with the Living Rock and leaves the rocks silent." } } },
    { key: 'I', slug: 'ice_golem', does: 'Sleeps until footsteps or a pickaxe wake it. Walks very slowly behind a shell that reflects shots, and drops it only to strike. Dying, it waits 1.8 s, then bursts and freezes.',
      doubt: 'Little. The slow, reflecting glacier is clear. It shares "ice that shatters" with the Frozen Construct.',
      takes: {
        a: { why: 'Plays at the freezing burst. A crack of hiss, the body falling low, and a scatter of high square notes over it for the shell. The widest of the set, because the player must be away from it.' },
        b: { from: 15, rate: .6, why: "Your Frozen Construct sound, much lower: the same ice, more than twice the mass." } } },
    { key: 'E', slug: 'betrayed_traveler', does: 'The Errand traveler, after you hit them twice. The fastest enemy here (130), strikes hard, and dodges nine hits in ten.',
      doubt: 'None as an enemy. This is the one death the player caused by choice, so it may deserve to feel bad.',
      takes: {
        a: { why: 'A small noise, then a tone that sinks a half step and falls with a second voice against it. Longer than its size calls for: guilt, not victory.' },
        b: { why: 'A miss, then a hit, then a fast drop, all inside 0.2 s: after nine dodges the tenth lands.' } } },
    { key: '*', slug: 'fairy', does: 'Only on a Cursed Run. Hovers away from you, darts through you, and retreats.',
      doubt: 'None. Something that used to heal you. The lightest enemy in the game.',
      takes: {
        a: { why: 'One very high square, 0.09 s, falling slightly. Almost nothing, since it weighs almost nothing.' },
        b: { why: 'Two high notes a half step apart beating like wings, then one lower note. The clash makes it wrong instead of pretty.' } } },
    { key: 'Z', slug: 'risen', does: 'Walks at you slowly. The first kill only drops it into a pile of bones; after 2 s it gets up with half its HP.',
      doubt: 'None: "kill it twice". This plays only on the second, real death, so it has to say "stays down".',
      takes: {
        a: { why: 'Two low falls, the second weaker and lower. One for each death, and nothing after it.' },
        b: { from: 7, rate: .75, why: "Your Boar's short thud, lower: a plain dead weight, for a zone where they fall often." } } },
    { key: 'J', slug: 'gravejumper', does: 'Never walks. Pounces in a hard zigzag, high off the ground each time.',
      doubt: 'None. The rhythm of the pounce is the whole enemy.',
      takes: {
        a: { why: 'A fast fall from the top of a jump, cut off by a low hit: it is killed in the air and lands.' },
        b: { why: 'Four short notes jumping high, low, high, low. The last one stays: its zigzag, stopped.' } } },
    { key: 's', slug: 'sea_snake', does: 'Only in the Ocean, and never out of the water. Spits fire from it; a few carry a Trident and stab up close.',
      doubt: 'Little. "A snake that spits fire from water" is odd, but nothing else does it.',
      takes: {
        a: { why: 'A hiss, then a quick swallowed drop: the snake, then the water taking it. Short, like your other small animals.' },
        b: { why: 'Three dull pops getting weaker: bubbles where it was. Almost all water, no snake.' } } },
    { key: 'N', slug: 'necromancer', does: 'Hangs back and raises up to three Skeletons at a time. Its single missile flies in loops. Leads the Bone Legion in Gray.',
      doubt: 'None. "Kill it before its army grows." It is worth more to the player dead than any other enemy in Gray.',
      takes: {
        a: { why: "The caster tone, but it circles while it sinks, each turn faster: his looping missile, winding down." },
        b: { why: "The caster tone with a second voice that starts far apart and slides away under it. Lower and darker than the other casters', and held long because the player waited for it." } } },
  ] },
  { family: 'Uncertain: what it is and what it does disagree, or it overlaps', enemies: [
    { key: 'S', slug: 'skeleton', does: 'Walks at you and swings. Immune to poison and burn, and gives no HP to lifesteal.',
      doubt: 'The plainest enemy in the game. Its immunities only show if you try them, and in Gray the Risen is the same thing with a trick.',
      takes: {
        a: { why: 'Five dry clacks, slower and slower, on uneven pitches: bones coming apart. No body tone at all, because there is no body.' },
        b: { why: 'Two clacks only. They come in crowds (the Necromancer raises them), so this one stays out of the way.' } } },
    { key: 'L', slug: 'looter', does: 'Picks weapons, health and coins off the ground, fights with them, and drops them when it dies.',
      doubt: 'It is only as interesting as the floor. In a room with nothing to take it is a bare melee enemy, and the Rat and Monkey already own "thief".',
      takes: {
        a: { why: 'A plain body thud, then three small high notes: what it was carrying hits the floor. The sound says "there is something to pick up".' },
        b: { why: 'The same idea in noise only: thud, clatter. Closer to your short deaths for people.' } } },
    { key: 'V', slug: 'voltaic_golem', does: 'Very slow and heavy. Charges across the room now and then. Otherwise it holds a short distance and fires.',
      doubt: 'The text says it "discharges in all directions". In the code it fires the Wizard\'s three purple missiles. A heavy golem that keeps its distance also reads as two enemies.',
      takes: {
        a: { why: 'For the golem as written: a low buzz of two alternating notes that cuts out in shorter and shorter bursts. Something large losing power.' },
        b: { why: 'For the golem as it plays: a heavy fall first, with a few weak sparks after it. Weight leads, electricity follows.' } } },
    { key: 'z', slug: 'storm_caller', does: 'Keeps back and fires, calls up Sparks, and two more Sparks burst out when it dies.',
      doubt: '"Commands lightning", but its own shot is the Wizard\'s. Only the Sparks make it a storm.',
      takes: {
        a: { why: 'The caster tone, cut short by two crackles, one for each Spark that comes out. It warns that the fight is not over.' },
        b: { why: 'A crack, then the caster tone with a rough second voice under it. Keeps it with the casters and leaves the Sparks to speak for themselves.' } } },
    { key: 'A', slug: 'mourner', does: 'Drifts, keeps its distance, fires. While it lives, the Gray mist closes in by two cells.',
      doubt: "Its real power is silent and easy to miss, and its attack is the Wizard's. The player may never connect it with the mist.",
      takes: {
        a: { why: 'Two voices sliding down slowly together, about 0.8 s: a wail. The most drawn-out of the set, because grief is all it has.' },
        b: { why: 'A soft swell of dull noise over a low held tone: the mist letting go. This one teaches, since the view opens at the same moment.' } } },
    { key: 'Y', slug: 'barrow_tyrant', does: 'Gray boss-tier. Stands off and hurls something hard that nothing interrupts. Knockback barely moves it.',
      doubt: 'A tyrant that keeps away from you. The "bone" it hurls is drawn as a small dot. It also sits close to the Gray King: two old dead kings.',
      takes: {
        a: { why: 'Three slow falls, each starting lower, the last with rumble: a very large thing going down in stages, without hurry. It does not flinch even now.' },
        b: { from: 23, rate: .85, why: "Your Troll's sound, lower: the heaviest you approved, for the heaviest thing in Gray." } } },
    { key: 'Q', slug: 'hag', does: 'Appears in the Quagmire. Circles at range and throws a potion that changes your shape.',
      doubt: 'Built as a copy of the Alchemist with one other potion. She is also the third witch, after the Witch and the Hex Witch, so the player may not know which one this is.',
      takes: {
        a: { why: 'Two voices a half step apart that slide down and cross: a voice changing shape, like her curse. No held tone, so she is not one of the casters.' },
        b: { why: 'A tick of glass, then four low gulps sinking: her bottle breaks and the swamp takes it.' } } },
    { key: 'i', slug: 'mirror_imp', does: 'Comes at you with its shield down, then backs off with it up and reflects what you throw.',
      doubt: 'The rhythm is good, but "mirror" and "imp" are never seen. The Ice Golem and Phalanx also have a front you cannot hit.',
      takes: {
        a: { why: 'One note, then the same note an octave lower and softer: the sound and its reflection.' },
        b: { why: 'A burst of high notes, broken glass, then a very small thud: the mirror was most of it.' } } },
    { key: 'X', slug: 'ice_wraith', does: 'Invisible until it is close. Lunges in a line of frost, then clings to you and drains HP.',
      doubt: 'Drawn X beside the Steam Specter\'s x in the same zone (bug 604). Both are pale, floating and weak.',
      takes: {
        a: { why: 'Two high tones a half step apart, thin and still: cold. Square only, so it cannot be mistaken for the Steam Specter, which is all noise.' },
        b: { why: 'A soft hiss over a falling tone: it lets go of you.' } } },
    { key: 'x', slug: 'steam_specter', does: 'Dives in, bursts into steam that scalds and slows, and hides in its own cloud.',
      doubt: 'The other half of the X/x problem. Of the two it has the clearer trick.',
      takes: {
        a: { why: 'Nothing but a hiss running out, 0.6 s: a valve left open. Noise only, the opposite of the Ice Wraith.' },
        b: { why: 'A shorter hiss that swells first, with a tone dropping inside it. Easier to hear when several things are happening.' } } },
  ] },
];
