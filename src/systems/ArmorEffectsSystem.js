/**
 * ArmorEffectsSystem.js
 *
 * Per-frame world effects produced by whatever armor the player is wearing:
 * the elemental robes' particle aura and dodge-roll status pulse, the Moss
 * Cloak's stealth state machine.
 *
 * These lived on InventorySystem because that is where `equippedArmor` is
 * stored, but they are live behavior — particles, status effects, water-state
 * mutation, damage ticks — not inventory bookkeeping. InventorySystem owns
 * what the player has; this owns what the worn piece does each frame.
 *
 * Every method bails immediately unless the relevant piece is equipped, so each
 * can be called unconditionally from the EXPLORE update.
 */

import { GRID } from '../game/GameConfig.js';
import { makeAuraParticle } from './WorldEffectsSystem.js';
import { tagInteriorPlane } from './PlaneSystem.js';
import { enemyInRadius } from './enemyHitTest.js';
import { isRollingThisFrame } from './PlayerDodgeRollSystem.js';

// How far from a Moss-Cloaked player any memory mark is kept.
const MOSS_MARK_CLEARANCE = GRID.CELL_SIZE * 2.5;

export class ArmorEffectsSystem {
  constructor(game) {
    this.game = game;
  }

  // Armor Flavor: putting a piece on floats its family's word ('SPEED+',
  // 'HEAVY', 'STURDY') above the player in the family's color, the way a
  // damage number floats. It evokes how the piece feels, never its numbers —
  // the written choice is not to show stat panels (docs/adr/BACKLOG.md).
  // Fired by InventorySystem.equipArmor, the one equip choke point.
  announceFlavor(item) {
    const flavor = item?.data?.flavor;
    const player = this.game.player;
    if (!flavor || !player) return;
    this.game.combatSystem.createDamageNumber(
      flavor.word, player.position.x, player.position.y - GRID.CELL_SIZE, flavor.color, 1, 1.2
    );
  }

  // Sturdy Grip: bone armor keeps anything from leaving the player's hands —
  // a disarm (zap/stun lock, a thief's snatch) or a Monkey's satchel grab
  // drops nothing. Each time it holds, its Passive Indicator floats in the
  // family's color. Returns true when the drop is prevented.
  holdsGrip() {
    const flavor = this.game.inventorySystem.equippedArmor?.data?.flavor;
    const player = this.game.player;
    if (!flavor?.gripIndicator || !player) return false;
    this.game.combatSystem.createDamageNumber(
      flavor.gripIndicator, player.position.x, player.position.y - GRID.CELL_SIZE, flavor.color, 1, 1.2
    );
    return true;
  }

  // Splinter: bone armor that a landed melee hit broke (PlayerDamageSystem sets
  // player.splinterPending) is destroyed — gone from the slot, not returned to
  // inventory. 'SPLINTER' floats in the piece's Armor Flavor color.
  updateSplinter() {
    const game = this.game;
    const player = game.player;
    if (!player?.splinterPending) return;
    player.splinterPending = false;

    const inventory = game.inventorySystem;
    const armor = inventory.equippedArmor;
    if (!armor?.data?.splinterChance) return;

    inventory.equippedArmor = null;
    inventory.applyEquipmentEffectsToPlayer(player);
    game.combatSystem.createDamageNumber(
      'SPLINTER', player.position.x, player.position.y - GRID.CELL_SIZE,
      armor.data.flavor?.color ?? armor.data.color, 1, 1.2
    );
    game.audioSystem?.playSFX?.('armor_splinter');
    game.menuSystem?.updateUI?.();
  }

