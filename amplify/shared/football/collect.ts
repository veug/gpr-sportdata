import { COMPETITIONS, type CompetitionConfig } from '../config/competitions';
import { ApiSportsClient, QuotaExceededError } from '../lib/apisports';
import type { ImageMirror } from '../lib/images';
import { buildRss } from '../lib/rss';
import type { Store } from '../lib/store';
import { DAY, HOUR, MIN } from '../lib/time';
import { buildFootballBulletin } from './bulletin';
import { isDutchMatch, toMatch, toStandings, toTopScorers } from './transform';
import {
  DEAD_STATUSES, FINISHED_STATUSES, LIVE_STATUSES,
  type ApiFixture, type ApiLeague, type ApiStandings, type ApiTopScorer, type CompetitionsFile, type FixturesFile,
  type LiveState, type Match, type ResolvedCompetition, type ScheduleFile, type StandingsFile,
} from './types';

export interface Ctx { api: ApiSportsClient; store: Store; images: ImageMirror; now: () => Date; log?: (msg: string) => void }

const P = 'football';
const ref = (c: { key: string; label: string }) => ({ key: c.key, label: c.label });

/** 1. Zoekt elke competitie op (1 call per land) en bepaalt het huidige seizoen. */
export async function resolveCompetitions(ctx: Ctx, config: CompetitionConfig[] = COMPETITIONS): Promise<CompetitionsFile> {
  const countries = [...new Set(config.map((c) => c.country))];
  const byCountry = new Map<string, ApiLeague[]>();
  for (const country of countries) {
    const res = await ctx.api.get<ApiLeague[]>('leagues', { country, current: 'true' }, true);
    byCountry.set(country, res.response);
  }
  const resolved: ResolvedCompetition[] = [];
  const unresolved: CompetitionsFile['unresolved'] = [];
  for (const c of config) {
    const list = byCountry.get(c.country) ?? [];
    const hit = c.id ? list.find((l) => l.league.id === c.id) : list.find((l) => c.names.some((n) => n.toLowerCase() === l.league.name.toLowerCase()));
    const season = hit?.seasons.find((s) => s.current) ?? hit?.seasons[hit.seasons.length - 1];
    if (!hit || !season) {
      unresolved.push({ key: c.key, label: c.label, country: c.country, names: c.names, availableInCountry: list.map((l) => l.league.name).sort() });
      continue;
    }
    resolved.push({
      key: c.key, label: c.label, group: c.group, leagueId: hit.league.id, season: season.year, apiName: hit.league.name, country: c.country,
      type: hit.league.type, logo: hit.league.logo, dutchOnly: !!c.dutchOnly,
      coverage: { events: season.coverage.fixtures.events, standings: season.coverage.standings, topScorers: season.coverage.top_scorers },
    });
  }
  const file = { updatedAt: ctx.now().toISOString(), resolved, unresolved };
  await ctx.store.putJson(`${P}/competitions.json`, await ctx.images.rewrite(file));
  return file;
}

async function fetchStandings(ctx: Ctx, c: ResolvedCompetition, essential = false) {
  const res = await ctx.api.get<ApiStandings[]>('standings', { league: c.leagueId, season: c.season }, essential);
  const file = toStandings(res.response, ref(c), c.season, ctx.now().toISOString(), c.dutchOnly);
  await ctx.store.putJson(`${P}/standings/${c.key}.json`, await ctx.images.rewrite(file));
}

/** Haalt wedstrijden op via ?ids= (max 20 per call); die antwoorden bevatten de gebeurtenissen. */
async function fetchByIds(ctx: Ctx, ids: number[], essential = false): Promise<ApiFixture[]> {
  const out: ApiFixture[] = [];
  for (let i = 0; i < ids.length; i += 20) {
    const res = await ctx.api.get<ApiFixture[]>('fixtures', { ids: ids.slice(i, i + 20).join('-') }, essential);
    out.push(...res.response);
  }
  return out;
}

