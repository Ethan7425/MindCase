# Mindcase

Seven short training games for memory, attention and observation, dressed as case files. Every day there is a **daily case**: three of the files, identical for everyone, so you can compare scores with friends. Plain HTML, CSS and ES modules: no build step, no framework, no dependencies. All data stays in your browser (localStorage).

| No. | Case | Trains | Score |
| --- | --- | --- | --- |
| 001 | Digit Span | Memory: digits shown one by one, typed back (optionally reversed) | longest span |
| 002 | Grid Sequence | Memory: tiles light up in order (a tile can repeat), tap them back from memory; taps leave no mark | longest sequence |
| 003 | Scene Change | Observation: spot what was added, removed, moved or recoloured | % caught |
| 004 | Card Count | Attention: keep a Hi-Lo running count (or a plain sum) | longest hand counted |
| 005 | Witness Statement | Recall: read a statement, interview, police report, text thread or dossier, answer close multiple choice | % correct |
| 006 | Lineup | Faces: memorise photographed suspects, pick them out of a black-and-white lineup | % caught |
| 007 | Plates | Observation: a stakeout; cars drive past, then questions tie plates to cars and to the order they passed | % correct |
| 008 | Names & Faces | Faces: a party; guests introduce themselves (name, job, one detail), then come back mirrored, mixed with look-alike strangers; ends with names set against jobs | % correct |

## How it's organised

- **Today's case** (top of the home page). Three files picked from the cabinet for the day, the same three with the same digits, cards, faces and statements for everyone. Standard settings, one counted attempt each (your first finished run). A new case opens at 00:00 UTC. Closing all three on consecutive days builds a streak.
- **Points.** Each file is worth up to 100 points so different games add up: percent scores count as they are, span games score against `topScore` (12 digits, 12 tiles, 40 cards = 100).
- **Sharing.** Every result has a Share panel: a 1080×1350 picture of the case file, a few lines of text that paste cleanly into any chat (`▰▰▰▰▰▰▰▱▱▱ Digit Span · 9 digits`), and Share, Copy text and Save image buttons.
- **Challenges.** A file played on standard settings gives a challenge code such as `DS-1KQM-2XD-9-Sam` (game, the case in two groups, score, name), a link and, once online, a QR code on screen and in the share picture. Codes skip look-alike letters (I, L, O, U) and ignore case, so they can be read out loud; older `digit-span~kf12az~9~Sam` codes still open. A friend who opens it plays the identical case and sees both scores side by side, then can send theirs back. Links only reach other people once the folder is hosted online (any static host, e.g. GitHub Pages, works). On `localhost`, friends with their own copy paste the code into the box on the Cases page.
- **Practice.** All seven files, any time, with your own settings.
- **Your record.** Every result is set against your own past runs of that file: its rank, your recent average (and how far above or below it you are), your best, and a trend line of the last twelve runs.
- **Sound.** Synthesised in the browser as you play (no audio files): typewriter keys, cards on felt, a camera shutter, paper sliding, cars passing left to right, a rubber stamp, a desk bell for a record. On, Quiet or Off in Settings, and a Sound button during games.
- **How to play**, **Record** (streaks, challenge wins, progress, history, backup to another device) and **Settings** (Appearance: six themes, Night office, Daylight, Forensic lab, Card room, Carbon copy and Case notes, or Match this device; plus one section per game).

## Running it

ES modules **do not load from `file://`**, so opening `index.html` by double-clicking won't work (the page will show a message explaining this). Serve the folder instead.

**Easiest (macOS):** double-click `start.command`. It starts a local server and opens the app in your browser. Close the Terminal window to stop it. That server tells the browser not to reuse old copies, so after an update you get the new files; with any other server, reload with Cmd+Shift+R after updating.

**Or by hand:**

```sh
cd MindCase
python3 -m http.server
```

Then open <http://localhost:8000>.

## Installing it on a phone (PWA)

Once the folder is hosted over HTTPS (GitHub Pages works as is, at a domain root or under `/repo-name/`), Mindcase installs like an app and works offline:

- **Android / Chrome / Edge:** the browser offers *Install app*, or use **Settings › Install Mindcase** in the app.
- **iPhone / iPad:** in Safari, Share › **Add to Home Screen**. The Settings page shows these steps.

The first visit stores the whole app, including all Lineup photos (about 2.3 MB), so it then opens and plays with no connection, daily case included: the daily case is worked out on the device from the date. Progress lives in that device's storage, as in the browser; the installed app and the browser tab on iOS keep separate records.

**Releasing an update:** change `VERSION` at the top of `sw.js` (any new text, e.g. the date). Without that, installed copies keep the old files. Players with the app open see *"A new edition of Mindcase is on file · Reload"*; everyone else gets it next launch. If you add, rename or remove a file, update `APP_FILES` in `sw.js` (or `FACE_COUNT` for faces); the tests fail until you do.

The service worker is switched off on `localhost`, so local testing with `start.command` always shows your latest edits.

## Tests

