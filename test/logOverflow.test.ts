import test from 'node:test';
import assert from 'node:assert/strict';
import { computeToolbarFit } from '../src/webview/log/filterBarLayout';

const search = 210;
const chips = [100, 56, 56, 56, 26, 11, 26]; // Branch, User, Date, Paths, Graph, separator, New Tab
const actions = 112;
const arrow = 26;
const gap = 2;

const total = (k: number, showArrow: boolean, showActions: boolean) =>
  search +
  chips.slice(0, k).reduce((a, b) => a + b, 0) +
  (showArrow ? arrow : 0) +
  (showActions ? actions : 0) +
  gap * (2 + (showArrow ? 1 : 0) + (showActions ? 1 : 0) + Math.max(0, k - 1));

test('wide toolbar shows every chip inline without the arrow', () => {
  const avail = total(chips.length, false, true);
  const fit = computeToolbarFit(avail, search, chips, actions, arrow, gap);
  assert.deepEqual(fit, { visibleChips: chips.length, showArrow: false, showActions: true });
});

test('moderate width shows as many chips as fit and collapses only the rest into the arrow', () => {
  // Enough for search + Branch + User + Date + arrow + actions, but not Paths.
  const avail = total(3, true, true);
  const fit = computeToolbarFit(avail, search, chips, actions, arrow, gap);
  assert.deepEqual(fit, { visibleChips: 3, showArrow: true, showActions: true });
  assert.ok(total(4, true, true) > avail, 'the 4th chip must not fit');
});

test('narrow toolbar collapses all chips, keeping actions inline while they fit', () => {
  const avail = total(0, true, true);
  assert.deepEqual(computeToolbarFit(avail, search, chips, actions, arrow, gap), { visibleChips: 0, showArrow: true, showActions: true });
});

test('very narrow toolbar collapses actions too', () => {
  const avail = total(0, true, false);
  assert.deepEqual(computeToolbarFit(avail, search, chips, actions, arrow, gap), { visibleChips: 0, showArrow: true, showActions: false });
});
