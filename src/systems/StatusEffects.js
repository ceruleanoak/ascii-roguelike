// StatusEffects — the one Status Effect model the player and every enemy
// share (GLOSSARY: Status Effect, Pip). One declaration table, one apply, one
// tick, one clear. The carrier layers on top only add what is genuinely
// carrier-specific:
//   - EnemyStatusEffects.js — DoT damage straight to hp, Frozen's lock
//     duration and thaw shudder, the stun/zap item jolt.
//   - StatusEffectSystem.js — DoT damage through takeDamage (immunity and
//     i-frames), Frozen and the struggle out of it, the pip speed tables.
//
// Before this, the player tracked burn/poison/wet as loose fields with their
// own apply methods, held four other statuses in a separate table, and the
// enemy had a third shape again. Sources written against one side silently
// no-op'd on the other (#166: potions, steam scald, and poisoned water never
// burned or poisoned the player), and the two tick loops disagreed on rules
// nobody had decided (enemy DoT re-application reset the tick timer, so an
// enemy standing in poisoned water re-applied poison every frame and never
// took a tick).
//
// Where the two carriers still differ, the difference is data in the table
// below — side by side, where it can be seen and decided on — not a second
// code path.

import { PHYSICS } from '../game/GameConfig.js';
import { cancelParry } from '../entities/enemyMechanics/ParryMechanic.js';

export const MAX_PIPS = 3; // every stackable effect's Pip cap

// Movement multiplier per zap pip, shared by both carriers. Pip 3 is the
// lock — the carrier layers stop movement outright there.
export const ZAP_PIP_SPEED = [1, 0.6, 0.35, 0];

// Movement multiplier per freeze pip, shared by both carriers. Pip 3 is
// Frozen — the carrier layers stop movement outright there.
export const FREEZE_PIP_SPEED = [1, 0.5, 0.3, 0];

// Seconds each zap pip below the hit's own takes to drain (the cooldown).
const ZAP_PIP_DECAY = 1.0;

// Movement multiplier per goo pip, shared by both carriers. Goo never locks:
// even pip 3 is a crawl, not a stop, so the way out of the slime stays open.
export const GOO_PIP_SPEED = [1, 0.2, 0.14, 0.08];

// Player movement multiplier per bat latched on (player.activeSappingBats,
// up to 3). Bat sap slows, never locks — the latched bats ride along on the
// player's position, so walking off drags them with you.
export const SAP_BAT_SPEED = [1, 0.6, 0.45, 0.3];

// Seconds of unbroken slime contact per extra goo pip, and per pip drained
// once out of it. Stepping off resets the count, so the climb only happens to
// a body that stays in the slime. Enemy status timers tick in double-seconds
// (Enemy.update runs at ENEMY_TIMER_RATE), so the enemy's slot is authored
// at the rate's multiple to keep both carriers on the same real 2s beat.
const GOO_CONTACT_STACK = 2.0;
const ENEMY_GOO_CONTACT_STACK = GOO_CONTACT_STACK * PHYSICS.ENEMY_TIMER_RATE;

