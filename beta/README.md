# Beta Notebook

The open beta's feedback collection. It sits in the page beside the game, never inside it: the game stays silent and non-instructive, and the notebook is the tester's own.

| Part | What it is |
|---|---|
| **Margin** | A note in the moment. The `` ` `` key or the pencil tab opens it, the world freezes, and the note is stamped with where the tester is (zone, depth, state, run time, HP, last death). Tagged **bug**, it asks what they expected, how often and how bad. |
| **Notebook** | The tester's own notes, recipes (`[a] + [b] = [c]`) and letters (glyph and what it does), kept in this browser. The game never reads it. It leaves only when the tester ticks "share my notes with my feedback as raw text", on a margin note or the Debrief, and then goes as plain text in that report's `shared_notes` column. |
| **Debrief** | The formal feedback, seven pages, each filling a slot when anything on it is answered. Every word is in `questions.js`. |

The pencil tab lifts after a death or a first step into a new zone, at most every four minutes. After three deaths it points at the Debrief.

An AI playtester gets its own short brief (`AI_BRIEF` in `questions.js`): turn on AI Play, play enough turns before giving feedback, read the Log. It is in the page's text from the start, unseen, and under "playing as an AI?" in the notebook's footer.

## Files

- `notebook.js`: the notebook. Loaded by `index.html` as its own module.
- `ai-play.js`: AI Play. F2 or the notebook's button turns it on. The world stands still between turns; keys pressed meanwhile are saved and played back when `.` is pressed. It holds `performance.now()` still, so anything in the game timed by another clock (`Date.now`, `setTimeout`, sound) is not paused.
- `fresh-build.js`: on the title screen, reloads the page once if the server has a newer build than the one the browser kept.
- `questions.js`: every question, chip and label a tester reads. Rewrite freely: the sheet grows a column for any new question id.
- `notebook.css`: graph paper and pencil.
- `config.js`: the response endpoint and an optional public discussion link. Both empty to begin with.
- `apps-script/Code.gs`: the Google Apps Script that writes reports into a Google Sheet.

## Where the notebook lives, and why outside `src/`

Runs never persist, and `check:arch` fails on browser storage anywhere in `src/` but `CanonStore`. The notebook keeps the tester's own words in `localStorage` (key `pure-rogue-beta-notebook-v1`), which is not run state and is never read by the game, so it lives outside `src/` and the guard is unchanged. Its only hooks into the game are read-only: `betaPauseHost()` in `PauseSystem.js` (to freeze the world and read where the player is) and `sessionDeaths` from the death ledger.

## Switching sending on

Until `ENDPOINT` is set, everything a tester sends waits in their outbox and goes out the next time they open the notebook after it is set.

1. Make a new Google Sheet, for example "Pure Rogue beta feedback".
2. Extensions > Apps Script. Replace the editor's contents with `apps-script/Code.gs` and save.
3. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
4. Copy the web app URL into `ENDPOINT` in `config.js`.

The tabs `margin`, `bug` and `debrief` appear on first use.

## Checking it by hand

`npm run dev`, then: press `` ` `` in REST and in EXPLORE (the world should freeze and WASD should type, not move), send a margin note, tag one **bug**, add a recipe, refresh (the notebook should remain, the run should not), fill two Debrief pages and hand it in.