Pure-logic tests (staircase, settings clamping, scene changes, card counting, witness accounts in every format, photo lineups, plates and stakeout questions, parties and their questions, your record against past runs, scoring, the game contract, seeded randomness, the daily case and streaks, share text and challenge codes) and the offline file list and manifest use Node's built-in test runner, with no packages to install. Node 22 or newer:

```sh
node --test tests/*.test.mjs
```

## Folder structure

```
start.command           macOS double-click launcher (serves the folder, opens the browser)
index.html              page shell: logo, top bar, <main id="view">, file:// warning, app icons
manifest.webmanifest    install details: name, icons, colours, shortcuts
sw.js                   service worker: stores every file for offline play; VERSION + APP_FILES
css/style.css           all styles; colours and fonts are CSS variables at the top (night + daylight)
js/app.js               hash router + nav highlighting
js/storage.js           the ONLY file that touches localStorage
js/lib/ui.js            el()/svg() builders, mount()/add() (null-safe replaceChildren/append), collectMarks(),
                        untilReadyOr(), sleep, randInt, pick, range, shuffle, formatDate
js/lib/hud.js           the shared in-game header: progress, misses, step + prompt, timer bar; waitForNext();
                        previewFrame()/previewFigure() for the miniatures on the brief and How to play
js/lib/random.js        the single (seedable) source of randomness; useSeed(), hashString()
js/lib/daily.js         which files are in a day's case, seeds, streaks, dates (pure)
js/lib/share.js         points, share text, challenge codes like CC-1KQM-2XD-18-Sam (pure)
js/lib/shareSheet.js    draws the share picture (canvas) and builds the Share panel
js/lib/prefs.js         app-wide preferences (theme, sound) and the THEMES list; keeps the phone's theme-color in step.
                        A new theme = a [data-theme='x'] colour block in style.css + an entry in THEMES +
                        its name in the early theme script in index.html (a test checks all three)
js/lib/settings.js      currentSettings(game), defaultSettings(game), validation/clamping
js/lib/staircase.js     createStaircase(): adaptive length tracker
js/lib/marks.js         scoreMarks(), meanScore(): scoring for "mark what applies" rounds
js/lib/quiz.js          askQuestion(): multiple choice with number keys (Witness, Plates, Names & Faces);
                        optional q.figure (shown above the answers) and q.layout (extra class)
js/lib/history.js       standing(): how a score compares with your past runs (pure)
js/lib/sound.js         synthesised sound effects (Web Audio), sfx(name), click sounds
js/lib/countdown.js     the ticking clock to the next daily case
js/lib/pwa.js           registers sw.js, the update note, the Install panel on Settings
js/lib/review.js        "What you missed" under every result: draws the review items games return
js/lib/presets.js       Easy / Standard / Hard: preset settings, which one is active, the Difficulty switch
js/lib/backup.js        backups: make, check, merge (never deletes), and the MINDCASE1. text form (pure)
js/lib/qr.js            QR code encoder (pure) for challenge links on screen and in the share picture
js/lib/photos.js        the photo catalogue for Lineup and Names & Faces (tags per face) and look-alike lineup picking (pure)
js/lib/smiley.js        the painted red smiley
js/games/index.js       registry of games, caseNumber()
js/games/digitSpan.js
js/games/gridSequence.js
js/games/sceneChange.js pure scene logic (exported) + the game
js/games/cardCount.js   pure card/count logic (exported) + the game
js/games/witness.js     pure account generation in 5 formats + questions (exported) + the game
js/games/lineup.js
js/games/plates.js      pure plate/car/question generation (exported) + the game
js/games/names.js       name/job lists, the evening (no repeats across parties), party and question generation,
                        review notes (exported) + the game
js/games/smalltalk.js   what guests say: formulas × lists of places, pets, hobbies… (~1,600 lines), no repeats per game
js/pages/home.js        today's case, challenge-code box, all case files
js/pages/daily.js       today's report: points, streak, share
js/pages/play.js        brief → game → result for practice, daily and challenge runs; session saving
js/pages/howto.js       how to play
js/pages/settings.js    settings forms generated from each game's schema
js/pages/profile.js     Record: name, streaks, progress, recent sessions, backup/restore, delete
tests/*.test.mjs        node --test
assets/faces/NN.jpg     102 Lineup portraits, 288 px (~2 MB in all)
assets/icons/           app icon: icon.svg (also the favicon) + PNGs (192, 512, maskable 512, Apple 180, 32)
```

