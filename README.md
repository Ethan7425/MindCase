# Mindcase

Six short training games for memory, attention and observation, dressed as case files. Every day there is a **daily case**: three of the files, identical for everyone, so you can compare scores with friends. Plain HTML, CSS and ES modules: no build step, no framework, no dependencies. All data stays in your browser (localStorage).

| No. | Case | Trains | Score |
| --- | --- | --- | --- |
| 001 | Digit Span | Memory: digits shown one by one, typed back (optionally reversed) | longest span |
| 002 | Grid Sequence | Memory: tiles light up in order, tap them back | longest sequence |
| 003 | Scene Change | Observation: spot what was added, removed, moved or recoloured | % caught |
| 004 | Card Count | Attention: keep a Hi-Lo running count (or a plain sum) | longest hand counted |
| 005 | Witness Statement | Recall: read a statement or dossier, answer close multiple choice | % correct |
| 006 | Lineup | Faces: memorise suspects, pick them out of a lineup | % caught |

## How it's organised

- **Today's case** (top of the home page). Three files picked from the cabinet for the day, the same three with the same digits, cards, faces and statements for everyone. Standard settings, one counted attempt each (your first finished run). A new case opens at 00:00 UTC. Closing all three on consecutive days builds a streak.
- **Points.** Each file is worth up to 100 points so different games add up: percent scores count as they are, span games score against `topScore` (12 digits, 12 tiles, 40 cards = 100).
- **Sharing.** Every result has a Share panel: a 1080×1350 picture of the case file, a few lines of text that paste cleanly into any chat (`▰▰▰▰▰▰▰▱▱▱ Digit Span · 9 digits`), and Share, Copy text and Save image buttons.
- **Challenges.** A file played on standard settings gives a challenge code such as `digit-span~kf12az~9~Sam` (game, seed, score, name) and a link. A friend who opens it plays the identical case and sees both scores side by side, then can send theirs back. Links only reach other people once the folder is hosted online (any static host, e.g. GitHub Pages, works). On `localhost`, friends with their own copy paste the code into the box on the Cases page.
- **Practice.** All six files, any time, with your own settings.
- **How to play**, **Record** (streaks, challenge wins, progress, history, export) and **Settings** (Appearance: Night office or Daylight, plus one section per game).

## Running it

ES modules **do not load from `file://`**, so opening `index.html` by double-clicking won't work (the page will show a message explaining this). Serve the folder instead.

**Easiest (macOS):** double-click `start.command`. It starts a local server and opens the app in your browser. Close the Terminal window to stop it.

**Or by hand:**

```sh
cd MindCase
python3 -m http.server
```

Then open <http://localhost:8000>.

## Tests

Pure-logic tests (staircase, settings clamping, scene changes, card counting, witness questions, face lineups, scoring, the game contract, seeded randomness, the daily case and streaks, share text and challenge codes) use Node's built-in test runner, with no packages to install. Node 22 or newer:

```sh
node --test tests/*.test.mjs
```

## Folder structure

```
start.command           macOS double-click launcher (serves the folder, opens the browser)
index.html              page shell: logo, top bar, <main id="view">, file:// warning
css/style.css           all styles; colours and fonts are CSS variables at the top (night + daylight)
js/app.js               hash router + nav highlighting
js/storage.js           the ONLY file that touches localStorage
js/lib/ui.js            el()/svg() builders, mount()/add() (null-safe replaceChildren/append), collectMarks(),
                        untilReadyOr(), sleep, randInt, pick, range, shuffle, formatDate
js/lib/hud.js           the shared in-game header: progress, misses, step + prompt, timer bar; waitForNext()
js/lib/random.js        the single (seedable) source of randomness; useSeed(), hashString()
js/lib/daily.js         which files are in a day's case, seeds, streaks, dates (pure)
js/lib/share.js         points, share text, challenge codes (pure)
js/lib/shareSheet.js    draws the share picture (canvas) and builds the Share panel
js/lib/prefs.js         app-wide preferences (theme)
js/lib/settings.js      currentSettings(game), defaultSettings(game), validation/clamping
js/lib/staircase.js     createStaircase(): adaptive length tracker
js/lib/marks.js         scoreMarks(), meanScore(): scoring for "mark what applies" rounds
js/lib/faces.js         procedural faces for Lineup (pure generation + SVG drawing)
js/lib/smiley.js        the painted red smiley
js/games/index.js       registry of games, caseNumber()
js/games/digitSpan.js
js/games/gridSequence.js
js/games/sceneChange.js pure scene logic (exported) + the game
js/games/cardCount.js   pure card/count logic (exported) + the game
js/games/witness.js     pure statement/question generation (exported) + the game
js/games/lineup.js
js/pages/home.js        today's case, challenge-code box, all case files
js/pages/daily.js       today's report: points, streak, share
js/pages/play.js        brief → game → result for practice, daily and challenge runs; session saving
js/pages/howto.js       how to play
js/pages/settings.js    settings forms generated from each game's schema
js/pages/profile.js     Record: name, streaks, progress, recent sessions, export, delete
tests/*.test.mjs        node --test
```

