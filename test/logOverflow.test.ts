import test from 'node:test';
import assert from 'node:assert/strict';
import { computeToolbarLayout } from '../src/webview/log/filterBarLayout';

const search = 210;
const chips = 430;
const actions = 112;
const arrow = 26;
const gap = 2;

test('wide toolbar shows all filters inline without the arrow', () => {
  const needed = search + chips + actions + gap * 4;
  assert.equal(computeToolbarLayout(needed, search, chips, actions, arrow, gap), 'full');
  assert.equal(computeToolbarLayout(needed + 100, search, chips, actions, arrow, gap), 'full');
});

test('narrow toolbar collapses the filter chips into the arrow, keeping actions inline', () => {
  const avail = search + arrow + actions + gap * 4;
  assert.equal(computeToolbarLayout(avail, search, chips, actions, arrow, gap), 'chips');
  assert.equal(computeToolbarLayout(avail + 20, search, chips, actions, arrow, gap), 'chips');
});

test('very narrow toolbar collapses the action buttons too', () => {
  const avail = search + arrow + gap * 3;
  assert.equal(computeToolbarLayout(avail, search, chips, actions, arrow, gap), 'all');
  assert.equal(computeToolbarLayout(avail - 10, search, chips, actions, arrow, gap), 'all');
});
