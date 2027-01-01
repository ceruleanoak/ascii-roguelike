/**
 * Frame Passes — the one resolution path for world content that more than one
 * Frame Owner draws.
 *
 * A **Frame Owner** is the space that owns the frame this tick — exactly one of:
 *   surface  ExploreRenderer (EXPLORE Room, scripted ones included; also ARCADE_DEMO)
 *   floor    HutInteriorOverlay (Hut, Cavern, Dungeon floor, Aquifer PiP)
 *   maze     MazeInteriorOverlay (Maze PiP)
 *   rest     RestRenderer
 * `resolveFrameOwner(game)` is the only place that decides which.
 *
 * Every owner renderer calls `drawFramePasses(rc, game, '<itself>', layer)`
 * once per layer, at its own z-position for that layer. The call is a no-op
 * unless that renderer owns the frame, so a pass can neither ghost onto a
 * frozen surface nor go missing from a PiP — the two failure shapes of the
 * old hand-kept lists (#277, #376, #385).
 *
 * Every pass declares EVERY owner: `true` (draws there) or a string giving
 * the reason it doesn't. A missing key throws at module load and fails
 * `npm run check:frames` — absence is always a written decision, never a
 * forgotten call. Owner-specific scenery (walls, torches, NPC rosters,
 * enemies, exit letters) stays in its own renderer; gate surface-only
 * scenery with `ownsFrame(game, 'surface', '<reason>')`, never a hand-rolled
 * interior check (the checker rejects `playerInInterior`/`isInteriorActive`
 * in owner renderers).
 *
 * A pass marked `controlCue: true` is a read for the one the player steers —
 * an aim, a meter, a count, what SPACE will use, which way the attack goes.
 * game.player is always that body, except while the Mist Battle's Act 2 holds
 * the Trine: then nobody is steered, and a cue would only single out
 * whichever body game.player happens to point at (the victor, once one
 * stands). drawFramePasses skips every control cue for all of Act 2. A pass
 * that draws a body's own visible state (its status pips, its windup) is not
 * a cue; drawTrine draws those for the other bodies too.
 *
 * Coordinates: the PiP owners translate the canvas before calling, so a pass
 * draws in the active plane's own space. `interior` (floor/maze) selects the
 * PiP-tagged entries of the shared collections (`hutPlane`/`mazePlane`,
 * `interior` on traps).
 */

import { GRID, GAME_STATES } from '../game/GameConfig.js';
import { isInteriorActive, inSamePlane, isDeathHeldOffSurface } from '../systems/PlaneSystem.js';
import { drawWires } from './effects/WireEffects.js';
import { drawShoreFishermanCoin } from './effects/ArcTossEffects.js';
import { drawStatusPips } from './effects/StatusPipEffects.js';
import { drawParryIndicator } from './ui/ParryIndicator.js';
import { drawFairyKingOrbit } from './effects/FairyKingOrbit.js';
import { drawAttuned } from './effects/AttunedDraw.js';
import { drawChainedPair } from './effects/ChainedPairDraw.js';
import { drawArmedGlyph, drawHeldGlyph } from './effects/ArmedGlyphDraw.js';
import { drawPlayerFacingIndicator } from './ui/PlayerFacingIndicator.js';
import { drawKnownSpellHints } from './ui/ContextHints.js';
import { drawTrine } from './effects/TrineDraw.js';
import { drawGraspScenery, drawGraspParts } from './effects/GraspDraw.js';
import { drawEcho } from './effects/EchoDraw.js';
import { drawMetalPlatform } from './effects/MetalPlatformDraw.js';
import { drawForest } from './effects/ForestDraw.js';
import { drawZenithPlatforms, drawZenithGathering, drawZenithLevels } from './effects/ZenithDraw.js';
import { hasTorchLight, drawPlayerTorchLight } from './ui/torchLight.js';
import { drawPlayerGlyph } from './effects/PlayerGlyphDraw.js';
import { drawDizzyOrbitals } from './effects/DizzyOrbitals.js';
import { drawWandProximityFailures, drawAoeEffects } from './effects/WandEffectsDraw.js';
import { drawRollingRocks } from './effects/RollingRockDraw.js';
import { drawPunches } from './effects/MeleeAttackDraw.js';
import { drawShockwaveFloor } from './effects/ShockwaveFloorDraw.js';
import { drawManaAuras } from './effects/ManaAuraDraw.js';
import { drawCurseMark, drawConsumePulls } from './effects/CurseMarkDraw.js';
import { drawTidalWave } from './effects/TidalWaveDraw.js';
import { drawSpikeBalls } from './effects/SpikeBallDraw.js';