// Every Status Effect, and the fields each carrier's slot starts with. A
// carrier missing from an entry can't carry that effect: applying it is an
// authoring error and says so, once. All slots also get `active`/`duration`.
//
//   stacks         — Pip track (0–3). Present = the effect counts pips.
//   damage/tickRate/tickTimer — damage over time: `damage` every `tickRate`s.
//   stackTickRate  — tickRate becomes stackTickRate / pips (poison speeds up).
//   pipTickRates   — explicit tickRate per pip ([unused, pip1, pip2, pip3]);
//                    overrides stackTickRate's division when a stage needs
//                    its own pace (player poison's slow pip 1).
//   decayInterval  — on expiry, lose one pip and buy this much more time
//                    instead of falling off all at once.
//   durationPerStack — the applied duration is multiplied by the pip count.
//                    The default stage for any Pip track with no stage
//                    mechanic of its own: each pip makes it last longer.
//   immunity       — carrier field that refuses the effect outright.
//   cooldown       — while active, the effect can't be re-applied: its pips
//                    are a cooldown draining toward the next application.
//   contactStack/contactTime/inContact — lingering stacks: every application
//                    marks `inContact`, and each `contactStack`s of contact
//                    on consecutive frames adds a pip. A frame without an
//                    application resets `contactTime`.
const STATUS_EFFECTS = {
  burn: {
    // Enemy burn's first ignite lasts at least 5s — the slot's original
    // starting duration, kept as-is.
    enemy: { duration: 5, damage: 1, tickRate: 1.25, tickTimer: 0, stacks: 0, durationPerStack: true }, // ~4 ticks of 1 over 5s
    player: { damage: 1, tickRate: 1.5, tickTimer: 0, stacks: 0, durationPerStack: true }
  },
  poison: {
    // Each pip ticks faster, and pips drain one at a time. Same stages on
    // both sides. The player's pip 1 — what standing in poisoned water holds
    // — is a slow 4s tick; pips 2–3 keep the earlier 0.75s/0.5s pace.
    enemy: { damage: 1, tickRate: 3.0, tickTimer: 0, stacks: 0, stackTickRate: 3.0, decayInterval: 3.0 },
    player: { damage: 1, tickRate: 4.0, tickTimer: 0, stacks: 0, stackTickRate: 1.5, pipTickRates: [null, 4.0, 0.75, 0.5], decayInterval: 3.0 }
  },
  freeze: {
    // Pip track on both sides: each ice hit adds a pip, pips 1–2 slow
    // (FREEZE_PIP_SPEED), pip 3 is Frozen. Entering Frozen sets the lock's
    // duration in each carrier layer (EnemyStatusEffects / StatusEffectSystem);
    // the enemy's `shuddering` marks the thaw flash in a lock's last moments.
    enemy: { shuddering: false, stacks: 0 },
    player: { stacks: 0 },
    immunity: 'freezeImmune'
  },
  // Stun: a lock + disarm, on both sides. `disarm` (player) marks a held
  // item waiting to be knocked loose (StatusEffectSystem.applyPlayerDisarm).
  stun: { enemy: { stacks: 0, durationPerStack: true }, player: { stacks: 0, disarm: false, durationPerStack: true } },
  // Electric Pip track: pips 1–2 slow (ZAP_PIP_SPEED), pip 3 locks and
  // disarms. Once zapped, a body can't be zapped again until the pips drain:
  // the hit's pip holds for its duration, then one pip per ZAP_PIP_DECAY.
  // Wet holds the timer (out of the water — standing in water grounds it).
  // A zapped body is not itself a source of current.
  zap: {
    enemy: { stacks: 0, decayInterval: ZAP_PIP_DECAY, cooldown: true },
    player: { stacks: 0, disarm: false, decayInterval: ZAP_PIP_DECAY, cooldown: true }
  },
  sleep: { enemy: { stacks: 0, durationPerStack: true } }, // tiers read by Enemy.isFullyAsleep/getSpeedMultiplier
  charm: { enemy: { stacks: 0, durationPerStack: true } },
  // Pips synced to wetPipCount (PhysicsSystem). The enemy's dotElapsed drives
  // the slime-only wet DoT (EnemyStatusEffects.updateStatusEffects).
  wet: { enemy: { stacks: 0, dotElapsed: 0 }, player: { stacks: 0 } },
  knockback: { enemy: {} },
  // Enemy: attacks miss (0 damage). Player: a Pip track — each pip closes
  // vision in tighter (the cave-fog overlay — drawVisionFogOverlay in
  // torchLight.js).
  blind: { enemy: {}, player: { stacks: 0 } },
  // Player: veer is how far the path is bent right now, in radians, drifting
  // to veerTarget until veerTimer runs out (PlayerInputSystem.tickDizzyVeer).
  dizzy: { enemy: { stacks: 0, durationPerStack: true }, player: { stacks: 0, durationPerStack: true, veer: 0, veerTarget: 0, veerTimer: 0 } },
  // Pip track on both sides: each pip slows harder (GOO_PIP_SPEED), and
  // staying in slime climbs a pip every GOO_CONTACT_STACK s. Pips drain one
  // per decayInterval once the last contact's hold runs out. The player also
  // can't dodge roll while gooey.
  goo: {
    enemy: { stacks: 0, decayInterval: ENEMY_GOO_CONTACT_STACK, contactStack: ENEMY_GOO_CONTACT_STACK, contactTime: 0, inContact: false },
    player: { stacks: 0, decayInterval: GOO_CONTACT_STACK, contactStack: GOO_CONTACT_STACK, contactTime: 0, inContact: false },
    immunity: 'slimeImmune'
  },
  slimeBoost: { player: { speedMult: 2.0 } }, // slime puddle while wearing the slime suit; matches the slime enemy's 2x
  // Hexed: the HEX spell's per-enemy cooldown. No effect of its own, no pips
  // and no blink; the Hex it marks is a Status Effect of its own (HexSystem).
  hexed: { enemy: { cooldown: true } }
};

