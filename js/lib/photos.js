// Photo faces for the Lineup game.
//
// The portraits in assets/faces/ were made by a face-generating AI
// (thispersondoesnotexist.com): none of these people exist. Each one is
// tagged by hand so "look-alike" lineups can pick decoys that resemble the
// suspects: same gender presentation and age band, ideally the same hair.
// Everything here is pure, so it is tested in Node.

import { pick, shuffle } from './ui.js';

// [file, gender (f/m), age (y young adult, m middle-aged, o older), skin tone (l/m/d), hair]
const TABLE = [
  ['01', 'f', 'm', 'l', 'brown'],
  ['02', 'f', 'y', 'l', 'brown'],
  ['03', 'm', 'y', 'm', 'dark'],
  ['04', 'm', 'm', 'l', 'blond'],
  ['05', 'm', 'y', 'l', 'brown'],
  ['06', 'f', 'y', 'l', 'red'],
  ['07', 'm', 'y', 'l', 'brown'],
  ['08', 'f', 'm', 'l', 'blond'],
  ['09', 'm', 'm', 'l', 'dark'],
  ['10', 'f', 'y', 'l', 'brown'],
  ['11', 'f', 'y', 'l', 'brown'],
  ['12', 'f', 'y', 'l', 'brown'],
  ['13', 'm', 'y', 'l', 'dark'],
  ['14', 'f', 'y', 'l', 'brown'],
  ['15', 'm', 'o', 'l', 'grey'],
  ['16', 'f', 'm', 'm', 'dark'],
  ['17', 'm', 'o', 'l', 'grey'],
  ['18', 'f', 'y', 'm', 'dark'],
  ['19', 'f', 'm', 'm', 'dark'],
  ['20', 'f', 'm', 'l', 'dark'],
  ['21', 'm', 'm', 'l', 'dark'],
  ['22', 'f', 'y', 'm', 'dark'],
  ['23', 'f', 'y', 'l', 'blond'],
  ['24', 'm', 'y', 'l', 'brown'],
  ['25', 'f', 'y', 'l', 'dark'],
  ['26', 'f', 'y', 'l', 'brown'],
  ['27', 'f', 'y', 'd', 'dark'],
  ['28', 'm', 'y', 'l', 'blond'],
  ['29', 'm', 'y', 'l', 'brown'],
  ['30', 'm', 'm', 'l', 'blond'],
  ['31', 'm', 'm', 'm', 'dark'],
  ['32', 'm', 'o', 'l', 'grey'],
  ['33', 'm', 'y', 'l', 'brown'],
  ['34', 'f', 'y', 'l', 'brown'],
  ['35', 'f', 'y', 'm', 'dark'],
  ['36', 'f', 'y', 'l', 'red'],
  ['37', 'f', 'y', 'l', 'brown'],
  ['38', 'm', 'm', 'l', 'brown'],
  ['39', 'f', 'y', 'l', 'brown'],
  ['40', 'f', 'y', 'l', 'blond'],
  ['41', 'f', 'm', 'l', 'brown'],
  ['42', 'm', 'm', 'l', 'brown'],
  ['43', 'f', 'm', 'm', 'dark'],
  ['44', 'f', 'm', 'm', 'dark'],
  ['45', 'f', 'y', 'l', 'brown'],
  ['46', 'f', 'y', 'd', 'dark'],
  ['47', 'f', 'y', 'l', 'dark'],
  ['48', 'f', 'y', 'm', 'brown'],
  ['49', 'f', 'm', 'l', 'dark'],
  ['50', 'f', 'm', 'm', 'dark'],
  ['51', 'f', 'm', 'm', 'dark'],
  ['52', 'f', 'm', 'm', 'dark'],
  ['53', 'f', 'o', 'l', 'dark'],
  ['54', 'm', 'o', 'm', 'grey'],
  ['55', 'f', 'm', 'm', 'dark'],
  ['56', 'f', 'y', 'l', 'dark'],
  ['57', 'f', 'y', 'l', 'brown'],
  ['58', 'm', 'o', 'm', 'grey'],
  ['59', 'm', 'y', 'm', 'dark'],
  ['60', 'f', 'm', 'm', 'dark'],
  ['61', 'm', 'm', 'm', 'dark'],
  ['62', 'f', 'y', 'm', 'dark'],
  ['63', 'm', 'y', 'm', 'dark'],
  ['64', 'm', 'y', 'm', 'dark'],
  ['65', 'f', 'm', 'm', 'dark'],
  ['66', 'm', 'y', 'm', 'brown'],
  ['67', 'f', 'y', 'm', 'dark'],
  ['68', 'm', 'y', 'd', 'dark'],
  ['69', 'm', 'm', 'd', 'dark'],
  ['70', 'm', 'o', 'd', 'grey'],
  ['71', 'm', 'm', 'm', 'dark'],
  ['72', 'm', 'y', 'l', 'dark'],
  ['73', 'm', 'm', 'm', 'dark'],
  ['74', 'm', 'm', 'l', 'dark'],
  ['75', 'm', 'm', 'm', 'dark'],
  ['76', 'm', 'y', 'm', 'dark'],
  ['77', 'm', 'm', 'm', 'dark'],
  ['78', 'f', 'y', 'm', 'dark'],
  ['79', 'm', 'y', 'm', 'dark'],
  ['80', 'm', 'y', 'd', 'dark'],
  ['81', 'f', 'm', 'm', 'dark'],
  ['82', 'f', 'o', 'm', 'dark'],
  ['83', 'f', 'm', 'm', 'dark'],
  ['84', 'm', 'y', 'd', 'dark'],
  ['85', 'f', 'y', 'm', 'dark'],
  ['86', 'f', 'm', 'm', 'dark'],
  ['87', 'f', 'y', 'm', 'dark'],
  ['88', 'f', 'y', 'd', 'dark'],
  ['89', 'm', 'y', 'l', 'dark'],
  ['90', 'm', 'y', 'm', 'dark'],
  ['91', 'm', 'm', 'm', 'dark'],
  ['92', 'm', 'y', 'm', 'dark'],
  ['93', 'f', 'y', 'l', 'dark'],
  ['94', 'f', 'y', 'l', 'dark'],
  ['95', 'f', 'm', 'm', 'dark'],
  ['96', 'f', 'y', 'm', 'dark'],
  ['97', 'f', 'm', 'm', 'dark'],
  ['98', 'm', 'm', 'm', 'dark'],
  ['99', 'm', 'y', 'm', 'dark'],
  ['100', 'm', 'y', 'm', 'dark'],
  ['101', 'f', 'y', 'l', 'dark'],
  ['102', 'm', 'y', 'm', 'dark'],
];