async function saveMatches(ctx: Ctx, c: ResolvedCompetition, updates: ApiFixture[]) {
  const key = `${P}/fixtures/${c.key}.json`;
  const file = (await ctx.store.getJson<FixturesFile>(key)) ?? { competition: ref(c), season: c.season, updatedAt: '', matches: [] };
  const byId = new Map(file.matches.map((m) => [m.id, m]));
  for (const f of updates) byId.set(f.fixture.id, toMatch(f, ref(c), byId.get(f.fixture.id)));
  file.matches = [...byId.values()].sort((a, b) => a.date.localeCompare(b.date));
  file.updatedAt = ctx.now().toISOString();
  await ctx.store.putJson(key, await ctx.images.rewrite(file));
}

/** Dagelijkse run: volledig programma, standen, topscorers, en gebeurtenissen van recente uitslagen. */
export async function runDaily(ctx: Ctx, config: CompetitionConfig[] = COMPETITIONS) {
  const comps = await resolveCompetitions(ctx, config);
  const now = ctx.now();
  const schedule: ScheduleFile['matches'] = [];

  for (const c of comps.resolved) {
    try {
      const res = await ctx.api.get<ApiFixture[]>('fixtures', { league: c.leagueId, season: c.season });
      let list = res.response;
      if (c.dutchOnly) list = list.filter(isDutchMatch);
      const prevFile = await ctx.store.getJson<FixturesFile>(`${P}/fixtures/${c.key}.json`);
      const prev = new Map((prevFile?.matches ?? []).map((m) => [m.id, m]));

      // Uitslagen van de afgelopen 48 uur (zelfde venster als het bulletin) zonder gebeurtenissen: één keer aanvullen, voor de doelpuntenmakers in het bulletin.
      const needEvents = c.coverage.events
        ? list.filter((f) => FINISHED_STATUSES.includes(f.fixture.status.short) && now.getTime() - f.fixture.timestamp * 1000 < 48 * HOUR && !prev.get(f.fixture.id)?.events).map((f) => f.fixture.id)
        : [];
      const detailed = needEvents.length ? await fetchByIds(ctx, needEvents) : [];
      const detailedById = new Map(detailed.map((f) => [f.fixture.id, f]));
      list = list.map((f) => detailedById.get(f.fixture.id) ?? f);

      const file: FixturesFile = {
        competition: ref(c), season: c.season, updatedAt: now.toISOString(),
        matches: list.map((f) => toMatch(f, ref(c), prev.get(f.fixture.id))).sort((a, b) => a.date.localeCompare(b.date)),
      };
      await ctx.store.putJson(`${P}/fixtures/${c.key}.json`, await ctx.images.rewrite(file));
      for (const m of file.matches) {
        const d = new Date(m.date).getTime() - now.getTime();
        if (d > -DAY && d < 2 * DAY) schedule.push({ id: m.id, key: c.key, date: m.date, status: m.status.short });
      }

      if (c.coverage.standings) await fetchStandings(ctx, c);
      if (c.coverage.topScorers && !c.dutchOnly) {
        const ts = await ctx.api.get<ApiTopScorer[]>('players/topscorers', { league: c.leagueId, season: c.season });
        await ctx.store.putJson(`${P}/topscorers/${c.key}.json`, await ctx.images.rewrite(toTopScorers(ts.response, ref(c), c.season, now.toISOString())));
      }
    } catch (e) {
      if (e instanceof QuotaExceededError) { ctx.log?.(e.message); break; }
      ctx.log?.(`${c.key}: ${(e as Error).message}`);
    }
  }

  await ctx.store.putJson(`state/football-schedule.json`, { updatedAt: now.toISOString(), matches: schedule } satisfies ScheduleFile);
  await publishBulletin(ctx, comps.resolved);
}

