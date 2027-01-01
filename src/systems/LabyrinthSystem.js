import { GRID } from '../game/GameConfig.js';
import { CHARACTER_TYPES } from '../data/characters.js';
import { BackgroundObject } from '../entities/BackgroundObject.js';
import { Captive } from '../entities/Captive.js';
import { Item } from '../entities/Item.js';
import { createCharacterLoadout } from './characterLoadout.js';
import { HERO_CELL_CENTER, findChestCell } from './labyrinthFloors.js';
import { planeOf, tagLootLayer } from './PlaneSystem.js';

const C = GRID.CELL_SIZE;

// What a Familiar Chest holds when it has no Lost Loadout to give back: the
// heroes' Starter Weapons, or something that changes a run.
const GAME_CHANGERS = ['🜛', ']', '⬢']; // Mana Potion, Tesla Coil, Onyx Hammer
const BOTTOM_HERO = 'gray';

const chestFallbacks = () => [
  ...Object.values(CHARACTER_TYPES).map(type => type.starterWeapon).filter(Boolean),
  ...GAME_CHANGERS,
];

/**
 * Who and what the Gray's Labyrinth holds (claudedocs/gray-dungeon.md): the
 * heroes missing from the roster, each caged in a cell, and the Familiar
 * Chests on the ways to the cells. The maze itself is labyrinthGraph.js, its
 * floors labyrinthFloors.js.
 *
 * Per-visit state lives on the D-room's interiorState (`cellHeroes`,
 * `familiarChests`), so it lives and dies with the Dungeon. Lost Loadouts are
 * the run's (`game.lostLoadouts`).
 */
export class LabyrinthSystem {
  constructor(game) {
    this.game = game;
  }

  /** This D-room's state when its Dungeon is a Labyrinth, else null. */
  get state() {
    const state = this.game.dungeonSystem.interiorState;
    return state?.graph?.shape === 'labyrinth' ? state : null;
  }

  /**
   * On every way in: a hero no longer missing leaves their cell, and one lost
   * since the last visit is held in an empty one. The first call also lays the
   * Familiar Chests, which then stay where they are.
   */
  refreshCells() {
    const { state } = this;
    if (!state) return;
    const missing = this._missingHeroes();
    for (const [cell, hero] of Object.entries(state.cellHeroes)) {
      if (!missing.includes(hero)) delete state.cellHeroes[cell];
    }
    const cells = Object.keys(state.graph.nodes).filter(id => state.graph.nodes[id].kind === 'heroCell');
    const bottom = this._bottomCell(state.graph);
    const empty = cells.filter(cell => !state.cellHeroes[cell]);
    // Feral Gray is kept on the bottom floor. Anyone else is held there only
    // when every other cell is taken, so the breakout finds it empty.
    const unheld = missing.filter(hero => !Object.values(state.cellHeroes).includes(hero));
    unheld.sort((a, b) => (b === BOTTOM_HERO) - (a === BOTTOM_HERO));
    for (const hero of unheld) {
      const others = empty.filter(cell => cell !== bottom);
      const pool = (hero === BOTTOM_HERO && empty.includes(bottom)) || !others.length ? empty.filter(cell => cell === bottom) : others;
      if (!pool.length) continue;
      const cell = pool[Math.floor(Math.random() * pool.length)];
      empty.splice(empty.indexOf(cell), 1);
      state.cellHeroes[cell] = hero;
    }
    if (!state.familiarChests) state.familiarChests = this._layChests(state, cells);
    for (const cell of cells) {
      if (state.floors[cell]) this._holdHero(state.floors[cell]);
    }
  }

  /** Puts a freshly built floor's hero or Familiar Chest on it (DungeonFloorGenerator.generateNode). */
  furnish(floor, gen) {
    const { state } = this;
    if (!state) return;
    if (floor.kind === 'heroCell') this._holdHero(floor);
    if (!state.familiarChests?.[floor.nodeId]) return;
    const cell = findChestCell(gen, floor);
    if (!cell) return;
    const chest = new BackgroundObject('⊞', cell.col * C, cell.row * C);
    chest.familiarChest = true;
    floor.backgroundObjects.push(chest);
  }

  /** The color of the hero a staircase's trail leads to; null off every trail, or when that cell is empty. */
  trailColor(descent) {
    const hero = descent.trailTo && this.state?.cellHeroes[descent.trailTo];
    return hero ? CHARACTER_TYPES[hero].color : null;
  }

  /**
   * A caged hero joins the roster again: unhurt and with everything they had
   * learned, but only their Starter Weapon. Their gear is a Lost Loadout.
   */
  rescue(hero) {
    const { game, state } = this;
    const dead = game.deadCharacters.indexOf(hero);
    if (dead !== -1) game.deadCharacters.splice(dead, 1);
    game.characterSystem.unlockCharacter(hero);

    const loadouts = game.inventorySystem.characterInventories;
    const before = loadouts[hero];
    if (before) {
      const { manaState, trainedWeapons, armorTraining, bossMaxHp, zenithMaxHp } = before;
      loadouts[hero] = { ...createCharacterLoadout(hero), manaState, trainedWeapons, armorTraining, bossMaxHp, zenithMaxHp };
    }
    if (!state) return;
    for (const [cell, held] of Object.entries(state.cellHeroes)) {
      if (held === hero) delete state.cellHeroes[cell];
    }
  }