export const FRAME_OWNERS = ['surface', 'floor', 'maze', 'rest'];
export const FRAME_LAYERS = ['ground', 'combat', 'player', 'indicators'];

/**
 * Which Frame Owner holds the frame this tick. Interiors resolve by the same
 * field InteriorOverlay dispatches on (`_activeInteriorKind`, ADR-0001), so
 * the owner that runs the passes is always the overlay actually on screen.
 */
export function resolveFrameOwner(game) {
  const state = game.stateMachine?.currentState;
  if (state === GAME_STATES.REST) return 'rest';
  if (!isInteriorActive(game)) return 'surface';
  return game.player._activeInteriorKind === 'maze' ? 'maze' : 'floor';
}

/**
 * Gate for owner-specific scenery. `reason` is not read at runtime — it is
 * the declaration `npm run check:frames` requires (a string literal) so every
 * owner-only draw says why it belongs to that owner alone.
 */
export function ownsFrame(game, owner, reason) { // eslint-disable-line no-unused-vars
  return resolveFrameOwner(game) === owner;
}

const isInterior = (owner) => owner === 'floor' || owner === 'maze';

// PiP death hold: the death screen shows only particles/debris there,
// matching the surface GAME_OVER path (GameOverRenderer never draws the player).
// Keyed on the hold itself, not characterDeathPending — that flag is false on
// the last character's death (a true GAME OVER), which left the glyph standing.
const deathHeld = (game, owner) => isInterior(owner) && isDeathHeldOffSurface(game);

// A Stair Transition fades the player glyph out and back in; everything else
// drawn on the player (cues, pips, orbits) is gone for the whole transition.
const stairBound = (game, owner) => owner === 'floor' && !!game.dungeonSystem?.stairTransition?.isActive();
const playerHeld = (game, owner) => deathHeld(game, owner) || stairBound(game, owner);

const NO_LIGHTNING = 'no lightning falls at REST, so no Mana Spike is struck there (StormAscentSystem rest-parity)';
const NO_ENEMIES = 'REST has no enemies (Game State: REST)';
const ECHO_AWAY = 'the Echo is away at REST, where a broken Echo returns (DragonSpiritSystem rest-parity)';
const TRINE_ONLY = 'the Trine fights only in the Mist Battle, on a surface Room';
const RUSALKA_ONLY = 'the cure Rusalka surfaces only in Lake Rooms (surface)';
const NO_DARK = 'nothing here is dark enough for a torch to cut';
const SHORE_FISHERMAN_ONLY = 'the shore Fisherman stands only on a surface Lake or Ocean bank';
const SPIKE_BALL_ONLY = 'Spike Balls stay in the Storm Eye arena, a surface Room';
const STORM_EYE_ONLY = 'Wind Fields blow only in the Storm Eye arena, a surface Room';
const NO_PUNCH = 'an unarmed SPACE at REST makes the idle echo, not a Punch (PunchSystem rest-parity)';
const ISLAND_ONLY = 'the Metal Platform crosses only the lava lake of an Island Room (surface)';
const FOREST_ONLY = 'the Forest is a surface Room';
const ZENITH_ONLY = 'the Zenith Platforms stand only in the Z Room (surface)';
const ATTUNED_DUNGEON_ONLY = "the Attuned can't leave Red's Dungeon: outside it is seen only beside the door, on the surface";
const OCEAN_ONLY = 'the Tidal Wave breaks only across a surface Ocean Room';
const CHAINED_PAIR_ONLY = "the chained creatures are chained only in Red's Pyramid, a Dungeon floor";

const everywhere = { surface: true, floor: true, maze: true, rest: true };
const enemySide = { ...everywhere, rest: NO_ENEMIES };
const surfaceOnly = (reason) => ({ surface: true, floor: reason, maze: reason, rest: reason });

const er = (rc) => rc.exploreRenderer;

