import { NeutralCharacter } from './NeutralCharacter.js';

// His only words, whatever happens. Same all-caps DialogueBox voice as every
// other NPC.
const LINES = ['GRUMBLE, GRUMBLE.'];

const FISH_CHAR = '∝';
// Coins dropped for each Fish he takes.
const COINS_PER_FISH = 3;

/**
 * GrumblingGoblin — the goblin who sits in a Dry Pocket of the Drowned Warren.
 * Not the hostile 'G' Goblin enemy, and not the Cavern's FriendlyGoblin: he
 * gives nothing for nothing. Each time he speaks to a player carrying a Fish,
 * he takes one and drops coins at his feet. He says the same thing either
 * way, so what he wants is for the player to find out.
 *
 * Speech goes through the DialogueSystem protocol (getDialogueLines + SPACE in
 * talk range). A Frog only hears his Frog Line, which runs no trade.
 */
export class GrumblingGoblin extends NeutralCharacter {
  constructor(x, y) {
    super('G', '#8a9a5b', x, y);
  }

  getDialogueLines(game) {
    if (game.inventorySystem?.removeOneConsumable(FISH_CHAR)) {
      this._dropCoins(game);
      game.menuSystem?.updateUI?.();
    }
    return LINES;
  }

  _dropCoins(game) {
    for (let i = 0; i < COINS_PER_FISH; i++) {
      // Fan them across his south side, toward the player rather than the wall.
      const angle = Math.PI * (0.2 + 0.6 * (i / (COINS_PER_FISH - 1)));
      game.lootSystem.spawnIngredientDrop('c', this.position.x, this.position.y, angle, this);
    }
    game.audioSystem?.playSFX('coin_plink');
  }

  update(dt, game) {
    super.update(dt); // pulse animation
    this.updateTalkIndicator(game);
  }
}
