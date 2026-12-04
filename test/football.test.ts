import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ApiSportsClient, QuotaExceededError } from '../amplify/shared/lib/apisports';
import { ImageMirror } from '../amplify/shared/lib/images';
import { MemoryImageStore, MemoryStore } from '../amplify/shared/lib/store';
import { runDaily, runLive } from '../amplify/shared/football/collect';
import type { CompetitionConfig } from '../amplify/shared/config/competitions';
import type { CompetitionsFile, FixturesFile, StandingsFile } from '../amplify/shared/football/types';
import { fakeApi, fixture, goal, league } from './helpers';

const NOW = new Date('2026-12-06T15:00:00Z'); // zondag 16:00 NL
const config: CompetitionConfig[] = [
  { key: 'eredivisie', label: 'Eredivisie', country: 'Netherlands', names: ['Eredivisie'], group: 'nl' },
  { key: 'nations-league', label: 'Nations League', country: 'World', names: ['UEFA Nations League'], group: 'interlands', dutchOnly: true },
  { key: 'bestaat-niet', label: 'Bestaat niet', country: 'Netherlands', names: ['Foo Cup'], group: 'nl' },
];

function routes(state: { live?: boolean } = {}) {
  return (u: URL) => {
    const p = u.pathname, q = u.searchParams;
    if (u.hostname === 'media.api-sports.io') return 'png';
    if (p === '/leagues' && q.get('country') === 'Netherlands') return [league(88, 'Eredivisie'), league(90, 'KNVB Beker')];
    if (p === '/leagues' && q.get('country') === 'World') return [league(5, 'UEFA Nations League', { topScorers: false })];
    if (p === '/fixtures' && q.get('league') === '88') return [
      fixture(1, 88, 'Ajax', 'PSV', '2026-12-05T19:00:00Z', 'FT', [2, 1]),
      fixture(2, 88, 'Feyenoord', 'AZ', '2026-12-06T15:00:00Z', 'NS'),
      fixture(3, 88, 'Twente', 'Utrecht', '2026-12-07T19:00:00Z', 'NS'),
    ];
    if (p === '/fixtures' && q.get('league') === '5') return [
      fixture(10, 5, 'Netherlands', 'Germany', '2026-11-16T19:45:00Z', 'FT', [1, 1]),
      fixture(11, 5, 'Spain', 'France', '2026-11-16T19:45:00Z', 'FT', [2, 0]),
    ];
    if (p === '/fixtures' && q.get('ids')) {
      const ids = q.get('ids')!.split('-').map(Number);
      const out = [];
      if (ids.includes(1)) out.push(fixture(1, 88, 'Ajax', 'PSV', '2026-12-05T19:00:00Z', 'FT', [2, 1], [goal(12, 'Ajax', 'Brobbey'), goal(40, 'PSV', 'De Jong', 'Penalty'), goal(77, 'Ajax', 'Taylor')]));
      if (ids.includes(2)) out.push(fixture(2, 88, 'Feyenoord', 'AZ', '2026-12-06T15:00:00Z', state.live ? '2H' : 'FT', [1, 0], [goal(23, 'Feyenoord', 'Giménez')]));
      return out;
    }
    if (p === '/standings') return [{ league: { id: Number(q.get('league')), name: 'L', season: 2026, standings: q.get('league') === '5'
      ? [[{ rank: 1, team: { id: 9, name: 'Spain', logo: '' }, points: 9, goalsDiff: 5, group: 'Group A', form: null, description: null, all: { played: 4, win: 3, draw: 0, lose: 1, goals: { for: 8, against: 3 } } }],
         [{ rank: 1, team: { id: 8, name: 'Netherlands', logo: '' }, points: 8, goalsDiff: 4, group: 'Group B', form: null, description: null, all: { played: 4, win: 2, draw: 2, lose: 0, goals: { for: 7, against: 3 } } }]]
      : [[1, 2, 3, 4, 5, 6].map((r) => ({ rank: r, team: { id: r, name: ['PSV', 'Ajax', 'Feyenoord', 'AZ', 'Twente', 'Utrecht'][r - 1], logo: `https://media.api-sports.io/football/teams/${r}.png` }, points: 40 - r * 3, goalsDiff: 10 - r, group: 'Eredivisie', form: 'WWDLW', description: null, all: { played: 15, win: 10, draw: 3, lose: 2, goals: { for: 30, against: 12 } } }))] } }];
    if (p === '/players/topscorers') return [{ player: { id: 7, name: 'Brobbey', photo: 'https://media.api-sports.io/football/players/7.png' }, statistics: [{ team: { id: 1, name: 'Ajax', logo: '' }, games: { appearences: 15 }, goals: { total: 12, assists: 3 } }] }];
    throw new Error('onverwachte call ' + u.toString());
  };
}

function setup(fake: ReturnType<typeof fakeApi>, now = NOW, quota: { reserveFraction?: number } = {}) {
  const store = new MemoryStore();
  const imageStore = new MemoryImageStore();
  const api = new ApiSportsClient('football', 'key', store, { fetch: fake.fetch, now: () => now, ...quota });
  const images = new ImageMirror(imageStore, store, 'https://media.gpr.test', { fetch: fake.fetch, delayMs: 0 });
  return { store, imageStore, api, images, ctx: { api, store, images, now: () => now } };
}

