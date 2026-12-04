import { timingSafeEqual } from 'node:crypto';
import type { Store } from '../lib/store';
import { buildRss, type BulletinItem } from '../lib/rss';
import { nlDateTime, DAY } from '../lib/time';
import { describeEvents } from '../football/bulletin';
import type { CompetitionsFile, FixturesFile, Match } from '../football/types';
import { FINISHED_STATUSES, LIVE_STATUSES } from '../football/types';

/** Het deel van een Lambda Function URL-event (payload 2.0) dat we gebruiken. */
export interface UrlEvent {
  rawPath: string;
  queryStringParameters?: Record<string, string | undefined>;
  headers?: Record<string, string | undefined>;
  requestContext: { http: { method: string; sourceIp: string } };
}
export interface Res { statusCode: number; headers: Record<string, string>; body: string }

const json = (statusCode: number, body: unknown): Res => ({ statusCode, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'max-age=30' }, body: JSON.stringify(body) });
const rss = (body: string): Res => ({ statusCode: 200, headers: { 'content-type': 'application/rss+xml; charset=utf-8', 'cache-control': 'max-age=30' }, body });
const notFound = (what: string) => json(404, { error: `${what} niet gevonden` });

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Toegangscontrole: optionele IP-allowlist en verplichte x-api-key. Geeft een foutantwoord terug, of undefined als het mag. */
export function checkAccess(event: UrlEvent, cmsKey: string, allowedIps: string): Res | undefined {
  const allowed = allowedIps.split(',').map((s) => s.trim()).filter(Boolean);
  if (allowed.length && !allowed.includes(event.requestContext.http.sourceIp)) return json(403, { error: 'IP-adres niet toegestaan' });
  // Header voor het CMS; ?key= als alternatief zodat je de feeds ook in een browser kunt openen.
  const given = event.headers?.['x-api-key'] || event.queryStringParameters?.key || '';
  if (!cmsKey || !given || !safeEqual(given, cmsKey)) return json(401, { error: 'Ongeldige of ontbrekende x-api-key' });
  return undefined;
}

/** Los van de handler, zodat de tests het zonder AWS kunnen aanroepen. */
export async function route(event: UrlEvent, store: Store, now: Date): Promise<Res> {
  if (event.requestContext.http.method !== 'GET') return json(405, { error: 'Alleen GET' });
  const q = event.queryStringParameters ?? {};
  const format = (q.format ?? 'json').toLowerCase();
  if (format !== 'json' && format !== 'rss') return json(400, { error: 'format moet json of rss zijn' });
  const path = event.rawPath.replace(/\/+$/, '') || '/';
  const onlyJson = () => (format === 'rss' ? json(400, { error: 'RSS is beschikbaar voor /football, /f1 (bulletin) en /football/fixtures' }) : undefined);

  switch (path) {
    case '/':
      return json(200, { endpoints: ['/football?format=rss|json', '/football/competitions', '/football/fixtures', '/football/standings?competition=', '/football/topscorers?competition=', '/f1?format=rss|json', '/f1/calendar', '/f1/standings', '/f1/results?session=latest|<id>', '/f1/grid?race=latest|<id>', '/status'] });

    case '/football':
    case '/football/bulletin':
    case '/f1':
    case '/f1/bulletin': {
      const sport = path.startsWith('/f1') ? 'f1' : 'football';
      if (format === 'rss') { const t = await store.getText(`${sport}/bulletin.rss`); return t ? rss(t) : notFound('Bulletin'); }
      const b = await store.getJson(`${sport}/bulletin.json`);
      return b ? json(200, b) : notFound('Bulletin');
    }

    case '/football/competitions': {
      const c = await store.getJson<CompetitionsFile>('football/competitions.json');
      return onlyJson() ?? (c ? json(200, c) : notFound('Competitielijst'));
    }

    case '/football/standings':
    case '/football/topscorers': {
      const r = onlyJson(); if (r) return r;
      if (!q.competition) return json(400, { error: 'Parameter competition is verplicht, bv. competition=eredivisie (zie /football/competitions)' });
      const kind = path.endsWith('standings') ? 'standings' : 'topscorers';
      const f = await store.getJson(`football/${kind}/${q.competition}.json`);
      return f ? json(200, f) : notFound(`${kind} voor ${q.competition}`);
    }

    case '/football/fixtures':
      return fixtures(store, q, format, now);

    case '/f1/calendar':
    case '/f1/standings': {
      const r = onlyJson(); if (r) return r;
      const f = await store.getJson(`f1/${path.split('/')[2]}.json`);
      return f ? json(200, f) : notFound(path);
    }

    case '/f1/results':
    case '/f1/grid': {
      const r = onlyJson(); if (r) return r;
      const id = (path.endsWith('results') ? q.session : q.race) ?? 'latest';
      if (!/^(latest|\d+)$/.test(id)) return json(400, { error: 'Gebruik latest of een numeriek id' });
      const f = await store.getJson(`f1/${path.split('/')[2]}/${id}.json`);
      return f ? json(200, f) : notFound(path);
    }

    case '/status': {
      const keys = ['football-daily', 'football-live', 'f1-daily', 'f1-watch'];
      const runs: Record<string, unknown> = {};
      for (const k of keys) runs[k] = (await store.getJson(`state/last-run-${k}.json`)) ?? null;
      return json(200, { now: now.toISOString(), runs, quota: { football: await store.getJson('state/quota-football.json'), f1: await store.getJson('state/quota-f1.json') } });
    }
  }
  return notFound(path);
}