Routes: `#/` (home), `#/daily` (today's report), `#/daily/<gameId>`, `#/c/<code>` (older links: `#/challenge/<code>`), `#/play/<gameId>` (practice), `#/how`, `#/settings` (or `#/settings/<gameId>` to jump to one case), `#/profile`. Unknown routes redirect to `#/`.

## The game contract

Every game module default-exports an object like this:

```js
export default {
  id: 'digit-span',          // unique; used in URLs and storage keys
  tag: 'DS',                 // two capitals, unique; starts challenge codes. Never change it
  name: 'Digit Span',
  description: '...',        // one line, shown on the card and in Settings
  scoreUnit: 'digits',       // shown after the score; higher is always better
  category: 'Memory',        // optional: small label on the case file
  instructions: ['...'],     // optional: numbered steps on the brief screen
  realLife: ['...'],         // optional: "In real life" facts on the brief and How to play
  preview() { return previewFrame(step, prompt, ...board); }, // optional: inert miniature of the game
  topScore: 12,              // optional: score worth 100 points (default 100, right for % games)
  presets: { easy: { ... }, hard: { ... } }, // Easy / Hard as changes to the defaults (Standard);
                             // shown as a Difficulty switch on the brief and in Settings
  since: '2027-01-05',       // set it on any NEW game: first UTC day it can be drawn for the daily
                             // case. Without it, adding a game reshuffles every past day's case.
  settings: [                // the Settings page is generated from this list
    { key, label, type: 'number', default, min, max, step },
    { key, label, type: 'toggle', default },
    { key, label, type: 'select', default, options: [{ value, label }] },
  ],
  async run(settings, host) {
    // settings: validated values keyed by `key` (read fresh at every start)
    // host: a DOM element the game owns while it runs
    return { score: 0, metrics: {}, review: [] };
    // review (optional): one plain-data item per mistake, drawn under the result
    // ("What you missed"); see js/lib/review.js for the item kinds. Not saved.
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
- For sound, call `sfx('card')` etc. (lib/sound.js) when something appears; `hud.say(…, 'ok' | 'bad')` already plays the right/wrong cue, and buttons click by themselves.
- `preview()` is drawn beside the rules on the brief and How to play pages. Build it with the game's real classes inside `previewFrame()` so it always matches the game; the CSS in the "previews" section shrinks it.
- Number settings are clamped to `[min, max]`; ones with an integer `step` (or no `step`) are also rounded to whole numbers.

## Adding a game

1. Create `js/games/myGame.js` that default-exports an object following the contract above.
2. In `js/games/index.js`, import it and add it to the `games` array:

   ```js
   import myGame from './myGame.js';
   export const games = [digitSpan, gridSequence, sceneChange, myGame];
   ```
3. Give it a new two-letter `tag`, add `js/games/myGame.js` to `APP_FILES` in `sw.js` and change `VERSION`, so installed copies get it.

That's all. The home card, How to play, the Settings section, the play flow, sharing and challenges, session logging, the Record page and backups all pick it up automatically. Give it a `since` date (step 2's contract) so it joins the daily case from that day on without reshuffling earlier days; everyone comparing scores should still run the same version.

## Data

Keys are prefixed `mindcase:v1:`: `settings:<gameId>`, `sessions` (capped at 1000, oldest dropped; each has `mode`: practice, daily or challenge, plus its `seed`, and for practice its `level`: easy, standard, hard or custom), `profile` and `prefs`. **Record → Backup and other devices** saves everything as a file, sends it through the phone's share sheet, or copies it as `MINDCASE1.` text; restoring on another device merges (adds runs, never deletes). **Delete all data** removes only keys with that prefix.

## Witness Statement

Every account is generated: random facts (place, time, clothing, marks, name, vehicle, plate…) are told in one of five formats (a statement, an interview transcript, an incident report, a text thread or a dossier), with the scene and the person in either order, several phrasings per fact, filler lines that hold no answers, and questions asked in different words. The default setting, *Mixed*, picks a format per account; Settings can fix one.

## Lineup faces

The portraits in `assets/faces/` are AI-generated by thispersondoesnotexist.com (StyleGAN): none of these people exist. They were picked by hand from about 600 downloads (adults, no hats or sunglasses, facing the camera), choosing for a wide range of ethnicities, since the generator itself mostly produces light-skinned faces. Each is tagged in `js/lib/photos.js` by gender, age band, skin tone and hair, which the *close* setting uses to choose look-alike decoys. The lineup shows them in black and white, mirrored and cropped closer, so players have to recognise the face rather than match the picture. Check the image licence before any commercial use. To add faces, drop more JPEGs in the folder and add a row to the table in `photos.js`.


## Your average and reference ranges

Results are only compared with runs played the same way: the same difficulty (Easy, Standard, Hard), or for Custom, exactly the same settings. Daily and challenge runs count as Standard. The brief shows your average (last 10 runs), best and last run at the difficulty you are about to play; the result page compares the new run with that average; the Record page lists the average per game.

Where a published adult figure exists, a game gives `reference(settings)` → `{ low, high, text, source }`, shown as "Typical adult" on the brief and the result, and as a band on the trend chart:

- Digit Span: 6–7 digits forward, 4–5 backward (adult norms for the Wechsler digit span test; Miller, 1956). Not shown for binary digits.
- Grid Sequence: 5–6, from the Corsi block-tapping test, the closest published task (e.g. Kessels et al., 2000).

Both come from tests run differently (spoken digits at one a second; nine scattered blocks with no repeats), so they are a rough guide. The other games have no published figures for their task, so they show none rather than an invented one.