/**
 * Apply DoT `effect` for exactly `ticks` ticks — a fresh ignite skips the
 * slot's starting duration (enemy burn's 5s first ignite). A DoT's tick lands
 * as its timer runs out, so `ticks` tickRates of time is exactly `ticks`
 * ticks. Already-running DoTs keep their longer time. Goes through the
 * entity's own applyStatusEffect when it has one, so carrier rules still hold.
 */
export function applyDotTicks(entity, effect, ticks) {
  const slot = entity.statusEffects?.[effect];
  if (!slot || slot.tickRate === undefined) return null;
  const wasActive = slot.active;
  const seconds = ticks * slot.tickRate;
  if (entity.applyStatusEffect) entity.applyStatusEffect(effect, seconds);
  else applyStatusEffect(entity, effect, seconds);
  if (!wasActive && slot.active) slot.duration = seconds;
  return slot;
}

// Which carrier built each table, so clear/tick can restore the right
// defaults without every caller having to say.
const tableCarrier = new WeakMap();

// One console.error per carrier+effect, not one per frame.
const unsupportedWarned = new Set();

/** A fresh `statusEffects` table for `carrier` ('player' | 'enemy'). */
export function createStatusEffects(carrier) {
  const table = {};
  for (const [name, decl] of Object.entries(STATUS_EFFECTS)) {
    if (decl[carrier]) table[name] = { active: false, duration: 0, ...decl[carrier] };
  }
  tableCarrier.set(table, carrier);
  return table;
}

// Removes an effect from the enemy's round-robin blink/pip order. Carriers
// without an order (the player) are a no-op. StatusEffectVisuals also
// live-filters by `.active` as a backstop.
export function clearEffectOrder(entity, effect) {
  const order = entity.effectApplicationOrder;
  if (!order) return;
  const idx = order.indexOf(effect);
  if (idx !== -1) order.splice(idx, 1);
}

/** True when `entity`'s declared immunity field refuses `effect` outright. */
export function hasStatusImmunity(entity, effect) {
  const immunity = STATUS_EFFECTS[effect]?.immunity;
  return !!(immunity && entity[immunity]);
}

/**
 * Apply `effect` for `duration`. Returns the slot, or null if the entity can't
 * carry it (or is immune, or it's a cooldown effect still running). `pips` raises the Pip track to at least that level
 * — the shape for per-frame refreshers and all-at-once hits; without it a
 * stackable effect gains one pip per application. Duration is last-hit-wins
 * (Math.max), never additive.
 */
// A stacking DoT's tickRate at its current pip count.
function pipTickRate(slot) {
  const pips = Math.max(1, slot.stacks);
  return slot.pipTickRates?.[pips] ?? slot.stackTickRate / pips;
}