/**
 * /football/fixtures?competition=eredivisie|all&from=YYYY-MM-DD&to=YYYY-MM-DD&status=live|finished|upcoming&team=Ajax&format=json|rss
 * Standaard: alle competities, van 7 dagen terug tot 14 dagen vooruit.
 */
async function fixtures(store: Store, q: Record<string, string | undefined>, format: string, now: Date): Promise<Res> {
  const comps = (await store.getJson<CompetitionsFile>('football/competitions.json'))?.resolved ?? [];
  const keys = !q.competition || q.competition === 'all' ? comps.map((c) => c.key) : q.competition.split(',');
  const from = q.from ? new Date(q.from + 'T00:00:00Z').getTime() : now.getTime() - 7 * DAY;
  const to = q.to ? new Date(q.to + 'T23:59:59Z').getTime() : now.getTime() + 14 * DAY;
  if (Number.isNaN(from) || Number.isNaN(to)) return json(400, { error: 'from/to moeten YYYY-MM-DD zijn' });
  const statusFilter: Record<string, (m: Match) => boolean> = {
    live: (m) => LIVE_STATUSES.includes(m.status.short),
    finished: (m) => FINISHED_STATUSES.includes(m.status.short),
    upcoming: (m) => m.status.short === 'NS' || m.status.short === 'TBD',
  };
  if (q.status && !statusFilter[q.status]) return json(400, { error: 'status moet live, finished of upcoming zijn' });
  const team = q.team?.toLowerCase();
  const out: Match[] = [];
  for (const k of keys) {
    const f = await store.getJson<FixturesFile>(`football/fixtures/${k}.json`);
    for (const m of f?.matches ?? []) {
      const t = new Date(m.date).getTime();
      if (t < from || t > to) continue;
      if (q.status && !statusFilter[q.status](m)) continue;
      if (team && !m.home.name.toLowerCase().includes(team) && !m.away.name.toLowerCase().includes(team)) continue;
      out.push(m);
    }
  }
  out.sort((a, b) => a.date.localeCompare(b.date));
  if (format === 'json') return json(200, { updatedAt: now.toISOString(), count: out.length, matches: out });
  const items: BulletinItem[] = out.map((m) => {
    const played = m.goals.home !== null && m.status.short !== 'NS';
    return {
      id: `wedstrijd-${m.id}-${m.status.short}-${m.goals.home ?? ''}-${m.goals.away ?? ''}`, category: m.competition.label, type: 'wedstrijd',
      title: `${m.competition.label}: ${m.home.name} - ${m.away.name}${played ? ` ${m.goals.home}-${m.goals.away}` : ''} (${m.status.long})`,
      text: [nlDateTime(m.date), m.round, m.venue, describeEvents(m)].filter(Boolean).join(' · '), date: m.date,
    };
  });
  return rss(buildRss({ title: 'GPR Sportradio - Wedstrijden', description: 'Wedstrijden volgens filter', link: 'https://www.gpr-sportradio.nl', updated: now.toISOString() }, items));
}
