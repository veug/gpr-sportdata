import { DUTCH_TEAM_NAMES } from '../config/competitions';
import type { ApiFixture, ApiStandings, ApiTopScorer, CompetitionRef, Match, StandingsFile, TopScorersFile } from './types';

export function toMatch(f: ApiFixture, competition: CompetitionRef, previous?: Match): Match {
  const events = f.events
    ? f.events.map((e) => ({ minute: e.time.elapsed, extra: e.time.extra, team: e.team.name, player: e.player.name, assist: e.assist.name, type: e.type, detail: e.detail }))
    : previous?.events;
  return {
    id: f.fixture.id,
    competition,
    date: f.fixture.date,
    status: { short: f.fixture.status.short, long: f.fixture.status.long, elapsed: f.fixture.status.elapsed },
    round: f.league.round,
    venue: f.fixture.venue?.name ? [f.fixture.venue.name, f.fixture.venue.city].filter(Boolean).join(', ') : null,
    home: { id: f.teams.home.id, name: f.teams.home.name, logo: f.teams.home.logo },
    away: { id: f.teams.away.id, name: f.teams.away.name, logo: f.teams.away.logo },
    goals: { home: f.goals.home, away: f.goals.away },
    penalties: { home: f.score?.penalty?.home ?? null, away: f.score?.penalty?.away ?? null },
    ...(events ? { events } : {}),
  };
}

export const isDutchMatch = (f: ApiFixture) => DUTCH_TEAM_NAMES.includes(f.teams.home.name) || DUTCH_TEAM_NAMES.includes(f.teams.away.name);

export function toStandings(res: ApiStandings[], competition: CompetitionRef, season: number, now: string, dutchOnly: boolean): StandingsFile {
  const tables = res[0]?.league.standings ?? [];
  let groups = tables.map((rows) => ({
    name: rows[0]?.group ?? competition.label,
    table: rows.map((r) => ({
      rank: r.rank, team: r.team, points: r.points, played: r.all.played, win: r.all.win, draw: r.all.draw, lose: r.all.lose,
      goalsFor: r.all.goals.for, goalsAgainst: r.all.goals.against, goalsDiff: r.goalsDiff, form: r.form, description: r.description,
    })),
  }));
  if (dutchOnly) groups = groups.filter((g) => g.table.some((r) => DUTCH_TEAM_NAMES.includes(r.team.name)));
  return { competition, season, updatedAt: now, groups };
}

export function toTopScorers(res: ApiTopScorer[], competition: CompetitionRef, season: number, now: string): TopScorersFile {
  return {
    competition, season, updatedAt: now,
    players: res.map((p, i) => {
      const s = p.statistics[0];
      return {
        rank: i + 1, player: { id: p.player.id, name: p.player.name, photo: p.player.photo },
        team: { id: s?.team.id, name: s?.team.name, logo: s?.team.logo }, goals: s?.goals.total ?? 0, assists: s?.goals.assists ?? 0,
        penalties: s?.penalty?.scored ?? 0, appearances: s?.games.appearences ?? 0,
      };
    }),
  };
}
