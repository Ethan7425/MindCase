// Checks that the offline copy (sw.js) and the manifest match the files on
// disk, so a new script or icon can't be forgotten and break offline play.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const read = (file) => readFileSync(join(root, file), 'utf8');

function filesUnder(dir) {
  return readdirSync(join(root, dir)).flatMap((name) => {
    const path = join(dir, name);
    if (name.startsWith('.')) return [];
    return statSync(join(root, path)).isDirectory() ? filesUnder(path) : [relative('.', path)];
  });
}

const sw = read('sw.js');
const listed = [...sw.match(/const APP_FILES = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
const faceCount = Number(sw.match(/const FACE_COUNT = (\d+);/)[1]);

test('every app file is stored for offline play', () => {
  const needed = ['index.html', 'manifest.webmanifest', ...filesUnder('js'), ...filesUnder('css'), ...filesUnder('assets/icons')];
  const missing = needed.filter((f) => !listed.includes(f));
  assert.deepEqual(missing, [], 'add these to APP_FILES in sw.js');
});

test('every stored file exists', () => {
  const gone = listed.filter((f) => f !== './' && !existsSync(join(root, f)));
  assert.deepEqual(gone, []);
});

test('the face count matches assets/faces', () => {
  const faces = filesUnder('assets/faces').filter((f) => f.endsWith('.jpg'));
  assert.equal(faceCount, faces.length);
  for (let i = 1; i <= faceCount; i++) {
    assert.ok(existsSync(join(root, 'assets/faces', `${String(i).padStart(2, '0')}.jpg`)), `face ${i}`);
  }
});

test('the manifest is installable', () => {
  const manifest = JSON.parse(read('manifest.webmanifest'));
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.name && manifest.short_name && manifest.start_url);
  const sizes = manifest.icons.map((i) => `${i.sizes} ${i.purpose}`);
  assert.ok(sizes.includes('192x192 any'));
  assert.ok(sizes.includes('512x512 any'));
  assert.ok(sizes.includes('512x512 maskable'));
  for (const icon of manifest.icons) assert.ok(existsSync(join(root, icon.src)), icon.src);
  const html = read('index.html');
  assert.match(html, /rel="manifest" href="manifest.webmanifest"/);
  assert.match(html, /rel="apple-touch-icon"/);
});