  // Elemental robe aura: ambient particle emission plus a one-per-room status
  // pulse on the first frame of a dodge roll.
  updateRobeAura(deltaTime, player, currentRoom, particles) {
    const armorData = this.game.inventorySystem.equippedArmor?.data;
    const auraType = armorData?.particleAura;
    if (!auraType) return;

    const cx = player.position.x + 8;
    const cy = player.position.y + 8;

    // Ambient particle emission — only while charge is available (or for non-pulse robes)
    const chargeSpent = armorData.rollPulse && player._auraRollPulseUsed;
    if (!chargeSpent) {
      player._auraParticleTimer = (player._auraParticleTimer || 0) + deltaTime;
      const emitInterval = auraType === 'shock' ? 0.07 : auraType === 'shadow' ? 0.12 : 0.10;
      if (player._auraParticleTimer >= emitInterval) {
        player._auraParticleTimer = 0;
        const p = makeAuraParticle(cx, cy, auraType);
        if (p) particles.push(tagInteriorPlane(this.game, p));
      }
    }

    // Roll pulse: triggers on the first frame of a dodge roll, once per room.
    // A blink pulses where it lands.
    if (!armorData.rollPulse || !currentRoom?.enemies) return;

    const isRolling = isRollingThisFrame(player);
    const rollJustStarted = isRolling && !player._lastAuraDodgeActive;

    if (rollJustStarted && !player._auraRollPulseUsed) {
      player._auraRollPulseUsed = true;

      const radius = (armorData.rollPulseRadius || 3) * 16;
      const duration = armorData.rollPulseDuration || 2.0;

      for (const enemy of this.game._activeEnemies()) {
        if (enemy.hp <= 0) continue;
        if (enemyInRadius(enemy, cx, cy, radius, 8)) {
          enemy.applyStatusEffect(armorData.rollPulse, duration);
        }
      }

      // Radial blast — particles spread outward in all directions
      const blastCount = 20;
      for (let i = 0; i < blastCount; i++) {
        const angle = (i / blastCount) * Math.PI * 2;
        const speed = 80 + Math.random() * 80;
        const p = makeAuraParticle(cx, cy, auraType);
        if (p) {
          p.vx = Math.cos(angle) * speed;
          p.vy = Math.sin(angle) * speed;
          p.life = 0.4 + Math.random() * 0.3;
          p.maxLife = p.life;
          particles.push(tagInteriorPlane(this.game, p));
        }
      }
    }

    player._lastAuraDodgeActive = isRolling;
  }

  // Moss Cloak 𐤒 stealth state machine. Armed when a roll of any kind ends (a
  // blink and Green Ranger's slide included); becomes active when the player stops issuing WASD input.
  // Any WASD held cancels: the keyboard's, or the keys a Spell holds for the
  // player (FIGHT, CHOP/MINE/HARVEST), which reach the movement path as this
  // frame's player.inputState (set before this runs). Reading the keyboard
  // alone, a FIGHT roll armed the cloak and the walk that followed never
  // cancelled it, so the player crossed the room as a shrub.
  updateMossCloak() {
    const game = this.game;
    const player = game.player;
    const cloakEquipped = game.inventorySystem.equippedArmor?.data?.mossCloak === true;
    const rolling = player.dodgeRoll.active || player.continuousRollActive;
    if (cloakEquipped) {
      const moving = player.inputState;
      const wasdHeld = game.keys.w || game.keys.a || game.keys.s || game.keys.d
        || moving.up || moving.down || moving.left || moving.right;
      if (player.dodgeRoll.justEnded || (player._lastDodgeActive && !rolling)) {
        player.mossCloakArmed = true;
      }
      player._lastDodgeActive = rolling;
      if (wasdHeld || rolling) {
        player.mossCloakArmed = false;
        player.mossCloakActive = false;
      } else if (player.mossCloakArmed) {
        player.mossCloakActive = true;
        this._clearMemoryMarksFromCloak(player);
      }
    } else {
      player.mossCloakArmed = false;
      player.mossCloakActive = false;
      player._lastDodgeActive = rolling;
    }
  }

  // While the cloak holds, no memory mark may sit on the bush. A mark is laid
  // where sight last put the player — and Search leads it by the target's
  // velocity, so a mark made mid-roll lands where the roll ends — which sent
  // every searcher walking straight into the shrub it could not see. Any mark
  // inside MOSS_MARK_CLEARANCE is pushed out along the line from the player
  // toward its enemy, so the searcher arrives short of the player on its own
  // side instead of bumping into it. Run every active frame, not only on the
  // roll's end, because a mark can still be laid after it: Alert resolves a
  // sighting stamped during the roll on its next decision frame.
  _clearMemoryMarksFromCloak(player) {
    for (const enemy of this.game._activeEnemies()) {
      const mark = enemy.lastKnownPosition;
      if (!mark || enemy.target !== player) continue;
      const mdx = mark.x - player.position.x;
      const mdy = mark.y - player.position.y;
      if (mdx * mdx + mdy * mdy >= MOSS_MARK_CLEARANCE * MOSS_MARK_CLEARANCE) continue;
      let ux = enemy.position.x - player.position.x;
      let uy = enemy.position.y - player.position.y;
      let len = Math.sqrt(ux * ux + uy * uy);
      if (len < 1) { ux = mdx; uy = mdy; len = Math.sqrt(ux * ux + uy * uy); }
      if (len < 1) { ux = 1; uy = 0; len = 1; }
      enemy.lastKnownPosition = {
        x: player.position.x + (ux / len) * MOSS_MARK_CLEARANCE,
        y: player.position.y + (uy / len) * MOSS_MARK_CLEARANCE,
      };
    }
  }
}
