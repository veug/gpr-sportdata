// Vormen van de API-Sports-antwoorden (alleen de velden die we gebruiken), volgens de voorbeelden in de documentatie.

export interface ApiLeague {
  league: { id: number; name: string; type: string; logo: string };
  country: { name: string; code: string | null; flag: string | null };
  seasons: { year: number; start: string; end: string; current: boolean; coverage: { fixtures: { events: boolean; lineups: boolean }; standings: boolean; top_scorers: boolean } }[];
}

export interface ApiTeamRef { id: number; name: string; logo: string; winner?: boolean | null }

export interface ApiEvent {
  time: { elapsed: number; extra: number | null };
  team: { id: number; name: string; logo?: string };
  player: { id: number | null; name: string | null };
  assist: { id: number | null; name: string | null };
  type: string; // Goal | Card | subst | Var
  detail: string; // Normal Goal | Own Goal | Penalty | Missed Penalty | Yellow Card | Red Card | ...
  comments: string | null;
}

export interface ApiFixture {
  fixture: { id: number; date: string; timestamp: number; venue: { id: number | null; name: string | null; city: string | null }; status: { long: string; short: string; elapsed: number | null } };
  league: { id: number; name: string; country: string; logo: string; season: number; round: string };
  teams: { home: ApiTeamRef; away: ApiTeamRef };
  goals: { home: number | null; away: number | null };
  score: Record<'halftime' | 'fulltime' | 'extratime' | 'penalty', { home: number | null; away: number | null }>;
  events?: ApiEvent[];
}

export interface ApiStandingRow {
  rank: number; team: { id: number; name: string; logo: string }; points: number; goalsDiff: number; group: string; form: string | null; description: string | null;
  all: { played: number; win: number; draw: number; lose: number; goals: { for: number; against: number } };
}

export interface ApiStandings { league: { id: number; name: string; season: number; standings: ApiStandingRow[][] } }

export interface ApiTopScorer {
  player: { id: number; name: string; photo: string };
  statistics: { team: { id: number; name: string; logo: string }; games: { appearences: number | null }; goals: { total: number | null; assists: number | null }; penalty?: { scored: number | null } }[];
}

// ---- Onze eigen output ----

export interface CompetitionRef { key: string; label: string }

export interface ResolvedCompetition extends CompetitionRef {
  group: string;
  leagueId: number;
  season: number;
  apiName: string;
  country: string;
  type: string;
  logo: string;
  dutchOnly: boolean;
  coverage: { events: boolean; standings: boolean; topScorers: boolean };
}

export interface MatchEvent { minute: number; extra: number | null; team: string; player: string | null; assist: string | null; type: string; detail: string }

export interface Match {
  id: number;
  competition: CompetitionRef;
  date: string;
  status: { short: string; long: string; elapsed: number | null };
  round: string;
  venue: string | null;
  home: { id: number; name: string; logo: string };
  away: { id: number; name: string; logo: string };
  goals: { home: number | null; away: number | null };
  penalties: { home: number | null; away: number | null };
  events?: MatchEvent[];
}

export interface FixturesFile { competition: CompetitionRef; season: number; updatedAt: string; matches: Match[] }

export interface StandingsFile {
  competition: CompetitionRef; season: number; updatedAt: string;
  groups: { name: string; table: { rank: number; team: { id: number; name: string; logo: string }; points: number; played: number; win: number; draw: number; lose: number; goalsFor: number; goalsAgainst: number; goalsDiff: number; form: string | null; description: string | null }[] }[];
}

export interface TopScorersFile {
  competition: CompetitionRef; season: number; updatedAt: string;
  players: { rank: number; player: { id: number; name: string; photo: string }; team: { id: number; name: string; logo: string }; goals: number; assists: number; penalties: number; appearances: number }[];
}

export interface CompetitionsFile { updatedAt: string; resolved: ResolvedCompetition[]; unresolved: { key: string; label: string; country: string; names: string[]; availableInCountry: string[] }[] }

/** Compacte lijst van wedstrijden rond vandaag, zodat de minuut-run maar één bestand hoeft te lezen. */
export interface ScheduleFile { updatedAt: string; matches: { id: number; key: string; date: string; status: string }[] }

export interface LiveState { standingsFetchedAt: Record<string, string>; finishedHandled: number[] }

export const LIVE_STATUSES = ['1H', 'HT', '2H', 'ET', 'BT', 'P', 'SUSP', 'INT', 'LIVE'];
export const FINISHED_STATUSES = ['FT', 'AET', 'PEN'];
export const DEAD_STATUSES = ['PST', 'CANC', 'ABD', 'AWD', 'WO'];
