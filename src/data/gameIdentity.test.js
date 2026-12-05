import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateCompanyIdentity } from './gameIdentity.js';

test('Legacy default company branding is migrated without changing the campaign identity settings', () => {
  const company = { name: 'Rival Promotion', acronym: 'RP', named: true, homeCity: 'Austin, TX', logoStyle: 'seal' };
  assert.deepEqual(migrateCompanyIdentity(company), {
    ...company, name: 'World Wrestling Fantasy', acronym: 'WWF',
  });
  assert.equal(company.name, 'Rival Promotion');
});

test('Custom company names and acronyms survive the game rename', () => {
  for (const company of [
    { name: 'Test Wrestling', acronym: 'TST', named: true },
    { name: 'Regional Power', acronym: 'RP', named: true },
    { name: 'Rival Promotion', acronym: 'ALT', named: true },
  ]) {
    assert.deepEqual(migrateCompanyIdentity(company), company);
  }
});
