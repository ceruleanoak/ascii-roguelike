/**
 * Bolt passage — which Background Objects a Storm Staff bolt flies through.
 *
 * A bolt thrown with `passesObjects` (the Storm Staff's own data field; the
 * Magic Sword throws the same bolt) ignores the scenery an arrow or a bullet
 * would stop at: rocks, trees, crates, chests, furniture. It leaves them as
 * they were. Walls still stop it, and so does anything built to be struck by a
 * shot: puzzle signals, Barricade Targets, Race Buttons, Spawn Vents, Crystals
 * (which reflect it). Objects every projectile already flies over (grass,
 * water, Mana Gems) keep their own handling.
 *
 * Collision-map walls are not judged here: every projectile meets those first,
 * and slides along them, in CombatSystem (WallRicochetMechanic).
 */

// Walls and wall doors: Tunnel, Cave and Hut Walls, Hut Interior, Vault and
// Shed Doors.
const WALL_CHARS = new Set(['-', 'I', '}', '≡', '█', '[', ']', '▄']);

// Variants that can be broken but stand as a wall or a target until they are.
const STOPPING_VARIANTS = new Set(['alcove_seal', 'barricade_ice', 'race_button', 'spawn_vent']);

// Indestructible variants that are scenery, not wall.
const PASSABLE_VARIANTS = new Set(['zenith_cairn', 'electric_pole']);

const CRYSTAL = '*';

/** Does this bolt fly through `obj` as if it weren't there? */
export function boltPassesThrough(proj, obj) {
  if (!proj.passesObjects) return false;
  if (obj.puzzleSignal || obj.data?.shotOnly || obj.data?.manaGem || obj.char === CRYSTAL) return false;
  if (obj.bulletInteraction?.startsWith('pass-through')) return false;
  if (obj.typeId) {
    if (STOPPING_VARIANTS.has(obj.typeId)) return false;
    return !obj.indestructible || PASSABLE_VARIANTS.has(obj.typeId);
  }
  return !WALL_CHARS.has(obj.char);
}