export function applyStatusEffect(entity, effect, duration = 3.0, pips = null) {
  const slot = entity.statusEffects?.[effect];
  if (!slot) {
    const carrier = tableCarrier.get(entity.statusEffects) ?? entity.constructor?.name;
    const key = `${carrier}:${effect}`;
    if (!unsupportedWarned.has(key)) {
      unsupportedWarned.add(key);
      console.error(
        `[status-effects] ${carrier} can't carry '${effect}' — applyStatusEffect('${effect}') no-ops. ` +
        `Declare it for this carrier in STATUS_EFFECTS (StatusEffects.js) or route the source elsewhere (known-bugs #166).`
      );
    }
    return null;
  }

  if (hasStatusImmunity(entity, effect)) return null;
  // A cooldown effect refuses re-application until it has fully drained.
  if (slot.cooldown && slot.active) return null;

  const wasActive = slot.active;
  slot.active = true;
  // A DoT's first tick lands one tickRate after it starts; re-applying while
  // it's already burning doesn't push the next tick back.
  if (slot.tickRate !== undefined && !wasActive) slot.tickTimer = slot.tickRate;

  if (slot.stacks !== undefined) {
    slot.stacks = pips == null
      ? Math.min(MAX_PIPS, slot.stacks + 1)
      : Math.max(slot.stacks, Math.min(MAX_PIPS, pips));
    if (slot.stackTickRate !== undefined) {
      slot.tickRate = pipTickRate(slot);
      // A pip that speeds the DoT up doesn't wait out the slower timer.
      slot.tickTimer = Math.min(slot.tickTimer, slot.tickRate);
    }
    if (!wasActive && entity.effectApplicationOrder) entity.effectApplicationOrder.push(effect);
  }
  if (slot.contactStack !== undefined) slot.inContact = true;

  const effectiveDuration = slot.durationPerStack && slot.stacks ? duration * slot.stacks : duration;
  slot.duration = Math.max(slot.duration, effectiveDuration);
  // A stun or knockback breaks a parry winding up or open (ParryMechanic).
  if (effect === 'stun' || effect === 'knockback') cancelParry(entity);
  return slot;
}

/**
 * End `effect` now: inactive, zero time, zero pips, every other field back to
 * the carrier's declared default. Safe on any entity and any effect name.
 */
export function clearStatusEffect(entity, effect) {
  const slot = entity.statusEffects?.[effect];
  if (!slot) return;
  const defaults = STATUS_EFFECTS[effect]?.[tableCarrier.get(entity.statusEffects)];
  if (defaults) Object.assign(slot, defaults);
  slot.active = false;
  slot.duration = 0;
  if (slot.stacks !== undefined) slot.stacks = 0;
  if (slot.tickTimer !== undefined) slot.tickTimer = 0;
  clearEffectOrder(entity, effect);
}

// Lingering contact climbs the Pip track: `inContact` is set by every
// application and consumed here, so contact on consecutive frames adds up and
// one frame off the source starts the count over. A new pip lands with the
// hold of the application that kept it going, so it doesn't decay at once.
function tickContactStack(slot, deltaTime) {
  if (!slot.inContact) { slot.contactTime = 0; return; }
  slot.inContact = false;
  slot.contactTime += deltaTime;
  if (slot.contactTime < slot.contactStack) return;
  slot.contactTime -= slot.contactStack;
  slot.stacks = Math.min(MAX_PIPS, slot.stacks + 1);
}

/**
 * Count every active effect down by `deltaTime`: DoT ticks, pip decay, expiry.
 * Returns the DoT ticks that fired as `[{ effect, damage }]` — resolving them
 * into damage is the carrier's job. Optional `hooks` let a carrier bend the
 * countdown for one of its own sub-states:
 *   holdsTimer(effect, slot) — true = don't count this one down this frame
 *   afterCountdown(effect, slot) — runs after the countdown, before expiry
 *   onExpire(effect, slot) — runs just before the slot is cleared
 */
export function tickStatusEffects(entity, deltaTime, hooks = {}) {
  const dotTicks = [];
  for (const [effect, slot] of Object.entries(entity.statusEffects)) {
    if (!slot.active) continue;

    if (!hooks.holdsTimer?.(effect, slot)) slot.duration -= deltaTime;

    if (slot.contactStack !== undefined) tickContactStack(slot, deltaTime);

    if (slot.tickRate !== undefined) {
      slot.tickTimer -= deltaTime;
      if (slot.tickTimer <= 0) {
        slot.tickTimer = slot.tickRate;
        dotTicks.push({ effect, damage: slot.damage });
      }
    }

    hooks.afterCountdown?.(effect, slot);
    if (slot.duration > 0) continue;

    if (slot.decayInterval !== undefined && slot.stacks > 1) {
      slot.stacks -= 1;
      if (slot.stackTickRate !== undefined) slot.tickRate = pipTickRate(slot);
      slot.duration = slot.decayInterval;
      continue;
    }
    hooks.onExpire?.(effect, slot);
    clearStatusEffect(entity, effect);
  }
  return dotTicks;
}
