# ASCII Roguelike

A real-time roguelike drawn entirely in text characters. Fight through rooms, carry back what falls, and work out what it makes. Death takes everything except what you learned.

**Play in the browser:** https://ceruleanoak.github.io/ascii-roguelike/

**Open beta feedback:** press `` ` `` in the game, or the pencil tab at the page's right edge, to open the Beta Notebook. Write a note the moment something happens, keep your own notes, and hand in the Debrief when you've played a few runs.

## What it is

- **Real-time arcade combat.** Smooth movement, dodge rolls, and enemies whose attacks you can read before they land. Nothing is turn-based.
- **Crafting by discovery.** More than 200 recipes, and the game never lists them. Two things go in, one comes out, and remembering which is up to you.
- **Four zones and what lies past them.** Green, Yellow, Red and Cyan each have their own enemies, materials, weather and dungeons.
- **Five characters.** You start as one. The others are out there.
- **Letters mean something.** Rooms, exits, enemies and ingredients are all letters. Try reading them.
- **No tutorials.** If something looks like it might do something, try it.

## Controls

| Key | Action |
|---|---|
| **W A S D** | Move |
| **Space** | Attack, pick up, open, talk, use what you're standing next to |
| **Arrow keys** | Dodge roll |
| **Shift** | Toss the selected consumable, or drop the held item. Closes menus |
| **1 – 3** | Weapon slots |
| **4 – 8** | Consumable slots (two to begin with) |
| **R** | Reload |
| **Tab** | Hold to see your inventory. With Bottles, use the arrow keys to choose one |

In menus, move with W/S or the arrow keys, confirm with Space, and leave with Shift.

## How a run goes

You begin at rest: a safe room with a crafting station, a chest and a satchel. Press Space beside the satchel to open it, put two ingredients in the crafting slots, and see what appears between them.

Walk out through an exit and the rooms begin. North, East and West lead deeper. South leads back to rest, where you can craft with what you found.

When you die, the run is over and everything resets. Closing or refreshing the page ends a run too: runs are never saved. What carries over is what you know: recipes, enemies, zones, and the things you weren't told.

## Development

Vanilla JavaScript and HTML canvas, built with [Vite](https://vitejs.dev/). There is no game engine.

```bash
npm install
npm run dev      # local dev server
npm run build    # architecture and data checks, then a production build into dist/
npm run preview  # serve the production build
npm run deploy   # build and publish to GitHub Pages
```

```
src/
├── main.js       # entry point and orchestration
├── game/         # state machine, config, reset registry
├── systems/      # combat, physics, crafting, dungeons, audio, ...
├── entities/     # player, enemies, items, NPCs
├── rendering/    # canvas renderers and UI overlays
└── data/         # items, recipes, enemies, zones, room letters
public/assets/    # audio and fonts loaded at runtime
tools/            # build checks, headless harnesses, sound and content editors
playtesting/      # headless balance simulator
docs/adr/         # architecture decision records
claudedocs/       # design documents, bug list, plans (contains spoilers)
GLOSSARY.md       # what every concept in the game is called (contains spoilers)
```

## Inspirations

The DOS-era text screen and *Dwarf Fortress* for the look, *Shattered Pixel Dungeon* for the roguelike, the arcade for the pace.
