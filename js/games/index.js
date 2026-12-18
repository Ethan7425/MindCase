// Game registry. To add a game: create js/games/<yourGame>.js that follows
// the game contract (see README), import it here, and add it to the array.
// The order here is the order of the case files on the home page.

import digitSpan from './digitSpan.js';
import gridSequence from './gridSequence.js';
import sceneChange from './sceneChange.js';
import cardCount from './cardCount.js';
import witness from './witness.js';
import lineup from './lineup.js';
import plates from './plates.js';
import names from './names.js';

export const games = [digitSpan, gridSequence, sceneChange, cardCount, witness, lineup, plates, names];

export const getGame = (id) => games.find((g) => g.id === id) ?? null;

/** "004" for the fourth registered game. */
export const caseNumber = (game) => String(games.indexOf(game) + 1).padStart(3, '0');

/** The game a decoded challenge code points at (new codes carry a tag). */
export const challengeGame = (challenge) =>
  !challenge ? null : challenge.gameId ? getGame(challenge.gameId) : (games.find((g) => g.tag === challenge.tag) ?? null);
