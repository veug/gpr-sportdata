import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ApiSportsClient } from '../amplify/shared/lib/apisports';
import { ImageMirror } from '../amplify/shared/lib/images';
import { MemoryStore } from '../amplify/shared/lib/store';
import { runDaily, runWatch } from '../amplify/shared/f1/collect';
import type { CalendarFile, GridFile, ResultsFile } from '../amplify/shared/f1/types';
import { fakeApi } from './helpers';

const comp = { id: 23, name: 'Abu Dhabi Grand Prix', location: { country: 'Abu Dhabi', city: 'Yas Marina' } };
const circuit = { id: 23, name: 'Yas Marina Circuit', image: 'https://media.api-sports.io/formula-1/circuits/23.png' };
const session = (id: number, type: string, date: string, status = 'Scheduled') => ({ id, competition: comp, circuit, season: 2026, type, laps: { current: null, total: 58 }, distance: '306 Kms', date, status, timezone: 'utc' });
const driver = (id: number, name: string) => ({ id, name, abbr: name.slice(0, 3).toUpperCase(), number: id, image: `https://media.api-sports.io/formula-1/drivers/${id}.png` });
const team = { id: 1, name: 'Red Bull Racing', logo: 'https://media.api-sports.io/formula-1/teams/1.png' };
const ranking = (race: number) => [driver(25, 'Max Verstappen'), driver(20, 'Lewis Hamilton'), driver(5, 'Lando Norris')].map((d, i) => ({ race: { id: race }, driver: d, team, position: i + 1, time: i ? `+${i * 2}.1` : '1:26:07', laps: 58, grid: String(i + 1), pits: 1, gap: null }));

function routes(status: Record<number, string>) {
  const all = () => [
    session(101, '1st Practice', '2026-12-04T09:30:00Z', status[101]),
    session(104, '1st Qualifying', '2026-12-05T14:00:00Z', status[104]),
    session(105, '2nd Qualifying', '2026-12-05T14:25:00Z', status[105]),
    session(106, '3rd Qualifying', '2026-12-05T14:50:00Z', status[106]),
    session(107, 'Race', '2026-12-06T13:00:00Z', status[107]),
  ];
  return (u: URL) => {
    const p = u.pathname, q = u.searchParams;
    if (p === '/races' && q.get('season')) return all();
    if (p === '/races' && q.get('id')) return all().filter((s) => s.id === Number(q.get('id')));
    if (p === '/rankings/races') return ranking(Number(q.get('race')));
    if (p === '/rankings/startinggrid') return ranking(Number(q.get('race'))).map(({ race, driver, team, position }) => ({ race, driver, team, position, time: '1:22.1' }));
    if (p === '/rankings/fastestlaps') return [{ race: { id: 107 }, driver: driver(20, 'Lewis Hamilton'), team, position: 1, lap: 55, time: '1:26.103', avg_speed: '220.1' }];
    if (p === '/pitstops') return [];
    if (p === '/rankings/drivers') return [driver(25, 'Max Verstappen'), driver(5, 'Lando Norris')].map((d, i) => ({ position: i + 1, driver: d, team, points: 400 - i * 30, wins: 9 - i, behind: i * 30, season: 2026 }));
    if (p === '/rankings/teams') return [{ position: 1, team, points: 600, season: 2026 }];
    throw new Error('onverwachte call ' + u);
  };
}

const mk = (fake: ReturnType<typeof fakeApi>, store: MemoryStore, now: string) => {
  const api = new ApiSportsClient('f1', 'k', store, { fetch: fake.fetch, now: () => new Date(now) });
  return { api, store, images: new ImageMirror(undefined, store, undefined), now: () => new Date(now) };
};

test('f1 daily: kalender per raceweekend, stand en programma in het bulletin', async () => {
  const store = new MemoryStore();
  const fake = fakeApi(routes({}));
  await runDaily(mk(fake, store, '2026-12-02T08:00:00Z'));
  const cal = (await store.getJson<CalendarFile>('f1/calendar.json'))!;
  assert.equal(cal.weekends.length, 1);
  assert.deepEqual(cal.weekends[0].sessions.map((s) => s.label), ['Eerste vrije training', 'Kwalificatie 1', 'Kwalificatie 2', 'Kwalificatie 3', 'Race']);
  assert.equal(fake.calls.length, 3);
  const rss = (await store.getText('f1/bulletin.rss'))!;
  assert.match(rss, /<title>Abu Dhabi Grand Prix: programma<\/title>/);
  assert.match(rss, /Race: zo 6 dec/);
});

test('f1 watch: geen sessie bezig = geen calls; daarna uitslag, startopstelling, race en stand', async () => {
  const store = new MemoryStore();
  const status: Record<number, string> = {};
  const fake = fakeApi(routes(status));
  await runDaily(mk(fake, store, '2026-12-02T08:00:00Z'));

  const n0 = fake.calls.length;
  assert.deepEqual(await runWatch(mk(fake, store, '2026-12-03T08:00:00Z')), { calls: 0 });
  assert.equal(fake.calls.length, n0);

  // Kwalificatie 3 bezig, dan klaar
  status[104] = status[105] = 'Completed';
  status[106] = 'Live';
  await runWatch(mk(fake, store, '2026-12-05T15:00:00Z'));
  assert.ok(!(await store.getText('f1/results/106.json')));
  status[106] = 'Completed';
  await runWatch(mk(fake, store, '2026-12-05T15:30:00Z'));
  const q3 = (await store.getJson<ResultsFile>('f1/results/106.json'))!;
  assert.equal(q3.results[0].driver.name, 'Max Verstappen');
  const grid = (await store.getJson<GridFile>('f1/grid/107.json'))!;
  assert.equal(grid.grid.length, 3);
  let rss = (await store.getText('f1/bulletin.rss'))!;
  assert.match(rss, /kwalificatie 3: pole voor Max Verstappen/);
  assert.match(rss, /startopstelling/);

  // Race klaar: uitslag, snelste ronde, stand
  status[107] = 'Completed';
  await runWatch(mk(fake, store, '2026-12-06T15:00:00Z'));
  rss = (await store.getText('f1/bulletin.rss'))!;
  assert.match(rss, /Abu Dhabi Grand Prix, race: Max Verstappen wint/);
  assert.match(rss, /Snelste ronde: Lewis Hamilton \(1:26.103, ronde 55\)/);
  assert.match(rss, /Stand wereldkampioenschap na Abu Dhabi Grand Prix/);

  // Alles binnen: geen calls meer
  const n1 = fake.calls.length;
  await runWatch(mk(fake, store, '2026-12-06T15:10:00Z'));
  assert.equal(fake.calls.length, n1);
});