/** Minuut-run: alleen calls als er een wedstrijd bezig is (of op het punt staat te beginnen). */
export async function runLive(ctx: Ctx): Promise<{ calls: number; active: number }> {
  const now = ctx.now().getTime();
  const schedule = await ctx.store.getJson<ScheduleFile>('state/football-schedule.json');
  if (!schedule) return { calls: 0, active: 0 };
  const active = schedule.matches.filter((m) => {
    if (DEAD_STATUSES.includes(m.status) || FINISHED_STATUSES.includes(m.status)) return false;
    const k = new Date(m.date).getTime();
    // Een wedstrijd die 'bezig' blijft staan (bv. onderbroken) telt hooguit 6 uur na de aftrap mee.
    if (LIVE_STATUSES.includes(m.status)) return now <= k + 6 * HOUR;
    return now >= k - 5 * MIN && now <= k + 3.5 * HOUR;
  });
  if (!active.length) return { calls: 0, active: 0 };

  // Bij weinig quotum: alleen elke 5 minuten.
  const rem = await ctx.api.remaining();
  if (!(await ctx.api.canCall()) && new Date(now).getUTCMinutes() % 5 !== 0) return { calls: 0, active: active.length };

  const comps = (await ctx.store.getJson<CompetitionsFile>(`${P}/competitions.json`))?.resolved ?? [];
  const compByKey = new Map(comps.map((c) => [c.key, c]));
  const state = (await ctx.store.getJson<LiveState>('state/football-live.json')) ?? { standingsFetchedAt: {}, finishedHandled: [] };
  let calls = 0;
  const before = rem;

  let updates: ApiFixture[] = [];
  try { updates = await fetchByIds(ctx, active.map((m) => m.id), true); calls += Math.ceil(active.length / 20); }
  catch (e) { ctx.log?.((e as Error).message); return { calls, active: active.length }; }

  const byComp = new Map<string, ApiFixture[]>();
  for (const f of updates) {
    const entry = schedule.matches.find((m) => m.id === f.fixture.id);
    if (!entry) continue;
    entry.status = f.fixture.status.short;
    entry.date = f.fixture.date;
    byComp.set(entry.key, [...(byComp.get(entry.key) ?? []), f]);
  }
  for (const [key, list] of byComp) {
    const c = compByKey.get(key);
    if (!c) continue;
    await saveMatches(ctx, c, list);
    // Stand verversen: direct na een afgelopen wedstrijd, en anders hooguit elk uur zolang er gespeeld wordt.
    const justFinished = list.filter((f) => FINISHED_STATUSES.includes(f.fixture.status.short) && !state.finishedHandled.includes(f.fixture.id));
    const last = state.standingsFetchedAt[key] ? new Date(state.standingsFetchedAt[key]).getTime() : 0;
    if (c.coverage.standings && (justFinished.length || now - last > HOUR)) {
      try { await fetchStandings(ctx, c); calls++; state.standingsFetchedAt[key] = new Date(now).toISOString(); }
      catch (e) { ctx.log?.((e as Error).message); }
    }
    state.finishedHandled.push(...justFinished.map((f) => f.fixture.id));
  }
  state.finishedHandled = state.finishedHandled.slice(-500);
  await ctx.store.putJson('state/football-live.json', state);
  await ctx.store.putJson('state/football-schedule.json', { ...schedule, updatedAt: new Date(now).toISOString() });
  await publishBulletin(ctx, comps);
  ctx.log?.(`live: ${active.length} actief, ${calls} calls, quotum daarvoor ${before ?? 'onbekend'}`);
  return { calls, active: active.length };
}

/** Bouwt het voetbalbulletin (JSON en RSS) uit wat er in de opslag staat. */
export async function publishBulletin(ctx: Ctx, comps: ResolvedCompetition[]) {
  const matches: Match[][] = [];
  const standings: StandingsFile[] = [];
  for (const c of comps) {
    const f = await ctx.store.getJson<FixturesFile>(`${P}/fixtures/${c.key}.json`);
    if (f) matches.push(f.matches);
    const s = await ctx.store.getJson<StandingsFile>(`${P}/standings/${c.key}.json`);
    if (s) standings.push(s);
  }
  const now = ctx.now();
  const items = buildFootballBulletin(matches, standings, now);
  await ctx.store.putJson(`${P}/bulletin.json`, { updatedAt: now.toISOString(), items });
  await ctx.store.putText(`${P}/bulletin.rss`, buildRss({
    title: 'GPR Sportradio - Voetbal', description: 'Uitslagen, live tussenstanden, programma en standen voor nieuwsbulletins', link: 'https://www.gpr-sportradio.nl', updated: now.toISOString(),
  }, items), 'application/rss+xml; charset=utf-8');
}
