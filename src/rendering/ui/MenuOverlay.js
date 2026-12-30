/**
 * MenuOverlay - Dynamic DOM-based menu popup
 *
 * Displays selection menus for:
 * - Crafting ingredients (left/right slots)
 * - Armor selection
 * - Consumable selection
 * - Item chest retrieval
 */

export class MenuOverlay {
  constructor(renderer) {
    this.renderer = renderer;
  }

  // Empty-slot message tailored to what's missing, instead of a generic
  // "Chest is empty" that doesn't fit armor/weapon/consumable slot menus.
  emptyMessage(game) {
    const slot = game.currentMenuSlot;
    if (slot === 'chest') return 'You have no weapons';
    if (slot === 'armor') return 'You have no armor';
    if (slot?.startsWith('consumable')) return 'You have no consumables';
    return 'Chest is empty';
  }

  // A consumable slot's menu lists each kind once, so its row carries how many
  // of it aren't in a slot, in the grey ×N the crafting menu's ingredients use.
  // One alone shows no number.
  slotRowCount(game, item) {
    if (!game.currentMenuSlot?.startsWith('consumable')) return '';
    const count = game.inventorySystem.allUnequippedConsumables()
      .filter(it => it.char === item.char)
      .reduce((n, it) => n + (it.count || 1), 0);
    return count > 1 ? `<span style="color: #888;">x${count}</span>` : '';
  }

  render(game) {
    if (!game.menuOpen) return;

    // 3-column layout for center slot menu
    if (game.menuColumns) {
      this.render3Column(game);
      return;
    }

    // Original single-column menu
    let title = 'Select Item';
    if (game.currentMenuSlot === 'chest') title = 'Item Chest';
    else if (game.currentMenuSlot === 'press') title = 'PRESS';
    else if (game.currentMenuSlot === 'fireplace-stoke-qty') title = 'STOKE';
    else if (game.currentMenuSlot === 'fireplace-ore-qty') title = 'SMELT';
    else if (game.currentMenuSlot === 'fireplace-bake-qty') title = 'BAKE';
    else if (game.currentMenuSlot === 'alchemy') title = game.alchemyMenuTitle ?? 'CAULDRON';
    else if (game.currentMenuSlot === 'wizard') title = 'WIZARD';

    let html = `<h3 style="text-align: center;">${title}</h3>`;
    html += '<div style="max-height: 300px; overflow-y: auto; overflow-x: hidden;">';

    if (game.menuItems.length === 0) {
      html += `<div style="margin: 8px 0; color: #888;">${this.emptyMessage(game)}</div>`;
    }

    for (let i = 0; i < game.menuItems.length; i++) {
      const item = game.menuItems[i];
      const selected = i === game.selectedMenuIndex ? 'selected' : '';

      // Check if it's a chest menu option (has action and label)
      if (item.action) {
        // Dimmed and unselectable (MenuSystem skips/ignores `disabled`) —
        // e.g. AlchemySystem's BREW/INFUSE when nothing could complete them.
        const style = item.disabled ? ' style="color: #555555;"' : '';
        html += `<div class="menu-item ${selected}"${style}>${item.label}</div>`;
      }
      // Check if it's an ingredient (string) or equipment item (object)
      else if (typeof item === 'string') {
        const data = game.getIngredientData(item);
        html += `<div class="menu-item ${selected}">${item} - ${data.name}</div>`;
      } else {
        // Equipment item (has char and data.name)
        const displayName = item.getDisplayName?.() ?? item.data.name;
        html += `<div class="menu-item ${selected}" style="display: flex; justify-content: space-between; gap: 16px;"><span>${item.char} - ${displayName}</span>${this.slotRowCount(game, item)}</div>`;
      }
    }

    html += '</div>'; // Close scrollable area
    game.ui.menu.innerHTML = html;
    game.ui.menu.classList.remove('hidden');

    const selected = game.ui.menu.querySelector('.menu-item.selected');
    if (selected) selected.scrollIntoView({ block: 'nearest' });
  }