  /**
   * Keeps what the hero who just fell was carrying and wearing, before the
   * handoff wipes it (CharacterSystem.respawnNextCharacter). Nothing but a
   * Starter Weapon isn't worth keeping.
   */
  recordLostLoadout() {
    const { game } = this;
    const hero = game.activeCharacterType;
    const inv = game.inventorySystem;
    const items = [...game.player.quickSlots, inv.equippedArmor, ...inv.equippedConsumables].filter(Boolean);
    if (items.every(item => item.char === CHARACTER_TYPES[hero].starterWeapon)) return;
    game.lostLoadouts.push({ hero, items });
  }

  /** A Familiar Chest opens: a Lost Loadout if one is due here, else a find. */
  openFamiliarChest(chest) {
    const { game, state } = this;
    const record = state?.familiarChests[game.activeFloor?.nodeId];
    if (record) record.opened = true;
    const loadout = this._takeLoadout(record);
    if (!loadout) {
      const pool = chestFallbacks();
      game.lootSystem.spawnItemDrop(pool[Math.floor(Math.random() * pool.length)], chest.position.x, chest.position.y, null, chest);
      return;
    }
    for (const item of loadout.items) this._dropItem(item, chest);
    game.menuSystem.showPickupMessage('These contents are familiar.');
  }

  // Chests off every hero's way have first claim on the Lost Loadouts, so the
  // rooms that lead to nobody are the ones worth searching. One on a hero's
  // way gives a loadout only when there are more than those chests can hold.
  _takeLoadout(record) {
    const { lostLoadouts } = this.game;
    if (!lostLoadouts.length || !record) return null;
    if (record.onHeroWay) {
      const claims = Object.values(this.state.familiarChests).filter(c => !c.onHeroWay && !c.opened).length;
      if (lostLoadouts.length <= claims) return null;
    }
    return lostLoadouts.shift();
  }

  // One chest on the way to each cell: in the room next to an empty cell, or
  // in the outermost room of a hero's way, where it doesn't crowd the cage.
  _layChests(state, cells) {
    const chests = {};
    for (const cell of cells) {
      const onHeroWay = !!state.cellHeroes[cell];
      const room = cell.replace('cell', onHeroWay ? 'far' : 'near');
      chests[room] = { onHeroWay, opened: false };
    }
    return chests;
  }

  /**
   * The cell on the bottom floor, where the breakout wakes. Nobody else is held
   * there then: Feral Gray is the one playing and the mist has just taken a
   * hero, so at most four are missing and the other four cells hold them.
   */
  bottomCell() {
    return this._bottomCell(this.state.graph);
  }

  _bottomCell({ nodes }) {
    return Object.keys(nodes).reduce((deepest, id) => (nodes[id].basement > nodes[deepest].basement ? id : deepest));
  }

  // Heroes a cell can hold: never found, or fallen. Those the mist took are
  // the Mist Battle's, not the Labyrinth's.
  _missingHeroes() {
    const { game } = this;
    return Object.keys(CHARACTER_TYPES).filter(hero =>
      hero !== game.activeCharacterType && !game.lostCharacters.includes(hero)
      && (!game.unlockedCharacters.includes(hero) || game.deadCharacters.includes(hero)));
  }

  _holdHero(floor) {
    const hero = this.state.cellHeroes[floor.nodeId] ?? null;
    const held = floor.captives?.find(captive => !captive.freed);
    if ((held?.characterType ?? null) === hero) return;
    floor.captives = [];
    if (!hero) return;
    const captive = new Captive(hero, HERO_CELL_CENTER.col * C, HERO_CELL_CENTER.row * C);
    captive.color = CHARACTER_TYPES[hero].color;
    captive.inLabyrinth = true;
    captive.stand();
    floor.captives.push(captive);
  }

  // LootSystem.spawnItemDrop builds a new Item; this throws the very one that was lost.
  _dropItem(item, source) {
    const { game } = this;
    const angle = Math.random() * Math.PI * 2;
    const speed = 60 + Math.random() * 80;
    const drop = item instanceof Item ? item : new Item(item.char, 0, 0);
    drop.position.x = source.position.x;
    drop.position.y = source.position.y;
    drop.velocity.vx = Math.cos(angle) * speed;
    drop.velocity.vy = Math.sin(angle) * speed;
    drop.plane = planeOf(source);
    tagLootLayer(game, drop);
    game.items.push(drop);
    game.physicsSystem.addEntity(drop);
  }
}