// Paths are resolved from this file, not from the page address, so the
// pictures load however the folder is served (sub-folder, other dev server…).
const FACES = new URL('../../assets/faces/', import.meta.url);

export const PHOTOS = TABLE.map(([file, gender, age, tone, hair]) => ({ id: file, src: new URL(`${file}.jpg`, FACES).href, gender, age, tone, hair }));

/** How alike two photos are, from their tags (higher is closer). */
export function likeness(a, b) {
  if (a.gender !== b.gender) return 0;
  // Skin tone counts as much as age: it shows even in black and white, so a
  // look-alike lineup should not leave one face standing out by tone.
  return 1 + (a.age === b.age ? 2 : 0) + (a.tone === b.tone ? 2 : 0) + (a.hair === b.hair ? 1 : 0);
}

/**
 * Suspects to memorise, and a shuffled lineup containing all of them plus
 * decoys. With 'close', each decoy is one of the most similar unused photos
 * to a suspect (taking turns between suspects); with 'distinct', decoys are
 * random. Returns { suspects, lineup, targets: Set of lineup indexes }.
 */
export function makePhotoLineup(suspectCount, size, similarity, photos = PHOTOS) {
  const total = Math.min(size, photos.length);
  const pool = shuffle(photos);
  const suspects = pool.slice(0, Math.min(suspectCount, total - 1));
  const unused = new Set(pool.slice(suspects.length));
  const decoys = [];
  for (let i = 0; decoys.length < total - suspects.length; i++) {
    let next;
    if (similarity === 'close') {
      const target = suspects[i % suspects.length];
      const best = Math.max(...[...unused].map((p) => likeness(target, p)));
      next = pick([...unused].filter((p) => likeness(target, p) === best));
    } else {
      next = [...unused][0];
    }
    unused.delete(next);
    decoys.push(next);
  }
  const lineup = shuffle([...suspects, ...decoys]);
  const targets = new Set(lineup.flatMap((p, i) => (suspects.includes(p) ? [i] : [])));
  return { suspects, lineup, targets };
}