export const FRAME_PASSES = {
  // Lying on the floor: under enemies, attacks and the player.
  ground: [
    // The floor lit dark gray under a passing shockwave ring — first, under everything.
    { id: 'shockwaveFloor', on: everywhere, draw: (rc, game) => drawShockwaveFloor(rc.renderer, game) },
    // The floor around a Mana Spike lightning has just struck.
    { id: 'manaAuras', on: { ...everywhere, rest: NO_LIGHTNING }, draw: (rc, game) => drawManaAuras(rc.renderer, game) },
    // The Grasp's North Barrier, Climb Scenery and speed streaks (Mist Battle).
    { id: 'graspScenery', on: surfaceOnly(TRINE_ONLY), draw: (rc, game) => drawGraspScenery(rc.renderer, game) },
    { id: 'metalPlatform', on: surfaceOnly(ISLAND_ONLY), draw: (rc, game) => drawMetalPlatform(rc.renderer, game) },
    // The glint in a Forest's one tree, and its portal when the Spectacles are on.
    { id: 'forestTrees', on: surfaceOnly(FOREST_ONLY), draw: (rc, game) => drawForest(rc.renderer, game) },
    { id: 'zenithPlatforms', on: surfaceOnly(ZENITH_ONLY), draw: (rc, game) => drawZenithPlatforms(rc.renderer, game) },
    { id: 'puddles', on: everywhere, draw: (rc, game, owner) => er(rc).drawPuddles(game, isInterior(owner)) },
    { id: 'gooBlobs', on: everywhere, draw: (rc, game, owner) => er(rc).drawGooBlobs(game, isInterior(owner)) },
    { id: 'debris', on: everywhere, draw: (rc, game, owner) => er(rc).drawDebris(game, isInterior(owner)) },
    { id: 'ingredients', on: everywhere, draw: (rc, game, owner) => er(rc).drawIngredients(game, isInterior(owner)) },
    { id: 'items', on: everywhere, draw: (rc, game, owner) => er(rc).drawItems(game, isInterior(owner)) },
    // The red U room's Cave-in tell: dust falling where the roof will come down.
    { id: 'caveInTells', on: surfaceOnly('Cave-ins fall only in the U room\'s cave, a surface Room (CaveInSystem)'), draw: (rc, game) => game.caveInSystem?.drawTells(rc.renderer) },
    // Red's chained creatures: the chains from their posts (ChainedPairSystem).
    { id: 'chainedPair', on: { surface: CHAINED_PAIR_ONLY, floor: true, maze: CHAINED_PAIR_ONLY, rest: CHAINED_PAIR_ONLY }, draw: (rc, game) => drawChainedPair(rc.renderer, game) },
    { id: 'placedTraps', on: everywhere, draw: (rc, game, owner) => er(rc).drawPlacedTraps(game, isInterior(owner)) },
  ],

  // Attacks and their flourish: over enemies, under the player.
  combat: [
    // The Grasp's Great Hands, Clutch and Fingers — under every attack.
    { id: 'graspParts', on: surfaceOnly(TRINE_ONLY), draw: (rc, game) => drawGraspParts(rc.renderer, game) },
    // The rescued characters on their Zenith Platforms, and the Zenith Gathering's motes.
    { id: 'zenithGathering', on: surfaceOnly(ZENITH_ONLY), draw: (rc, game) => drawZenithGathering(rc.renderer, game) },
    { id: 'consumableWindups', on: everywhere, draw: (rc, game) => er(rc).drawConsumableWindups(game) },
    { id: 'projectiles', on: everywhere, draw: (rc, game, owner) => er(rc).drawProjectiles(game, isInterior(owner)) },
    { id: 'enemyProjectiles', on: enemySide, draw: (rc, game, owner) => er(rc).drawEnemyProjectiles(game, isInterior(owner)) },
    { id: 'meleeAttacks', on: everywhere, draw: (rc, game, owner) => er(rc).drawMeleeAttacks(game, isInterior(owner)) },
    { id: 'punches', on: { ...everywhere, rest: NO_PUNCH }, draw: (rc, game, owner) => drawPunches(rc.renderer, game, isInterior(owner)) },
    // A consumed enemy's glyph flying into the player (ConsumeSystem).
    { id: 'consumePulls', on: enemySide, draw: (rc, game, owner) => drawConsumePulls(rc.renderer, game, isInterior(owner)) },
    { id: 'enemyMeleeAttacks', on: enemySide, draw: (rc, game, owner) => er(rc).drawEnemyMeleeAttacks(game, isInterior(owner)) },
    // Enemy + mimic tongues read game._activeEnemies(), which already resolves to the active layer.
    { id: 'enemyTongues', on: enemySide, draw: (rc, game) => er(rc).drawEnemyTongues(game) },
    { id: 'grappleTongues', on: enemySide, draw: (rc, game) => er(rc).drawGrappleTongues(game) },
    { id: 'playerTongueAttacks', on: everywhere, draw: (rc, game, owner) => er(rc).drawPlayerTongueAttacks(game, isInterior(owner)) },
    // Triplines: committed segments + the live half-strung preview.
    { id: 'wires', on: everywhere, draw: (rc, game, owner) => drawWires(rc.renderer, game, isInterior(owner)) },
    {
      id: 'cureRusalka', on: surfaceOnly(RUSALKA_ONLY),
      draw: (rc, game) => {
        const r = game.cureRusalka;
        if (!r || !inSamePlane(r, game.player)) return;
        rc.renderer.drawTextWithAlpha(
          r.position.x + GRID.CELL_SIZE / 2, r.position.y + GRID.CELL_SIZE / 2,
          r.char, r.color, r.getPulseAlpha ? r.getPulseAlpha() : 1.0
        );
      }
    },
    { id: 'stuckArrows', on: everywhere, draw: (rc, game, owner) => er(rc).drawStuckArrows(game, isInterior(owner)) },
    { id: 'wandProximityFailures', on: everywhere, draw: (rc, game) => drawWandProximityFailures(rc.renderer, game) },
    { id: 'aoeEffects', on: everywhere, draw: (rc, game) => drawAoeEffects(rc.renderer, game) },
    // The red Ocean's Tidal Wave crest, over the enemies it carries.
    { id: 'tidalWave', on: surfaceOnly(OCEAN_ONLY), draw: (rc, game) => drawTidalWave(rc.renderer, game) },
    { id: 'lightningStrikes', on: everywhere, draw: (rc, game, owner) => er(rc).drawLightningStrikes(game, isInterior(owner)) },
    { id: 'chainArcs', on: everywhere, draw: (rc, game, owner) => er(rc).drawChainArcs(game, isInterior(owner)) },
    { id: 'damageNumbers', on: everywhere, draw: (rc, game, owner) => er(rc).drawDamageNumbers(game, isInterior(owner)) },
    // Dodge trails and weapon-preview bursts happen in REST as well as combat.
    { id: 'particles', on: everywhere, draw: (rc, game, owner) => er(rc).drawParticles(game, isInterior(owner)) },
    { id: 'steamClouds', on: everywhere, draw: (rc, game, owner) => er(rc).drawSteamClouds(game, isInterior(owner)) },
    // The iron balls the Storm Eye spits, at rest or in their low arc.
    { id: 'spikeBalls', on: surfaceOnly(SPIKE_BALL_ONLY), draw: (rc, game) => drawSpikeBalls(rc.renderer, game) },
    // Wind Field motes (Storm Eye): swirl, gust streaks, suction spirals.
    // Shore Fisherman's pay — the arc from player to him on the bank.
    { id: 'shoreFishermanCoin', on: surfaceOnly(SHORE_FISHERMAN_ONLY), draw: (rc, game) => drawShoreFishermanCoin(rc.renderer, game) },
    { id: 'windField', on: surfaceOnly(STORM_EYE_ONLY), draw: (rc, game) => game.bossSystem?.windFieldSystem.render(rc.renderer.fgCtx) },
  ],

  // The player and everything attached to them.
  player: [
    { id: 'trine', on: surfaceOnly(TRINE_ONLY), draw: (rc, game) => drawTrine(rc.renderer, game) },
    { id: 'echo', on: { ...everywhere, rest: ECHO_AWAY }, draw: (rc, game) => drawEcho(rc.renderer, game) },
    {
      id: 'torchLight',
      on: { surface: 'surface torch light is the cave-fog torch boost and the underwater Lantern glow (drawVisionFogOverlay)', floor: true, maze: true, rest: NO_DARK },
      draw: (rc, game, owner) => {
        if (playerHeld(game, owner) || !hasTorchLight(game)) return;
        drawPlayerTorchLight(rc.renderer,
          game.player.position.x + GRID.CELL_SIZE / 2, game.player.position.y + GRID.CELL_SIZE / 2);
      }
    },
    // Power streaming into the player as the run is Cursed — under the glyph it goes into.
    { id: 'curseMark', on: everywhere, draw: (rc, game, owner) => { if (!playerHeld(game, owner)) drawCurseMark(rc.renderer, game); } },
    {
      id: 'playerGlyph', on: everywhere,
      draw: (rc, game, owner) => {
        if (deathHeld(game, owner)) return;
        const conceal = owner === 'surface' ? er(rc).playerConcealAlpha(game)
          : stairBound(game, owner) ? game.dungeonSystem.stairTransition.playerAlpha() : 1;
        drawPlayerGlyph(rc.renderer, game, conceal);
      }
    },
    {
      id: 'dizzy', on: everywhere,
      draw: (rc, game, owner) => {
        if (playerHeld(game, owner) || !game.player.isDizzy?.()) return;
        drawDizzyOrbitals(rc.renderer.fgCtx,
          game.player.position.x + GRID.CELL_SIZE / 2, game.player.position.y + GRID.CELL_SIZE / 2,
          game.player.statusBlinkTimer);
      }
    },
    // Stack-count pips for the player's active status effects — StatusPipEffects.
    { id: 'statusPips', on: everywhere, draw: (rc, game, owner) => { if (!playerHeld(game, owner)) drawStatusPips(rc.renderer, game.player); } },
    // Buckler parry window: same ']' tell enemies show.
    { id: 'parryIndicator', on: everywhere, draw: (rc, game, owner) => { if (!playerHeld(game, owner)) drawParryIndicator(rc.renderer, game.player, game.player.parryMechanic); } },
    // Fairy King in a Bottle ready: a fairy circles the player.
    { id: 'fairyKingOrbit', on: everywhere, draw: (rc, game, owner) => { if (!playerHeld(game, owner)) drawFairyKingOrbit(rc.renderer, game); } },
    // The Attuned: Red's harp, on its pedestal or at the player's shoulder (AttunedSystem).
    { id: 'attuned', on: { surface: true, floor: true, maze: ATTUNED_DUNGEON_ONLY, rest: ATTUNED_DUNGEON_ONLY }, draw: (rc, game, owner) => { if (!playerHeld(game, owner)) drawAttuned(rc.renderer, game); } },
    // The Armed Consumable's glyph over the player (slot or Bottle) — ArmedGlyphDraw.
    { id: 'armedGlyph', on: everywhere, controlCue: true, draw: (rc, game, owner) => { if (!playerHeld(game, owner)) drawArmedGlyph(rc.renderer, game); } },
    // A newly held weapon's glyph, for a moment — HeldGlyphSystem.
    { id: 'heldGlyph', on: everywhere, controlCue: true, draw: (rc, game, owner) => { if (!playerHeld(game, owner)) drawHeldGlyph(rc.renderer, game); } },
    // Attack-direction '^' orbiting tight around the player.
    {
      id: 'facingIndicator', on: { ...everywhere, rest: 'REST is the safe hub; the attack-direction cue is hidden there by design' },
      controlCue: true,
      draw: (rc, game, owner) => { if (!playerHeld(game, owner)) drawPlayerFacingIndicator(rc.renderer, game); }
    },
    { id: 'staffBlockStance', on: everywhere, draw: (rc, game) => er(rc).drawStaffBlockStance(game) },
    { id: 'knownSpellHints', on: everywhere, controlCue: true, draw: (rc, game) => { if (game.knownSpells?.size > 0) drawKnownSpellHints(rc.renderer, game); } },
    { id: 'gemWandCharge', on: everywhere, draw: (rc, game) => er(rc).drawGemWandCharge(game) },
    { id: 'heldWindupCharge', on: everywhere, draw: (rc, game) => er(rc).drawHeldWindupCharge(game) },
    { id: 'raisedWindupPose', on: everywhere, draw: (rc, game) => er(rc).drawRaisedWindupPose(game) },
    { id: 'chargeCounts', on: everywhere, controlCue: true, draw: (rc, game) => er(rc).drawChargeCounts(game) },
    { id: 'trapReticule', on: everywhere, controlCue: true, draw: (rc, game) => er(rc).drawTrapReticule(game) },
    { id: 'throwPreview', on: everywhere, controlCue: true, draw: (rc, game) => er(rc).drawThrowPreview(game) },
    { id: 'inFlightTraps', on: everywhere, draw: (rc, game, owner) => er(rc).drawInFlightTraps(game, isInterior(owner)) },
  ],

  // Character-ability readouts: above everything an owner layers over the
  // player (surface grass, sapping enemies, a Maze companion).
  indicators: [
    // The Zenith's two levels, over everything: from below, the mountain's top
    // is unseen; from above, clouds sink the low ground (ZenithDraw).
    { id: 'zenithLevels', on: surfaceOnly(ZENITH_ONLY), draw: (rc, game) => drawZenithLevels(rc.renderer, game) },
    // Rolling rocks sit here, not in combat, so they stay above surface tall
    // grass (where they always drew). The Maze has no rock to roll.
    {
      id: 'rollingRocks',
      on: { ...everywhere, maze: 'the Maze holds no unbreakable rock and no rockfall, so nothing rolls there', rest: 'REST has no rockfall and no unbreakable rock (Game State: REST)' },
      draw: (rc, game) => drawRollingRocks(rc.renderer, game)
    },
    { id: 'bowChargeIndicator', on: everywhere, controlCue: true, draw: (rc, game) => rc.bowChargeIndicator.render(game) },
    { id: 'greenRangerIndicator', on: everywhere, controlCue: true, draw: (rc, game) => rc.greenRangerIndicator.render(game) },
    { id: 'cyanRogueIndicator', on: everywhere, controlCue: true, draw: (rc, game) => rc.cyanRogueIndicator.render(game) },
  ],
};

