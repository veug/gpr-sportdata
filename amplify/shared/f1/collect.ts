import { ApiSportsClient, QuotaExceededError } from '../lib/apisports';
import type { ImageMirror } from '../lib/images';
import { buildRss } from '../lib/rss';
import type { Store } from '../lib/store';
import { HOUR, MIN } from '../lib/time';
import { buildF1Bulletin } from './bulletin';
import {
  SESSION_LABELS,
  type ApiDriverStanding, type ApiFastestLap, type ApiGrid, type ApiPitstop, type ApiRace, type ApiRaceRanking, type ApiTeamStanding,
  type CalendarFile, type F1State, type GridFile, type ResultsFile, type Session, type StandingsFile, type Weekend,
} from './types';

export interface Ctx { api: ApiSportsClient; store: Store; images: ImageMirror; now: () => Date; log?: (msg: string) => void }

const P = 'f1';

const toSession = (r: ApiRace): Session => ({
  id: r.id, type: r.type, label: SESSION_LABELS[r.type] ?? r.type, date: r.date, status: r.status, laps: r.laps?.total ?? null, distance: r.distance,
});

export function toCalendar(races: ApiRace[], season: number, now: string): CalendarFile {
  const map = new Map<number, Weekend>();
  for (const r of races) {
    const w = map.get(r.competition.id) ?? {
      competition: { id: r.competition.id, name: r.competition.name, country: r.competition.location.country, city: r.competition.location.city },
      circuit: { id: r.circuit.id, name: r.circuit.name, image: r.circuit.image },
      sessions: [],
    };
    w.sessions.push(toSession(r));
    map.set(r.competition.id, w);
  }
  const weekends = [...map.values()].map((w) => ({ ...w, sessions: w.sessions.sort((a, b) => a.date.localeCompare(b.date)) }));
  weekends.sort((a, b) => a.sessions[0].date.localeCompare(b.sessions[0].date));
  return { season, updatedAt: now, weekends };
}

async function fetchStandings(ctx: Ctx, season: number) {
  const d = await ctx.api.get<ApiDriverStanding[]>('rankings/drivers', { season }, true);
  const t = await ctx.api.get<ApiTeamStanding[]>('rankings/teams', { season }, true);
  const file: StandingsFile = { season, updatedAt: ctx.now().toISOString(), drivers: d.response, teams: t.response };
  await ctx.store.putJson(`${P}/standings.json`, await ctx.images.rewrite(file));
}

/** Dagelijkse run: kalender (alle sessies van het seizoen) en kampioenschapsstand. 3 calls. */
export async function runDaily(ctx: Ctx) {
  const year = ctx.now().getUTCFullYear();
  let season = year;
  let races = (await ctx.api.get<ApiRace[]>('races', { season, timezone: 'UTC' }, true)).response;
  // In de winter staat het nieuwe seizoen soms nog niet in de API: dan het vorige.
  if (!races.length) { season = year - 1; races = (await ctx.api.get<ApiRace[]>('races', { season, timezone: 'UTC' }, true)).response; }
  await ctx.store.putJson(`${P}/calendar.json`, await ctx.images.rewrite(toCalendar(races, season, ctx.now().toISOString())));
  await fetchStandings(ctx, season);
  await publishBulletin(ctx);
}

/**
 * Run elke 10 minuten. Doet alleen calls voor sessies die bezig zijn of net klaar:
 * status opvragen, en zodra een sessie 'Completed' is de uitslag (bij een race ook snelste ronden, pitstops en de stand).
 * Na de laatste kwalificatie wordt de startopstelling van de race opgehaald.
 */
