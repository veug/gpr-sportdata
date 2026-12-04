import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkAccess, route, type UrlEvent } from '../amplify/shared/api/route';
import { MemoryStore } from '../amplify/shared/lib/store';

const NOW = new Date('2026-12-06T15:00:00Z');
const ev = (path: string, q: Record<string, string> = {}, method = 'GET'): UrlEvent => ({ rawPath: path, queryStringParameters: q, headers: {}, requestContext: { http: { method, sourceIp: '1.2.3.4' } } });

async function seeded() {
  const s = new MemoryStore();
  await s.putJson('football/competitions.json', { updatedAt: '', resolved: [{ key: 'eredivisie' }, { key: 'knvb-beker' }], unresolved: [] });
  const m = (id: number, comp: string, date: string, status: string, h: number | null, a: number | null, home = 'Ajax') => ({
    id, competition: { key: comp, label: comp === 'eredivisie' ? 'Eredivisie' : 'KNVB Beker' }, date, status: { short: status, long: status, elapsed: null }, round: 'R', venue: null,
    home: { id: 1, name: home, logo: '' }, away: { id: 2, name: 'PSV', logo: '' }, goals: { home: h, away: a }, penalties: { home: null, away: null },
  });
  await s.putJson('football/fixtures/eredivisie.json', { matches: [m(1, 'eredivisie', '2026-12-05T19:00:00Z', 'FT', 2, 1), m(2, 'eredivisie', '2026-12-08T19:00:00Z', 'NS', null, null, 'Twente')] });
  await s.putJson('football/fixtures/knvb-beker.json', { matches: [m(3, 'knvb-beker', '2026-12-06T14:00:00Z', '2H', 0, 0, 'Ajax')] });
  await s.putText('football/bulletin.rss', '<rss/>', 'application/rss+xml');
  await s.putJson('football/bulletin.json', { items: [] });
  return s;
}

test('bulletin als RSS en JSON', async () => {
  const s = await seeded();
  const r = await route(ev('/football', { format: 'rss' }), s, NOW);
  assert.equal(r.statusCode, 200);
  assert.match(r.headers['content-type'], /rss/);
  assert.equal((await route(ev('/football/bulletin'), s, NOW)).statusCode, 200);
  assert.equal((await route(ev('/f1', { format: 'rss' }), s, NOW)).statusCode, 404);
});

test('fixtures: filters op competitie, status en team, en als RSS', async () => {
  const s = await seeded();
  const all = JSON.parse((await route(ev('/football/fixtures'), s, NOW)).body);
  assert.equal(all.count, 3);
  const live = JSON.parse((await route(ev('/football/fixtures', { status: 'live' }), s, NOW)).body);
  assert.deepEqual(live.matches.map((x: any) => x.id), [3]);
  const ere = JSON.parse((await route(ev('/football/fixtures', { competition: 'eredivisie', team: 'twente' }), s, NOW)).body);
  assert.deepEqual(ere.matches.map((x: any) => x.id), [2]);
  const rss = await route(ev('/football/fixtures', { format: 'rss', status: 'finished' }), s, NOW);
  assert.match(rss.body, /<title>Eredivisie: Ajax - PSV 2-1 \(FT\)<\/title>/);
});

test('foutmeldingen', async () => {
  const s = await seeded();
  assert.equal((await route(ev('/football/standings'), s, NOW)).statusCode, 400);
  assert.equal((await route(ev('/football/standings', { competition: 'eredivisie', format: 'rss' }), s, NOW)).statusCode, 400);
  assert.equal((await route(ev('/football/fixtures', { status: 'raar' }), s, NOW)).statusCode, 400);
  assert.equal((await route(ev('/f1/results', { session: '../x' }), s, NOW)).statusCode, 400);
  assert.equal((await route(ev('/football', {}, 'POST'), s, NOW)).statusCode, 405);
  assert.equal((await route(ev('/onbekend'), s, NOW)).statusCode, 404);
});

test('toegang: key verplicht, IP-allowlist optioneel', () => {
  const e = (key?: string, ip = '1.2.3.4'): UrlEvent => ({ rawPath: '/football', headers: key ? { 'x-api-key': key } : {}, requestContext: { http: { method: 'GET', sourceIp: ip } } });
  assert.equal(checkAccess(e(), 'geheim', '')?.statusCode, 401);
  assert.equal(checkAccess(e('fout'), 'geheim', '')?.statusCode, 401);
  assert.equal(checkAccess(e('geheim'), 'geheim', ''), undefined);
  assert.equal(checkAccess(e('geheim', '9.9.9.9'), 'geheim', '1.2.3.4, 5.6.7.8')?.statusCode, 403);
  assert.equal(checkAccess(e('geheim', '5.6.7.8'), 'geheim', '1.2.3.4, 5.6.7.8'), undefined);
  assert.equal(checkAccess(e('x'), '', '')?.statusCode, 401, 'zonder ingestelde key altijd dicht');
  const viaUrl = (key: string): UrlEvent => ({ rawPath: '/football', headers: {}, queryStringParameters: { key }, requestContext: { http: { method: 'GET', sourceIp: '1.2.3.4' } } });
  assert.equal(checkAccess(viaUrl('geheim'), 'geheim', ''), undefined, '?key= werkt in de browser');
  assert.equal(checkAccess(viaUrl('fout'), 'geheim', '')?.statusCode, 401);
});
