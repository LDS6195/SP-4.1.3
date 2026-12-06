import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const STORAGE_KEY = 'rival-promotion-booking-v8';

test('Startup save management preserves campaigns until a valid replacement is stored', async t => {
  // The save tests do not need the Vite-only image catalog.
  const hooks = registerHooks({
    load(url, context, nextLoad) {
      if (url.endsWith('/src/data/vinyls.js')) {
        return { format: 'module', source: 'export const getVinylRecord = () => undefined;', shortCircuit: true };
      }
      return nextLoad(url, context);
    },
  });
  t.after(() => hooks.deregister());
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const data = new Map();
  const storage = {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
  };
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  t.after(() => {
    if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
    else delete globalThis.localStorage;
  });
  let loadNumber = 0;
  const loadState = () => import(`./bookingState.js?save-test=${loadNumber++}`);
  let booking = await loadState();
  assert.equal(booking.hasSavedGame(), false);
  assert.equal(booking.getState().modeSelected, false);
  assert.equal(data.has(STORAGE_KEY), false);

  booking.startNewGame('historical');
  let saved = JSON.parse(data.get(STORAGE_KEY));
  assert.equal(saved.gameMode, 'historical');
  assert.equal(saved.modeSelected, true);
  assert.ok(saved.show.matches.every(match => Number(match.id.slice(1)) <= saved.matchSeq));
  booking = await loadState();
  assert.equal(booking.hasSavedGame(), true);

  const campaign = { ...JSON.parse(booking.exportGameData()), company: {
    ...booking.getState().company, name: 'My Saved Promotion', acronym: 'MSP', named: true,
  } };
  booking.importGameData(JSON.stringify(campaign));
  booking = await loadState();
  const previous = data.get(STORAGE_KEY);
  assert.equal(booking.getState().company.name, 'My Saved Promotion');
  assert.throws(() => booking.startNewGame('invalid'), /mode/i);
  assert.throws(() => booking.importGameData('{}'), /Invalid/);
  assert.throws(() => booking.importGameData(JSON.stringify({ show: true, career: true })), /Invalid/);
  assert.throws(() => booking.importGameData(JSON.stringify({ ...campaign, showNumber: '1' })), /Invalid/);
  assert.throws(() => booking.importGameData('not json'), SyntaxError);
  assert.equal(data.get(STORAGE_KEY), previous);

  storage.setItem = () => { throw new Error('Storage full'); };
  assert.throws(() => booking.startNewGame('historical'), /Storage full/);
  assert.throws(() => booking.importGameData(JSON.stringify(campaign)), /Storage full/);
  assert.equal(data.get(STORAGE_KEY), previous);
  storage.setItem = (key, value) => data.set(key, value);

  booking.startNewGame('shuffle');
  saved = JSON.parse(data.get(STORAGE_KEY));
  assert.equal(saved.gameMode, 'shuffle');
  assert.equal(saved.company.named, false);
  assert.equal(saved.showNumber, 1);
  assert.ok(Object.keys(saved.debutTimeline).length > 0);
  booking = await loadState();
  assert.equal(booking.hasSavedGame(), true);
  assert.deepEqual(booking.getState().debutTimeline, saved.debutTimeline);

  data.set(STORAGE_KEY, '{}');
  const originalError = console.error;
  const errors = [];
  console.error = (...args) => errors.push(args);
  try {
    booking = await loadState();
  } finally {
    console.error = originalError;
  }
  assert.equal(booking.hasSavedGame(), false);
  assert.match(booking.getSaveLoadError(), /Unable to load your browser save/);
  assert.equal(errors.length, 1);
  assert.equal(data.get(STORAGE_KEY), '{}');
});
