import { GRID } from '../../game/GameConfig.js';

/**
 * SlotReplacementOverlay — centered popup for SlotReplacementSystem.
 *
 * Drawn via the PauseSystem modal render hook, above the frozen frame.
 *
 * COMPLIANCE RULE (non-instructive UI): no key hints, no explanatory labels,
 * no "X → Y" messages. The visuals speak for themselves — the incoming item
 * glyph, the three slot cells, the ▼ cursor, and the STORE IN CHEST / DISMANTLE /
 * USE option labels are the only content allowed, plus one line the user asked
 * for: "You found [name]" under the glyph of an item picked up. Do not add instructional text here.
 *
 * The options (slots, STORE IN CHEST, DISMANTLE) fade in over the system's
 * input lockout window so the brief unresponsive period reads as an
 * intentional beat rather than a stuck menu. The incoming item glyph is
 * drawn at full opacity immediately — it's the "you picked this up" feedback.
 *
 * Unifont throughout — item glyphs need full Unicode coverage.
 */
export class SlotReplacementOverlay {
  render(renderer, game, state) {
    const item = state.pendingItem;
    if (!item) return;

    const ctx = renderer.uiCtx;
    const cs = GRID.CELL_SIZE;

    const hasStore = state.storeAvailable;
    // The options under STORE IN CHEST, in order, each 1.5 cells below the last.
    const extraOptions = [
      { index: state.dismantleIndex, label: 'DISMANTLE' },
      { index: state.useIndex, label: 'USE' },
    ].filter(o => o.index !== -1);
    ctx.save();

    // The name line adds a row above the slots, and widens the box for a long name.
    const foundText = state.found && item.data?.name ? `You found ${item.data.name}` : null;
    const foundRow = foundText ? cs : 0;
    ctx.font = `${cs}px 'Unifont', monospace`;
    const boxW = Math.max(cs * 12, foundText ? Math.ceil(ctx.measureText(foundText).width) + cs * 2 : 0);
    const boxH = cs * (!hasStore ? 6 : 7.5 + 1.5 * extraOptions.length) + foundRow;
    const boxX = Math.floor((GRID.WIDTH - boxW) / 2);
    const boxY = Math.floor((GRID.HEIGHT - boxH) / 2);

    // Dim the frozen frame, then draw the panel
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fillRect(0, 0, GRID.WIDTH, GRID.HEIGHT);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.92)';
    ctx.fillRect(boxX, boxY, boxW, boxH);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.strokeRect(boxX + 0.5, boxY + 0.5, boxW - 1, boxH - 1);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Incoming item glyph
    ctx.font = `${cs * 1.3}px 'Unifont', monospace`;
    ctx.fillStyle = item.data?.color || '#ffffff';
    ctx.fillText(item.char, boxX + boxW / 2, boxY + cs * 1.2);
    if (foundText) {
      ctx.font = `${cs}px 'Unifont', monospace`;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(foundText, boxX + boxW / 2, boxY + cs * 2.4);
    }

    // Fade the selectable options in over the input-lockout window.
    const now = performance.now();
    const openedAt = state.openedAt ?? now;
    const readyAt = state.inputReadyAt ?? now;
    const fadeProgress = readyAt > openedAt
      ? Math.min(1, Math.max(0, (now - openedAt) / (readyAt - openedAt)))
      : 1;
    ctx.globalAlpha = fadeProgress;

    const slotType = state.slotType || 'weapon';
    const cellSize = cs * 2;
    const gap = cs;

    // Build the slot data array for whichever slot type we're displaying
    let slots;
    if (slotType === 'armor') {
      slots = [game.inventorySystem.equippedArmor];
    } else if (slotType === 'consumable') {
      slots = [...game.inventorySystem.equippedConsumables];
    } else {
      slots = [...game.player.quickSlots];
    }

