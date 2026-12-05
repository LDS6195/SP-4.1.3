import { getDraftTier, hasDebuted } from '../data/wrestlers.js';
import { CAMPAIGN_SHOWS, FOUNDING_PACK } from '../data/cards.js';

export function validateGameMode(mode, timeline, pool) {
  if (mode !== 'historical' && mode !== 'shuffle') throw new Error('Invalid game mode.');
  if (mode === 'historical') return;
  if (!timeline || typeof timeline !== 'object' || Array.isArray(timeline)) {
    throw new Error('Shuffle save is missing its debut timeline.');
  }
  for (const wrestler of pool) {
    if (wrestler.custom || getDraftTier(wrestler) === 'celebrity') continue;
    const debut = timeline[wrestler.id];
    if (!Number.isInteger(debut) || debut < 1 || debut > CAMPAIGN_SHOWS) {
      throw new Error(`Invalid Shuffle debut for ${wrestler.name}.`);
    }
  }
}

export function createShuffleTimeline(pool, rng = Math.random) {
  const candidates = pool.filter(w => !w.custom && !w.retired && !w.deceased && getDraftTier(w) !== 'celebrity');
  for (let index = candidates.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(rng() * (index + 1));
    [candidates[index], candidates[swap]] = [candidates[swap], candidates[index]];
  }
  const dayOne = new Set();
  for (const { tier, count } of FOUNDING_PACK) {
    const tierPool = candidates.filter(w => getDraftTier(w) === tier);
    if (tierPool.length < count) throw new Error(`Not enough ${tier} wrestlers for the starter pack.`);
    // Leave a same-tier alternative for the founding redraw.
    tierPool.slice(0, count + 1).forEach(w => dayOne.add(w.id));
  }
  const dayOneCount = Math.max(dayOne.size, candidates.filter(w => hasDebuted(w, 1)).length);
  candidates.filter(w => !dayOne.has(w.id)).slice(0, dayOneCount - dayOne.size).forEach(w => dayOne.add(w.id));
  const timeline = {};
  candidates.forEach(wrestler => {
    timeline[wrestler.id] = dayOne.has(wrestler.id) ? 1 : 2 + Math.floor(rng() * (CAMPAIGN_SHOWS - 1));
  });
  validateGameMode('shuffle', timeline, pool);
  return timeline;
}