Routes: `#/` (home), `#/daily` (today's report), `#/daily/<gameId>`, `#/challenge/<code>`, `#/play/<gameId>` (practice), `#/how`, `#/settings` (or `#/settings/<gameId>` to jump to one case), `#/profile`. Unknown routes redirect to `#/`.

## The game contract

Every game module default-exports an object like this:

```js
export default {
  id: 'digit-span',          // unique; used in URLs and storage keys
  name: 'Digit Span',
  description: '...',        // one line, shown on the card and in Settings
  scoreUnit: 'digits',       // shown after the score; higher is always better
  category: 'Memory',        // optional: small label on the case file
  instructions: ['...'],     // optional: numbered steps on the brief screen
  topScore: 12,              // optional: score worth 100 points (default 100, right for % games)
  settings: [                // the Settings page is generated from this list
    { key, label, type: 'number', default, min, max, step },
    { key, label, type: 'toggle', default },
    { key, label, type: 'select', default, options: [{ value, label }] },
  ],
  async run(settings, host) {
    // settings: validated values keyed by `key` (read fresh at every start)
    // host: a DOM element the game owns while it runs
    return { score: 0, metrics: {} };
  },
};
```

Rules:

- Games never touch localStorage. They receive settings and return a score.
- For a consistent look, put a `createHud()` (lib/hud.js) at the top of the game and call `hud.say(step, prompt, tone)` at every phase change: a short step label ("Watch", "Your turn", "Correct") and one plain sentence saying what to do. Where feedback needs reading, end the round with `waitForNext()` instead of a timer.
- Build DOM with `el()`, `mount()` and `add()` rather than native `replaceChildren()`/`append()`, which print `null` for an empty slot.
- All randomness goes through `pick`, `shuffle`, `randInt` (lib/ui.js) or `random()` (lib/random.js), never `Math.random`. That is what makes daily cases and challenges identical for everyone.
- Daily and challenge runs use the schema defaults, so changing a default changes those cases.
- `run` should check `host.isConnected` after waits and stop early if it's false (the player quit or navigated away). The play page saves a session only if the stage is still in the document when `run` resolves, so a quit game is never recorded.
- Number settings are clamped to `[min, max]`; ones with an integer `step` (or no `step`) are also rounded to whole numbers.

## Adding a game

1. Create `js/games/myGame.js` that default-exports an object following the contract above.
2. In `js/games/index.js`, import it and add it to the `games` array:

   ```js
   import myGame from './myGame.js';
   export const games = [digitSpan, gridSequence, sceneChange, myGame];
   ```

That's all. The home card, How to play, the Settings section, the play flow, sharing and challenges, session logging, the Record page and export all pick it up automatically. It also joins the pool for daily cases, which reshuffles the daily picks from then on, so everyone comparing scores should run the same version.

## Data

Keys are prefixed `mindcase:v1:`: `settings:<gameId>`, `sessions` (capped at 1000, oldest dropped; each has `mode`: practice, daily or challenge, plus its `seed`), `profile` and `prefs`. **Record → Export JSON** downloads everything; **Delete all data** removes only keys with that prefix.
