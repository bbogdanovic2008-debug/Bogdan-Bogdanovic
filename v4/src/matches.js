// Home matches and prices as published on the club's official site.
// Kick-off times are not announced yet, so none are stored here.
export const MATCHES = [
  { id: 'cukaricki', opponent: 'Čukarički', date: '2027-02-13', cat: 2 },
  { id: 'partizan', opponent: 'Partizan', date: '2027-02-27', cat: 1 },
  { id: 'radnicki-nis', opponent: 'Radnički Niš', date: '2027-03-13', cat: 2 },
  { id: 'mladost', opponent: 'Mladost', date: '2027-03-27', cat: 3 },
];

/** RSD per category. North and south are examples, the club's price list has no price for them. Category 1 is set by the club's board before each match. */
export const PRICES = {
  1: null,
  2: { center: 1000, west: 800, east: 500, north: 500, south: 500 },
  3: { center: 800, west: 500, east: 300, north: 300, south: 300 },
};

export const NO_TIME = 'Termin još nije objavljen';
export const NO_PRICE = 'Cena se objavljuje pre utakmice';
export const OFFICIAL_SALES = 'https://fkvojvodina.mojekarte.rs/scc/all.html';

/** 'center' for Z3..Z5 (the letters ВОША), 'west' for other Z, 'east' for I1..I6. */
export function zone(sector) {
  if (/^I[1-6]$/.test(sector)) return 'east';
  if (/^Z[3-5]$/.test(sector)) return 'center';
  if (/^S[1-5]$/.test(sector)) return 'north';
  if (/^J[1-3]$/.test(sector)) return 'south';
  return /^Z[1267]$/.test(sector) ? 'west' : null;
}

export function priceFor(matchId, sector) {
  const match = MATCHES.find((m) => m.id === matchId);
  return PRICES[match?.cat]?.[zone(sector)] ?? null;
}

const MONTHS = ['januara', 'februara', 'marta', 'aprila', 'maja', 'juna', 'jula', 'avgusta', 'septembra', 'oktobra', 'novembra', 'decembra'];

/** '2027-02-13' -> '13. februara 2027.' Reads the string itself, so no time zone is involved. */
export const fmtDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d}. ${MONTHS[m - 1]} ${y}.`;
};
