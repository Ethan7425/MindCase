// How to play: the rules of the daily case, challenges and points, then one
// section per case file, built from each game's own instructions.

import { el, add } from '../lib/ui.js';
import { games, caseNumber } from '../games/index.js';
import { previewFigure, realLifeNotes } from '../lib/hud.js';
import { FILES_PER_DAY } from '../lib/daily.js';

const GENERAL = [
  {
    id: 'daily',
    title: 'The daily case',
    body: [
      `Every day there is one case of ${FILES_PER_DAY} files, picked from the cabinet. Everyone gets the same files with the same digits, cards, faces and statements, so your score can be compared with anyone’s.`,
      'Daily files use the standard settings and count once: your first finished run is the one on record. Quitting before the end doesn’t count, and you can practise any file afterwards without touching your daily score.',
      'A new case opens at midnight UTC. Close all three files on consecutive days to build a streak.',
    ],
  },
  {
    id: 'points',
    title: 'Points',
    body: [
      'Each file is worth up to 100 points, so different games can be added together. Percent scores count as they are. Span games score their result against a strong mark: 12 digits, 12 tiles or 40 cards earn the full 100.',
      'The bars in shared results show the same thing in ten steps.',
    ],
  },
  {
    id: 'challenges',
    title: 'Challenging a friend',
    body: [
      'After any file played on standard settings, the result offers a challenge code. It carries the exact case you played and your score, nothing else.',
      'A code reads like CC-1KQM-2XD-18: the file, the case itself in two groups, then your score. Letters that look like digits (I, L, O, U) are never used, and capitals don’t matter, so it can be read out loud or typed from a screenshot.',
      'Your friend opens the link, scans the QR code from your screen, or types the code on the Cases page, and plays the identical case. At the end they see both scores side by side and can send theirs straight back.',
    ],
  },
  {
    id: 'practice',
    title: 'What practice does',
    body: [
      'Scores on tasks like these go up with practice. Studies of memory training find that most of the gain stays with the trained task and carries over little to general reasoning or school results (Melby-Lervåg & Hulme, 2013; Simons et al., 2016).',
      'A strategy is different: chunking digits, sweeping a scene in order or saying a plate in two halves works on any similar task, not only this one. Each file’s “In real life” notes say where the skill is used.',
    ],
  },
  {
    id: 'sharing',
    title: 'Sharing a result',
    body: [
      'Results come as a picture of the case file and as a few lines of text that paste cleanly into any chat. Share sends either through your phone or computer’s share menu; Copy text and Save image work everywhere.',
      'Nothing is uploaded: the picture is drawn in your browser, and your history stays in this browser only.',
    ],
  },
];

export function render(view) {
  const sections = [
    ...GENERAL.map((s) => ({ ...s, label: null })),
    ...games.map((game) => ({
      id: game.id,
      label: `No. ${caseNumber(game)}`,
      title: game.name,
      body: [game.description],
      steps: game.instructions,
      foot: `Scored in ${game.scoreUnit === '%' ? 'percent' : game.scoreUnit}.`,
      href: `#/play/${game.id}`,
      game,
    })),
  ];

  add(view,
    el('section', { class: 'page-head' }, el('h1', {}, 'How to play'), el('p', { class: 'muted' }, 'The daily case, challenges and points, then every file in the cabinet.')),
    el(
      'div',
      { class: 'settings-layout' },
      el(
        'nav',
        { class: 'settings-index', 'aria-label': 'Topics' },
        el(
          'ol',
          {},
          sections.map((s) =>
            el(
              'li',
              {},
              el(
                'button',
                { type: 'button', class: 'index-link', onclick: () =>
                    document
                      .getElementById(`topic-${s.id}`)
                      ?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }),
                },
                s.label ? el('span', { class: 'mono' }, s.label) : null,
                s.title
              )
            )
          )
        )
      ),
      el(
        'div',
        { class: 'settings-forms' },
        sections.map((s) =>
          el(
            'section',
            { class: 'panel settings-section topic', id: `topic-${s.id}` },
            s.label ? el('p', { class: 'file-label mono' }, s.label) : null,
            el('h2', {}, s.title),
            s.game ? previewFigure(s.game) : null,
            s.body.map((p) => el('p', {}, p)),
            s.steps?.length ? el('ol', { class: 'procedure' }, s.steps.map((line) => el('li', {}, line))) : null,
            s.foot ? el('p', { class: 'muted' }, s.foot) : null,
            s.game ? realLifeNotes(s.game, 'h3') : null,
            s.href ? el('a', { class: 'btn btn-ghost', href: s.href }, 'Practise it') : null
          )
        )
      )
    )
  );
}
