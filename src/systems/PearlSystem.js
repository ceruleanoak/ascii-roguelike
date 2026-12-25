import { GRID } from '../game/GameConfig.js';
import { BackgroundObject } from '../entities/BackgroundObject.js';
import { isBeachCell, walkableFromMainland } from './oceanShape.js';

// The pedestal's first choice of cells: the dry side near mid-vertical, each
// list walking outward from its preferred center.
const PREFERRED_COLS = [14, 13, 15, 12, 16];
const PREFERRED_ROWS = [10, 9, 11, 8, 12, 7, 13];

// Beach, or something growing that the pedestal can push up through.
const isBeachOrGrowth = o =>
  isBeachCell(o) || o.char === '|' || o.char === ',' || o.data?.kind === 'brush';

/**
 * PearlSystem — the O-room pearl-pedestal side path. SPACE at the pedestal
 * consumes a Pearl and opens a hidden east exit.
 *
 * revealPearlPedestal() is called externally from ExitSystem when a room
 * clears with the guide fairy still in play. handlePearlPedestalSpace() is
 * wired from main.js's handleSpacePress() dispatch chain.
 */
export class PearlSystem {
  constructor(game) {
    this.game = game;
  }

  // SPACE while adjacent to a revealed pearl pedestal: consume the pearl from
  // inventory, mark the pedestal activated (pearl glyph appears on top), open
  // the previously-blocked east exit, and dismiss the
  // fairy. Returns true if the press was consumed.
  handlePearlPedestalSpace() {
    const game = this.game;
    const room = game.currentRoom;
    const pedestal = room?.pearlPedestal;
    if (!pedestal || pedestal.activated) return false;
    if (!game.hasIngredient('●')) return false;

    const CS = GRID.CELL_SIZE;
    const px = game.player.position.x + CS / 2;
    const py = game.player.position.y + CS / 2;
    const dx = px - pedestal.x;
    const dy = py - pedestal.y;
    // Adjacency: within ~1.5 cells of the pedestal center
    if (dx * dx + dy * dy > (CS * 1.5) * (CS * 1.5)) return false;

    game.removeIngredient('●');
    pedestal.activated = true;
    // Visually crown the pedestal with the pearl glyph by swapping the bg char.
    if (pedestal.obj) {
      pedestal.obj.char = '●';
      pedestal.obj.color = '#f4f4f8';
    }

    // Open the east exit (normally blocked by the ocean template) — out to
    // the Sunken Ship. The letter '~' echoes the water motif; color is blue.
    room.exits.east = {
      letter: '~',
      color: '#66aaff',
      neutralScript: 'sunkenShip',
    };
    game.updateExitCollisions();
    game.renderer.markBackgroundDirty();

    // Visual shockwave centered on the freshly opened east exit — sweeps the
    // sand/water tiles around it, producing a rippling reveal.
    const exitCx = (GRID.COLS - 2) * GRID.CELL_SIZE + GRID.CELL_SIZE / 2;
    const exitCy = Math.floor(GRID.ROWS / 2) * GRID.CELL_SIZE + GRID.CELL_SIZE / 2;
    game.playerShockwave = {
      x: exitCx,
      y: exitCy,
      radius: 0, prevRadius: 0,
      maxRadius: GRID.CELL_SIZE * 6,
      speed: GRID.CELL_SIZE * 10,
      color: '#66aaff',
      knockback: 0, // a reveal ripple, not a blow
    };

    // Dismiss the guide fairy — its job is done. Send it offscreen east.
    const fairy = room.pearlFairy;
    if (fairy && !fairy.consumed) {
      fairy.state = 'exited';
      fairy.targetPosition = {
        x: GRID.COLS * CS + CS * 2,
        y: pedestal.y
      };
    }

    game.audioSystem?.playSFX?.('pickup');
    game.menuSystem?.showPickupMessage?.('THE PATH OPENS.');
    game.updateUI();
    return true;
  }

  // Where the pedestal rises, as { col, row, x, y, cleared }: `cleared` is what
  // stands in the cell and gives way to it. Bare or beach ground on the dry
  // side comes first, then the same cells under grass or brush, then the
  // nearest such cell anywhere the player can walk to from the west side —
  // the Sunken Hold is reached through this pedestal, so an overgrown room
  // must not cost the player the way in (#610).
  _findPedestalCell(room) {
    const CS = GRID.CELL_SIZE;
    const cellAt = (col, row, givesWay) => {
      if (room.collisionMap?.[row]?.[col]) return null;
      const x = col * CS;
      const y = row * CS;
      const here = room.backgroundObjects.filter(o =>
        !o.destroyed && Math.abs(o.position.x - x) < CS / 2 && Math.abs(o.position.y - y) < CS / 2
      );
      return here.every(givesWay) ? { col, row, x, y, cleared: here } : null;
    };

    // The beach is ground the pedestal rises through: Sand and the wrack
    // line's Seaweed and Driftwood give way (oceanShape.js lays them across
    // this search when the cove is the north one).
    for (const givesWay of [isBeachCell, isBeachOrGrowth]) {
      for (const col of PREFERRED_COLS) {
        for (const row of PREFERRED_ROWS) {
          const cell = cellAt(col, row, givesWay);
          if (cell) return cell;
        }
      }
    }

    const fromPreferred = ([col, row]) => Math.hypot(col - PREFERRED_COLS[0], row - PREFERRED_ROWS[0]);
    const mainland = [...walkableFromMainland(room)]
      .map(key => key.split(',').map(Number))
      .sort((a, b) => fromPreferred(a) - fromPreferred(b));
    for (const [col, row] of mainland) {
      const cell = cellAt(col, row, isBeachOrGrowth);
      if (cell) return cell;
    }
    return null;
  }

  // O-room pearl path: room cleared with the guide fairy still in play. Place
  // a pedestal in an open dry-side cell and tether the fairy to it so the
  // player has a tangible "press SPACE here" beacon. No pedestal if the fairy
  // was already consumed (heal or bottle) or the player no longer has a pearl.
  revealPearlPedestal() {
    const game = this.game;
    const room = game.currentRoom;
    if (!room) return;
    if (game.fairiesAngered) return; // no fairy to reveal the pedestal
    const fairy = room.pearlFairy;
    if (!fairy || fairy.consumed) return;
    if (room.pearlPedestal) return; // already revealed
    if (!game.hasIngredient('●')) return;

    const CS = GRID.CELL_SIZE;
    const placed = this._findPedestalCell(room);
    if (!placed) return;
    room.backgroundObjects = room.backgroundObjects.filter(o => !placed.cleared.includes(o));

    const pedestal = new BackgroundObject('∏', placed.x, placed.y);
    pedestal.color = '#cccccc';
    pedestal.pearlPedestal = true;
    pedestal.hasCollision = true;
    room.collisionMap[placed.row][placed.col] = true;
    room.backgroundObjects.push(pedestal);
    game.renderer.markBackgroundDirty();

    room.pearlPedestal = {
      col: placed.col,
      row: placed.row,
      x: placed.x + CS / 2,
      y: placed.y + CS / 2,
      activated: false,
      obj: pedestal
    };

    // Anchor the fairy over the pedestal. flutterDuration was set huge at
    // spawn, so it will keep oscillating here until SPACE'd or consumed.
    fairy.anchor.x = placed.x + CS / 2;
    fairy.anchor.y = placed.y - CS * 0.5; // hover slightly above
    fairy.position.x = fairy.anchor.x;
    fairy.position.y = fairy.anchor.y;
    fairy.flutterRadius = 10;
    fairy.flutterElapsed = 0;
  }
}
