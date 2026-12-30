/**
 * Magic passage — which Background Objects a Magic Attack passes through.
 *
 * The rule for every Magic Attack, the player's and an Enemy's alike: it
 * ignores the scenery an arrow or a bullet would stop at (rocks, trees, crates,
 * chests, furniture) and leaves it as it was. Walls still stop it, and so does
 * anything built to be struck by a shot: puzzle signals, Barricade Targets,
 * Race Buttons, Spawn Vents, Crystals (which reflect it). Objects every
 * projectile already flies over (grass, water, Mana Gems) keep their own
 * handling.
 *
 * A projectile is a Magic Attack when it carries `magic: true`, set where it is
 * built: Enemy magic missiles (magicMissiles.js), the bare staff's missile
 * (MagicSystem), a swingBolt (WeaponEffectsSystem), the transmutation bolt
 * (Item.js). A new magic projectile sets the flag and gets the rule. A spell
 * that resolves as a blast hands its objects to `objectsMagicStrikes` first.
 *
 * Collision-map walls are not judged here: every projectile meets those first,
 * in CombatSystem (WallRicochetMechanic).
 */

// Walls and wall doors: Tunnel, Cave and Hut Walls, Hut Interior, Vault and
// Shed Doors.
const WALL_CHARS = new Set(['-', 'I', '}', '≡', '█', '[', ']', '▄']);

// Variants that can be broken but stand as a wall or a target until they are.
const STOPPING_VARIANTS = new Set(['alcove_seal', 'barricade_ice', 'race_button', 'spawn_vent']);

// Indestructible variants that are scenery, not wall.
const PASSABLE_VARIANTS = new Set(['zenith_cairn', 'electric_pole']);

const CRYSTAL = '*';

/** Does this projectile fly through `obj` as if it weren't there? */
export function magicPassesThrough(proj, obj) {
  return !!proj.magic && !magicStrikes(obj);
}

/** The objects a spell's blast acts on; the scenery it leaves alone is dropped. */
export function objectsMagicStrikes(objects) {
  return objects.filter(magicStrikes);
}

function magicStrikes(obj) {
  if (obj.puzzleSignal || obj.data?.shotOnly || obj.data?.manaGem || obj.char === CRYSTAL) return true;
  if (obj.bulletInteraction?.startsWith('pass-through')) return true;
  if (obj.typeId) {
    if (STOPPING_VARIANTS.has(obj.typeId)) return true;
    return !!obj.indestructible && !PASSABLE_VARIANTS.has(obj.typeId);
  }
  return WALL_CHARS.has(obj.char);
}
