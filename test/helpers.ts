import type { FetchLike } from '../amplify/shared/lib/apisports';

export interface Call { url: URL }

/** Nep-fetch: kiest per URL een antwoord via `route`, en houdt het quotum bij zoals API-Sports dat in headers meldt. */
export function fakeApi(route: (u: URL) => unknown, opts: { limit?: number; remaining?: number } = {}) {
  const calls: Call[] = [];
  let remaining = opts.remaining ?? 7500;
  const limit = opts.limit ?? 7500;
  const fetch: FetchLike = async (url) => {
    const u = new URL(url);
    calls.push({ url: u });
    remaining -= 1;
    const response = route(u);
    const headers = new Map([['x-ratelimit-requests-limit', String(limit)], ['x-ratelimit-requests-remaining', String(remaining)], ['content-type', 'image/png']]);
    return {
      ok: true, status: 200, headers: { get: (n: string) => headers.get(n.toLowerCase()) ?? null },
      json: async () => ({ get: u.pathname, parameters: {}, errors: [], results: Array.isArray(response) ? response.length : 1, response }),
      arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
    } as any;
  };
  return { fetch, calls };
}

export const league = (id: number, name: string, opts: { standings?: boolean; topScorers?: boolean; events?: boolean } = {}) => ({
  league: { id, name, type: 'League', logo: `https://media.api-sports.io/football/leagues/${id}.png` },
  country: { name: 'X', code: null, flag: null },
  seasons: [{ year: 2026, start: '2026-08-01', end: '2027-05-30', current: true, coverage: { fixtures: { events: opts.events ?? true, lineups: true }, standings: opts.standings ?? true, top_scorers: opts.topScorers ?? true } }],
});

export function fixture(id: number, leagueId: number, home: string, away: string, date: string, status = 'NS', goals: [number | null, number | null] = [null, null], events?: any[]) {
  return {
    fixture: { id, date, timestamp: Math.floor(new Date(date).getTime() / 1000), venue: { id: 1, name: 'Stadion', city: 'Stad' }, status: { long: status, short: status, elapsed: status === '2H' ? 67 : null } },
    league: { id: leagueId, name: 'L', country: 'X', logo: '', season: 2026, round: 'Regular Season - 15' },
    teams: { home: { id: id * 10, name: home, logo: `https://media.api-sports.io/football/teams/${id * 10}.png` }, away: { id: id * 10 + 1, name: away, logo: `https://media.api-sports.io/football/teams/${id * 10 + 1}.png` } },
    goals: { home: goals[0], away: goals[1] },
    score: { halftime: { home: null, away: null }, fulltime: { home: null, away: null }, extratime: { home: null, away: null }, penalty: { home: null, away: null } },
    ...(events ? { events } : {}),
  };
}

export const goal = (minute: number, team: string, player: string, detail = 'Normal Goal') => ({ time: { elapsed: minute, extra: null }, team: { id: 1, name: team }, player: { id: 1, name: player }, assist: { id: null, name: null }, type: 'Goal', detail, comments: null });