export async function runWatch(ctx: Ctx): Promise<{ calls: number }> {
  const now = ctx.now().getTime();
  const cal = await ctx.store.getJson<CalendarFile>(`${P}/calendar.json`);
  if (!cal) return { calls: 0 };
  const state = (await ctx.store.getJson<F1State>('state/f1.json')) ?? { resultsDone: [], gridDone: [] };
  let calls = 0;
  let changed = false;

  try {
    for (const w of cal.weekends) {
      for (const s of w.sessions) {
        const start = new Date(s.date).getTime();
        if (state.resultsDone.includes(s.id) || s.status === 'Cancelled') continue;
        if (now < start || now > start + 5 * HOUR) continue;
        const cur = (await ctx.api.get<ApiRace[]>('races', { id: s.id, timezone: 'UTC' }, true)).response[0];
        calls++;
        if (!cur) continue;
        if (cur.status !== s.status) { s.status = cur.status; changed = true; }
        if (cur.status !== 'Completed') continue;

        const res = await ctx.api.get<ApiRaceRanking[]>('rankings/races', { race: s.id }, true); calls++;
        if (!res.response.length) continue; // uitslag nog niet beschikbaar: volgende run opnieuw
        const file: ResultsFile = { session: { ...s, competition: w.competition, circuit: w.circuit }, updatedAt: new Date(now).toISOString(), results: res.response };
        if (s.type === 'Race' || s.type === 'Sprint') {
          file.fastestLaps = (await ctx.api.get<ApiFastestLap[]>('rankings/fastestlaps', { race: s.id }, true)).response; calls++;
          if (s.type === 'Race') { file.pitstops = (await ctx.api.get<ApiPitstop[]>('pitstops', { race: s.id }, true)).response; calls++; }
          await fetchStandings(ctx, cal.season); calls += 2;
        }
        await ctx.store.putJson(`${P}/results/${s.id}.json`, await ctx.images.rewrite(file));
        await ctx.store.putJson(`${P}/results/latest.json`, await ctx.images.rewrite(file));
        state.resultsDone.push(s.id);
        changed = true;
      }

      // Startopstelling: na de laatste kwalificatie, tot de start van de race.
      const race = w.sessions.find((x) => x.type === 'Race');
      const lastQuali = w.sessions.filter((x) => x.type.includes('Qualifying')).sort((a, b) => b.date.localeCompare(a.date))[0];
      if (race && lastQuali && !state.gridDone.includes(race.id) && state.resultsDone.includes(lastQuali.id) && now < new Date(race.date).getTime() + 30 * MIN) {
        const g = await ctx.api.get<ApiGrid[]>('rankings/startinggrid', { race: race.id }, true); calls++;
        if (g.response.length) {
          const file: GridFile = { session: { ...race, competition: w.competition, circuit: w.circuit }, updatedAt: new Date(now).toISOString(), grid: g.response };
          await ctx.store.putJson(`${P}/grid/${race.id}.json`, await ctx.images.rewrite(file));
          await ctx.store.putJson(`${P}/grid/latest.json`, await ctx.images.rewrite(file));
          state.gridDone.push(race.id);
          changed = true;
        }
      }
    }
  } catch (e) {
    if (!(e instanceof QuotaExceededError)) throw e;
    ctx.log?.(e.message);
  }

  if (changed) {
    state.resultsDone = state.resultsDone.slice(-300);
    state.gridDone = state.gridDone.slice(-100);
    await ctx.store.putJson('state/f1.json', state);
    await ctx.store.putJson(`${P}/calendar.json`, cal);
    await publishBulletin(ctx);
  }
  return { calls };
}

export async function publishBulletin(ctx: Ctx) {
  const now = ctx.now();
  const cal = await ctx.store.getJson<CalendarFile>(`${P}/calendar.json`);
  const standings = await ctx.store.getJson<StandingsFile>(`${P}/standings.json`);
  const state = (await ctx.store.getJson<F1State>('state/f1.json')) ?? { resultsDone: [], gridDone: [] };
  const results: ResultsFile[] = [];
  for (const id of state.resultsDone.slice(-15)) { const r = await ctx.store.getJson<ResultsFile>(`${P}/results/${id}.json`); if (r) results.push(r); }
  const grids: GridFile[] = [];
  for (const id of state.gridDone.slice(-3)) { const g = await ctx.store.getJson<GridFile>(`${P}/grid/${id}.json`); if (g) grids.push(g); }
  const items = buildF1Bulletin(cal, results, grids, standings, now);
  await ctx.store.putJson(`${P}/bulletin.json`, { updatedAt: now.toISOString(), items });
  await ctx.store.putText(`${P}/bulletin.rss`, buildRss({
    title: 'GPR Sportradio - Formule 1', description: 'Programma, uitslagen, startopstelling en kampioenschap voor nieuwsbulletins', link: 'https://www.gpr-sportradio.nl', updated: now.toISOString(),
  }, items), 'application/rss+xml; charset=utf-8');
}