/**
 * Schema check: every layer exists, ids are unique, and every pass declares
 * every owner as `true` or a written reason. Returns the list of problems.
 */
export function validateFramePasses(passes = FRAME_PASSES) {
  const problems = [];
  const seen = new Set();
  for (const layer of FRAME_LAYERS) {
    if (!Array.isArray(passes[layer])) problems.push(`layer '${layer}' is missing`);
  }
  for (const [layer, list] of Object.entries(passes)) {
    if (!FRAME_LAYERS.includes(layer)) problems.push(`unknown layer '${layer}'`);
    for (const pass of list ?? []) {
      const where = `${layer}/${pass.id ?? '?'}`;
      if (!pass.id) problems.push(`${where}: pass has no id`);
      else if (seen.has(pass.id)) problems.push(`${where}: duplicate id`);
      seen.add(pass.id);
      if (typeof pass.draw !== 'function') problems.push(`${where}: draw is not a function`);
      for (const owner of FRAME_OWNERS) {
        const v = pass.on?.[owner];
        if (v === true) continue;
        if (typeof v === 'string' && v.trim().length >= 12) continue;
        problems.push(`${where}: owner '${owner}' must be true or a written reason (got ${JSON.stringify(v)})`);
      }
      for (const key of Object.keys(pass.on ?? {})) {
        if (!FRAME_OWNERS.includes(key)) problems.push(`${where}: unknown owner '${key}'`);
      }
    }
  }
  return problems;
}

{
  const problems = validateFramePasses();
  if (problems.length) throw new Error(`Frame Pass declarations are incomplete:\n  ${problems.join('\n  ')}`);
}

/**
 * Draw one layer of Frame Passes for `owner` — a no-op unless `owner` holds
 * the frame this tick (resolveFrameOwner).
 */
export function drawFramePasses(rc, game, owner, layer) {
  if (resolveFrameOwner(game) !== owner) return;
  const uncontrolled = game.mistBattleSystem?.holdsTrine() === true;
  for (const pass of FRAME_PASSES[layer]) {
    if (pass.on[owner] !== true || (uncontrolled && pass.controlCue)) continue;
    pass.draw(rc, game, owner);
  }
}
