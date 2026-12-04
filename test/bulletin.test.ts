import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildFootballBulletin } from '../amplify/shared/football/bulletin';
import type { Match } from '../amplify/shared/football/types';

const NOW = new Date('2026-12-04T11:20:00Z'); // vrijdag 12:20 NL
const m = (id: number, date: string, status: string, goals: [number | null, number | null] = [null, null], pens: [number | null, number | null] = [null, null], key = 'la-liga'): Match => ({
  id, competition: { key, label: key === 'la-liga' ? 'La Liga' : 'Eredivisie' }, date, status: { short: status, long: status, elapsed: null }, round: 'R', venue: null,
  home: { id: 1, name: 'Thuis', logo: '' }, away: { id: 2, name: 'Uit', logo: '' }, goals: { home: goals[0], away: goals[1] }, penalties: { home: pens[0], away: pens[1] },
});

test('een oude onderbroken wedstrijd is geen live-item', () => {
  const items = buildFootballBulletin([[m(1, '2026-10-01T19:00:00Z', 'INT', [0, 0], [0, 0])]], [], NOW);
  assert.equal(items.filter((i) => i.type === 'live').length, 0);
});

test('een wedstrijd die nu bezig is wel, zonder strafschoppen in de titel', () => {
  const items = buildFootballBulletin([[m(2, '2026-12-04T10:30:00Z', '2H', [1, 0], [0, 0])]], [], NOW);
  const live = items.find((i) => i.type === 'live')!;
  assert.match(live.title, /Thuis - Uit 1-0$/);
});

test('strafschoppen alleen na een strafschoppenserie', () => {
  const items = buildFootballBulletin([[m(3, '2026-12-03T19:00:00Z', 'PEN', [2, 2], [4, 5]), m(4, '2026-12-03T19:00:00Z', 'FT', [1, 0], [0, 0])]], [], NOW);
  assert.ok(items.some((i) => i.title.endsWith('2-2 (4-5 na strafschoppen)')));
  assert.ok(items.some((i) => i.title.endsWith('Thuis - Uit 1-0')));
});

test('programma bevat de hele dag, ook wedstrijden later dan 48 uur vooruit', () => {
  const sunday = [m(5, '2026-12-06T11:15:00Z', 'NS', [null, null], [null, null], 'eredivisie'), m(6, '2026-12-06T13:30:00Z', 'NS', [null, null], [null, null], 'eredivisie'), m(7, '2026-12-06T15:45:00Z', 'NS', [null, null], [null, null], 'eredivisie')];
  const items = buildFootballBulletin([sunday], [], NOW);
  const p = items.find((i) => i.id === 'programma-eredivisie-2026-12-06')!;
  assert.equal(p.text, '12:15 Thuis - Uit; 14:30 Thuis - Uit; 16:45 Thuis - Uit.');
  assert.equal(p.date, NOW.toISOString(), 'geen pubDate in de toekomst');
  // Maandag valt buiten vandaag/morgen/overmorgen
  const monday = buildFootballBulletin([[m(8, '2026-12-07T19:00:00Z', 'NS')]], [], NOW);
  assert.equal(monday.filter((i) => i.type === 'programma').length, 0);
});
