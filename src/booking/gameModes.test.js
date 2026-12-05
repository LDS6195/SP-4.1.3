import test from 'node:test';
import assert from 'node:assert/strict';
import { wrestlers, getDraftTier, hasDebuted, debutShowFor } from '../data/wrestlers.js';
import { CAMPAIGN_SHOWS, FOUNDING_PACK } from '../data/cards.js';
import { rollFoundingPack, redrawFoundingCard, buildAnnualBoard } from './cardEngine.js';
import { createShuffleTimeline, validateGameMode } from './gameModes.js';

function seededRng(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

const pool = wrestlers.filter(w => !w.custom && getDraftTier(w) !== 'celebrity');

test('Historical retains the original debut gates', () => {
  for (const wrestler of pool) {
    assert.equal(debutShowFor(wrestler), wrestler.debutShow ?? 0);
    for (const show of [1, 12, 120, CAMPAIGN_SHOWS]) {
      assert.equal(hasDebuted(wrestler, show), !wrestler.debutShow || show >= wrestler.debutShow);
    }
  }
});

test('Shuffle preserves day-one pool size, founding tiers, and same-tier redraws', () => {
  const historicallyAvailable = pool.filter(w => hasDebuted(w, 1)).length;
  for (let seed = 1; seed <= 100; seed += 1) {
    const rng = seededRng(seed);
    const timeline = createShuffleTimeline(pool, rng);
    const available = pool.filter(w => hasDebuted(w, 1, timeline));
    assert.equal(available.length, historicallyAvailable);
    const cards = rollFoundingPack(available, { getTier: getDraftTier, rng });
    assert.equal(new Set(cards.map(card => card.id)).size, 14);
    for (const { tier, count } of FOUNDING_PACK) {
      assert.equal(cards.filter(card => card.tier === tier).length, count);
      const index = cards.findIndex(card => card.tier === tier);
      const redraw = redrawFoundingCard(cards, index, available, { getTier: getDraftTier, rng });
      assert.equal(redraw.ok, true);
      assert.equal(getDraftTier(redraw.drawn), tier);
      assert.ok(!cards.some(card => card.id === redraw.drawn.id));
    }
  }
});

test('Every wrestler can start or arrive later; timelines vary without mutating history', () => {
  const original = pool.map(w => w.debutShow);
  const started = new Set();
  const later = new Set();
  const schedules = new Set();
  const laterShows = new Set();
  for (let seed = 1; seed <= 300; seed += 1) {
    const timeline = createShuffleTimeline(pool, seededRng(seed));
    schedules.add(JSON.stringify(pool.map(w => timeline[w.id])));
    for (const wrestler of pool) {
      const debut = timeline[wrestler.id];
      assert.ok(Number.isInteger(debut) && debut >= 1 && debut <= CAMPAIGN_SHOWS);
      (debut === 1 ? started : later).add(wrestler.id);
      if (debut > 1) laterShows.add(debut);
      assert.equal(hasDebuted(wrestler, debut, timeline), true);
      if (debut > 1) assert.equal(hasDebuted(wrestler, debut - 1, timeline), false);
    }
  }
  assert.equal(started.size, pool.length);
  assert.equal(later.size, pool.length);
  assert.equal(schedules.size, 300);
  assert.ok(laterShows.has(2) && laterShows.has(CAMPAIGN_SHOWS));
  assert.deepEqual(pool.map(w => w.debutShow), original);
});

test('Saved Shuffle timelines round-trip and gate later free-agent boards', () => {
  const timeline = createShuffleTimeline(pool, seededRng(42));
  const restored = JSON.parse(JSON.stringify({ gameMode: 'shuffle', debutTimeline: timeline }));
  validateGameMode(restored.gameMode, restored.debutTimeline, pool);
  assert.deepEqual(restored.debutTimeline, timeline);
  for (const show of [1, 12, 120, CAMPAIGN_SHOWS]) {
    const available = pool.filter(w => hasDebuted(w, show, restored.debutTimeline));
    const board = buildAnnualBoard(available, { getTier: getDraftTier, rng: seededRng(show) });
    assert.ok(board.every(card => timeline[card.id] <= show));
  }
  assert.equal(pool.filter(w => hasDebuted(w, CAMPAIGN_SHOWS, timeline)).length, pool.length);
});

test('Invalid modes and missing or corrupt Shuffle schedules are rejected', () => {
  assert.doesNotThrow(() => validateGameMode('historical', undefined, pool));
  assert.throws(() => validateGameMode('unknown', {}, pool), /Invalid game mode/);
  assert.throws(() => validateGameMode('shuffle', undefined, pool), /missing/);
  const timeline = createShuffleTimeline(pool, seededRng(1));
  timeline[pool[0].id] = CAMPAIGN_SHOWS + 1;
  assert.throws(() => validateGameMode('shuffle', timeline, pool), /Invalid Shuffle debut/);
  delete timeline[pool[0].id];
  assert.throws(() => validateGameMode('shuffle', timeline, pool), /Invalid Shuffle debut/);
});