    const rowW = cellSize * slots.length + gap * (slots.length - 1);
    const rowX = boxX + (boxW - rowW) / 2;
    const rowY = boxY + cs * 3 + foundRow;
    const player = game.player;
    const reservedManaSlots = (slotType === 'consumable' && player.magicMeter?.active)
      ? (player.magicMeter.slots || [])
      : [];

    for (let i = 0; i < slots.length; i++) {
      const x = rowX + i * (cellSize + gap);
      const slot = slots[i];
      const destroyed = (slotType === 'weapon' && player.destroyedSlots?.[i])
        || reservedManaSlots.includes(i);
      const selected = state.selection === i;

      ctx.strokeStyle = selected ? '#ffff00' : '#666666';
      ctx.strokeRect(x + 0.5, rowY + 0.5, cellSize, cellSize);

      if (selected) {
        ctx.fillStyle = '#ffff00';
        ctx.font = `${cs}px 'Unifont', monospace`;
        ctx.fillText('▼', x + cellSize / 2, rowY - cs * 0.6);
      }

      ctx.font = `${cs * 1.3}px 'Unifont', monospace`;
      if (destroyed) {
        ctx.fillStyle = '#553333';
        ctx.fillText('x', x + cellSize / 2, rowY + cellSize / 2);
      } else if (slot && state.lockedSlots?.includes(i)) {
        ctx.fillStyle = '#555555';
        ctx.fillText(slot.char, x + cellSize / 2, rowY + cellSize / 2);
      } else if (slot) {
        ctx.fillStyle = slot.data?.color || '#ffffff';
        ctx.fillText(slot.char, x + cellSize / 2, rowY + cellSize / 2);
      }

      // Small number indicator below slot
      ctx.font = `${cs * 0.5}px 'Unifont', monospace`;
      ctx.fillStyle = '#888888';
      const slotKey = state.shortcutKeyFor(i);
      if (slotKey) ctx.fillText(slotKey, x + cellSize / 2, rowY + cellSize + cs * 0.3);
    }

    // STORE IN CHEST option — hidden in puzzle rooms (see storeAvailable)
    const storeIndex = state.slotType === 'armor' ? 1 : state.slotType === 'consumable' ? slots.length : 3;
    const storeY = rowY + cellSize + cs * 1.4;
    if (hasStore) {
      const storeSelected = state.selection === storeIndex;
      ctx.font = `${cs}px 'Unifont', monospace`;
      if (storeSelected) {
        ctx.fillStyle = '#ffff00';
        ctx.fillText('▼', boxX + boxW / 2, storeY - cs);
      }
      ctx.fillStyle = storeSelected ? '#ffff00' : '#999999';
      ctx.fillText('STORE IN CHEST', boxX + boxW / 2, storeY);

      // Small number indicator for STORE option
      ctx.font = `${cs * 0.5}px 'Unifont', monospace`;
      ctx.fillStyle = '#888888';
      const storeKey = state.shortcutKeyFor(storeIndex);
      if (storeKey) ctx.fillText(storeKey, boxX + boxW / 2, storeY + cs * 0.6);
    }

    // DISMANTLE (a known recipe) and USE (an immediate-benefit consumable)
    // stack under STORE, each only when offered.
    extraOptions.forEach(({ index, label }, n) => {
      const selected = state.selection === index;
      const optionY = storeY + cs * 1.5 * (n + 1);
      ctx.font = `${cs}px 'Unifont', monospace`;
      if (selected) {
        ctx.fillStyle = '#ffff00';
        ctx.fillText('▼', boxX + boxW / 2, optionY - cs);
      }
      ctx.fillStyle = selected ? '#ffff00' : '#999999';
      ctx.fillText(label, boxX + boxW / 2, optionY);

      // Small number indicator for the option
      ctx.font = `${cs * 0.5}px 'Unifont', monospace`;
      ctx.fillStyle = '#888888';
      const key = state.shortcutKeyFor(index);
      if (key) ctx.fillText(key, boxX + boxW / 2, optionY + cs * 0.6);
    });

    ctx.restore();
  }
}