  render3Column(game) {
    // Column titles and colors
    const hasIngredients = game.menuColumns.length === 4;
    const columnTitles = hasIngredients
      ? ['WEAPONS', 'ARMOR', 'INGREDIENTS', 'CONSUMABLES']
      : ['WEAPONS', 'ARMOR', 'CONSUMABLES'];

    // Unique color for each column type
    const columnColors = {
      'WEAPONS': '#ff6666',      // Red
      'ARMOR': '#66ffff',        // Cyan
      'INGREDIENTS': '#66ff66',  // Green
      'CONSUMABLES': '#ffaa66'   // Orange
    };

    const totalColumns = game.menuColumns.length;
    const disabled = game.disabledColumns ?? [];

    // Every column empty — nothing to craft with.
    if (disabled.length === totalColumns && disabled.every(Boolean)) {
      game.ui.menu.innerHTML =
        '<div style="text-align: center; color: #888; padding: 12px; min-width: 280px;">need ingredients to craft</div>';
      game.ui.menu.classList.remove('hidden');
      return;
    }

    // Walk to the nearest non-empty column on either side (skip disabled ones),
    // so the side arrows never point at an empty column.
    const adjacent = (start, dir) => {
      let col = start;
      for (let i = 0; i < totalColumns; i++) {
        col = (col + dir + totalColumns) % totalColumns;
        if (!disabled[col]) return col;
      }
      return start;
    };
    const centerCol = game.selectedColumn;
    const prevCol = adjacent(centerCol, -1);
    const nextCol = adjacent(centerCol, 1);

    const visibleColumns = [{ index: centerCol, position: 'center' }];
    // Only show a side column when it's a distinct, non-empty neighbor.
    if (prevCol !== centerCol) visibleColumns.unshift({ index: prevCol, position: 'left' });
    if (nextCol !== centerCol && nextCol !== prevCol) visibleColumns.push({ index: nextCol, position: 'right' });

    let html = '<h3 style="text-align: center;">Select Item</h3>';
    html += '<div style="display: flex; gap: 10px; margin-top: 10px; align-items: stretch; min-width: 420px;">';

    // Render 3 columns with active in center
    for (const { index: col, position } of visibleColumns) {
      const isCenter = position === 'center';
      const list = game.menuColumns[col];
      const title = columnTitles[col];
      const color = columnColors[title];

      if (isCenter) {
        // Center column: full width, horizontal title
        html += '<div style="flex: 3; display: flex; flex-direction: column;">';
        html += `<div style="text-align: center; margin-bottom: 8px; color: ${color}; flex-shrink: 0; font-weight: bold;">< ${title} ></div>`;
        html += '<div style="max-height: 300px; overflow-y: auto; overflow-x: hidden;">';

        if (list.length === 0) {
          html += '<div style="color: #444; font-size: 12px; text-align: center;">Empty</div>';
        } else {
          for (let i = 0; i < list.length; i++) {
            const item = list[i];
            const selected = i === game.selectedMenuIndex ? 'selected' : '';
            // Wouldn't craft with the other slot's item: grey, unselectable.
            const uncraftable = !!game.uncraftableMenuItems?.has(item);

            if (typeof item === 'string') {
              const data = game.getIngredientData(item);
              const recipeName = game.identifiedMenuItems?.get(item);
              const isIdentified = recipeName !== undefined;
              const isFailed = !isIdentified && game.failedMenuItems?.has(item);
              const itemColor = uncraftable || isFailed ? '#555555' : isIdentified ? '#00ff00' : '#ffffff';
              const recipeStr = isIdentified ? ` -> ${recipeName}` : isFailed ? ' -> none' : '';
              const count = game.ingredientCounts?.get(item) ?? 1;
              const countStr = count > 1 ? `<span style="color: #888;">x${count}</span>` : '';
              html += `<div class="menu-item ${selected}" style="display: flex; justify-content: space-between; color: ${itemColor};"><span>${item} - ${data.name}${recipeStr}</span>${countStr}</div>`;
            } else {
              const isEquipped = game.equippedMenuItems?.has(item);
              const itemColor = uncraftable ? '#555555' : isEquipped ? '#ffdd88' : '#ffffff';
              const equippedStr = isEquipped ? ' (E)' : '';
              const displayName = item.getDisplayName?.() ?? item.data.name;
              html += `<div class="menu-item ${selected}" style="color: ${itemColor};">${item.char} - ${displayName}${equippedStr}</div>`;
            }
          }
        }

        html += '</div></div>';
      } else {
        // Side columns: narrow width, vertical title with bright colors
        const arrow = position === 'left' ? '<' : '>';
        html += '<div style="flex: 0.5; display: flex; flex-direction: column; align-items: center;">';

        // Vertical title with arrows (pointing inward)
        html += `<div style="display: flex; flex-direction: column; align-items: center; color: ${color}; font-size: 11px; line-height: 1.2; margin-bottom: 4px;">`;
        html += `<div>${arrow}</div>`;
        for (const char of title) {
          html += `<div>${char}</div>`;
        }
        html += `<div>${arrow}</div>`;
        html += '</div>';

        html += '</div>';
      }
    }

    html += '</div>';
    game.ui.menu.innerHTML = html;
    game.ui.menu.classList.remove('hidden');

    const selected = game.ui.menu.querySelector('.menu-item.selected');
    if (selected) selected.scrollIntoView({ block: 'nearest' });
  }
}
