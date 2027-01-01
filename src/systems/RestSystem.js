import { Player } from '../entities/Player.js';
import { GRID } from '../game/GameConfig.js';

// RestSystem — the player rebuild that happens on every REST entry.
// Game.enterRestState() always replaces `game.player` with a brand-new
// Player, so most stats reset to base by construction; this is where the
// carry-over exceptions (magic meter, cursed-run wound, fairy maxHp
// blessing) live, instead of piling more inline logic into main.js.
export const RestSystem = {
  /**
   * Rebuilds game.player for a REST entry (normal south-exit return or the
   * REST side of a revive), carrying forward the few things meant to
   * survive the rebuild. Not called on a full death — Player.reset() at
   * 'run' scope already restores base state before enterRestState runs, so
   * a dead run correctly does NOT carry a stale bonus through.
   */
  rebuildForRest(game) {
    // Capture magic-meter state from prior player before reconstructing.
    // Cleared by the true-game-over reset block, so death wipes it correctly.
    // Only a meter holding something earned is carried: stamping a blank one
    // from a dead run re-populated _savedMagicMeter after the reset nulled it.
    // Earned doesn't mean active — a Red Warrior's first slot (well or Mana
    // Potion) sits under their -1 with the meter still dark, and has to
    // survive REST to ever count toward lighting it.
    const meter = game.player?.magicMeter;
    const meterEarned = !!(meter?.active || meter?.slots?.length || meter?.potionSlotGranted);
    const savedMagicMeter = meterEarned
      ? { ...meter }
      : game._savedMagicMeter ?? null;

    // A decayed REST no longer heals. Read off the outgoing Player, same as
    // the magic meter above, because the rebuild below is what does the healing.
    const carriedHp = game.cursedRunSystem.carryRestHp(game, game.player);
    const priorPlayer = game.player;

    // Create player just below the "E X P L O R E" label (text centre =
    // 4.5 * CELL_SIZE), offset 2 tiles lower than the label-relative spawn point
    const centerX = GRID.WIDTH / 2;
    const spawnY = GRID.CELL_SIZE * 5.5 + GRID.CELL_SIZE * 2;
    game.player = new Player(centerX, spawnY);
    game.player.godMode = game.cheatMenu.godMode;
    this.carryMaxHp(game.player, priorPlayer);
    game.player.hp = carriedHp !== null ? carriedHp : game.player.maxHp;
    if (savedMagicMeter) {
      game.player.magicMeter = savedMagicMeter;
      game._savedMagicMeter = savedMagicMeter;
    }
  },

  /**
   * A fairy's or fountain's maxHp blessing is a permanent-for-the-run
   * upgrade, not a per-dive one — carry it onto every freshly rebuilt
   * player, or the next room quietly refunds it back to base and "FEELING
   * HEARTY?" (FountainSystem) does nothing lasting. Called from
   * rebuildForRest and from enterExploreState, which rebuild the Player on
   * each REST entry and each EXPLORE room.
   */
  carryMaxHp(newPlayer, priorPlayer) {
    const priorMaxHp = priorPlayer?.maxHp;
    if (typeof priorMaxHp === 'number' && priorMaxHp > newPlayer.maxHp) {
      newPlayer.maxHp = priorMaxHp;
      // priorMaxHp already includes any equipped hearts' bonus — carry the
      // record of it too, or the next equipment pass adds it a second time.
      newPlayer.passiveMaxHpBonus = priorPlayer.passiveMaxHpBonus;
      newPlayer.bossMaxHpBonus = priorPlayer.bossMaxHpBonus;
      newPlayer.zenithMaxHpBonus = priorPlayer.zenithMaxHpBonus;
      newPlayer.characterMaxHpBonus = priorPlayer.characterMaxHpBonus;
    }
  }
};
