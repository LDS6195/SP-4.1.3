export const GAME_TITLE = 'World Wrestling Fantasy';
export const GAME_ACRONYM = 'WWF';
export const GAME_EMAIL_DOMAIN = 'worldwrestlingfantasy.com';

export function migrateCompanyIdentity(company) {
  if (company.name === 'Rival Promotion' && company.acronym === 'RP') {
    return { ...company, name: GAME_TITLE, acronym: GAME_ACRONYM };
  }
  return company;
}