test('daily: competities opzoeken, onbekende melden met beschikbare namen', async () => {
  const fake = fakeApi(routes());
  const { store, ctx } = setup(fake);
  await runDaily(ctx, config);
  const comps = (await store.getJson<CompetitionsFile>('football/competitions.json'))!;
  assert.deepEqual(comps.resolved.map((c) => [c.key, c.leagueId, c.season]), [['eredivisie', 88, 2026], ['nations-league', 5, 2026]]);
  assert.equal(comps.unresolved[0].key, 'bestaat-niet');
  assert.deepEqual(comps.unresolved[0].availableInCountry, ['Eredivisie', 'KNVB Beker']);
});

test('daily: programma, uitslagen met gebeurtenissen, stand, topscorers en bulletin', async () => {
  const fake = fakeApi(routes());
  const { store, ctx } = setup(fake);
  await runDaily(ctx, config);
  const ere = (await store.getJson<FixturesFile>('football/fixtures/eredivisie.json'))!;
  assert.equal(ere.matches.length, 3);
  assert.equal(ere.matches[0].competition.label, 'Eredivisie');
  assert.equal(ere.matches[0].events?.length, 3, 'recente uitslag krijgt gebeurtenissen via ?ids=');
  // Nations League: alleen wedstrijden met Nederland, stand alleen de groep met Nederland
  const nl = (await store.getJson<FixturesFile>('football/fixtures/nations-league.json'))!;
  assert.deepEqual(nl.matches.map((m) => m.home.name), ['Netherlands']);
  const nlStand = (await store.getJson<StandingsFile>('football/standings/nations-league.json'))!;
  assert.deepEqual(nlStand.groups.map((g) => g.name), ['Group B']);
  assert.equal(await store.getText('football/topscorers/nations-league.json'), undefined, 'geen topscorers voor interlands');

  const rss = (await store.getText('football/bulletin.rss'))!;
  assert.match(rss, /<title>Eredivisie: Ajax - PSV 2-1<\/title>/);
  assert.match(rss, /Doelpunten: 12' Brobbey \(Ajax\), 40' De Jong \(PSV, strafschop\), 77' Taylor \(Ajax\)/);
  assert.match(rss, /<title>Stand Eredivisie<\/title>/);
  assert.match(rss, /<title>Eredivisie op (zondag|maandag)/);
  assert.match(rss, /<category>Eredivisie<\/category>/);

  // Aantal calls: 2 landen + per competitie fixtures/standings (+ topscorers voor de Eredivisie) + 1 ids-call
  assert.equal(fake.calls.filter((c) => !c.url.hostname.startsWith('media')).length, 2 + 3 + 2 + 1);
});

test('live: geen actieve wedstrijd betekent geen enkele call', async () => {
  const fake = fakeApi(routes());
  const { ctx, store } = setup(fake, new Date('2026-12-06T08:00:00Z'));
  await runDaily(ctx, config);
  const before = fake.calls.length;
  const r = await runLive(ctx);
  assert.deepEqual(r, { calls: 0, active: 0 });
  assert.equal(fake.calls.length, before);
  assert.ok(store.data.has('state/football-schedule.json'));
});

test('live: lopende wedstrijd bijwerken, live-item in bulletin, stand na afloop', async () => {
  const state = { live: true };
  const fake = fakeApi(routes(state));
  const s1 = setup(fake, new Date('2026-12-06T08:00:00Z'));
  await runDaily(s1.ctx, config);
  // Tijdens de wedstrijd (16:00 UTC = 17:00 NL)
  const during = setup(fake, new Date('2026-12-06T16:05:00Z'));
  during.store.data = s1.store.data;
  const r1 = await runLive(during.ctx);
  assert.equal(r1.active, 1);
  let rss = (await during.store.getText('football/bulletin.rss'))!;
  assert.match(rss, /Eredivisie \(live, 67e minuut\): Feyenoord - AZ 1-0/);
  // Na afloop
  state.live = false;
  const after = setup(fake, new Date('2026-12-06T16:55:00Z'));
  after.store.data = s1.store.data;
  const callsBefore = fake.calls.length;
  await runLive(after.ctx);
  const newCalls = fake.calls.slice(callsBefore).map((c) => c.url.pathname);
  assert.ok(newCalls.includes('/standings'), 'stand ververst na afloop');
  rss = (await after.store.getText('football/bulletin.rss'))!;
  assert.match(rss, /<title>Eredivisie: Feyenoord - AZ 1-0<\/title>/);
  // Daarna niet meer actief
  const later = setup(fake, new Date('2026-12-06T17:00:00Z'));
  later.store.data = s1.store.data;
  assert.deepEqual(await runLive(later.ctx), { calls: 0, active: 0 });
});

test('quotumrem: niet-essentiële calls stoppen onder de reserve', async () => {
  const fake = fakeApi(routes(), { limit: 7500, remaining: 1000 });
  const { api } = setup(fake);
  await api.get('leagues', { country: 'Netherlands' }, true); // headers: nog 999 over
  assert.equal(await api.canCall(), false);
  assert.equal(await api.canCall(true), true);
  await assert.rejects(api.get('fixtures', { league: 88, season: 2026 }), QuotaExceededError);
});

test('afbeeldingen: gekopieerd naar de eigen bucket en URL herschreven bij de volgende run', async () => {
  const fake = fakeApi(routes());
  const { store, imageStore, ctx, images } = setup(fake);
  await runDaily(ctx, config);
  const copied = await images.flush();
  assert.ok(copied > 0);
  assert.ok(imageStore.data.has('football/teams/10.png'));
  await runDaily(ctx, config);
  const ere = (await store.getJson<FixturesFile>('football/fixtures/eredivisie.json'))!;
  assert.equal(ere.matches[0].home.logo, 'https://media.gpr.test/football/teams/10.png');
});
