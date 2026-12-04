// Vormen van de API-Sports Formula-1-antwoorden, volgens de voorbeelden in de documentatie.

export interface ApiRace {
  id: number;
  competition: { id: number; name: string; location: { country: string; city: string } };
  circuit: { id: number; name: string; image: string };
  season: number;
  type: string; // Race | 1st Qualifying | 2nd Qualifying | 3rd Qualifying | Sprint | 1st/2nd/3rd Sprint Shootout | 1st/2nd/3rd Practice
  laps: { current: number | null; total: number | null };
  fastest_lap?: { driver: { id: number | null }; time: string | null };
  distance: string | null;
  date: string;
  status: string; // Live | Completed | Cancelled | Postponed | Scheduled
}

export interface ApiDriverRef { id: number; name: string; abbr: string; number: number; image: string }
export interface ApiTeamRef { id: number; name: string; logo: string }

export interface ApiRaceRanking { race: { id: number }; driver: ApiDriverRef; team: ApiTeamRef; position: number | null; time: string | null; laps?: number | null; grid?: string | null; pits?: number | null; gap?: string | null }
export interface ApiFastestLap { race: { id: number }; driver: ApiDriverRef; team: ApiTeamRef; position: number; lap: number; time: string; avg_speed: string }
export interface ApiGrid { race: { id: number }; driver: ApiDriverRef; team: ApiTeamRef; position: number; time: string | null }
export interface ApiPitstop { race: { id: number }; driver: ApiDriverRef; team: ApiTeamRef; lap: number; stops: number; time: string }
export interface ApiDriverStanding { position: number; driver: ApiDriverRef; team: ApiTeamRef; points: number | null; wins: number | null; behind: number | null; season: number }
export interface ApiTeamStanding { position: number; team: ApiTeamRef; points: number | null; season: number }

// ---- Onze eigen output ----

export interface Session { id: number; type: string; label: string; date: string; status: string; laps: number | null; distance: string | null }
export interface Weekend {
  competition: { id: number; name: string; country: string; city: string };
  circuit: { id: number; name: string; image: string };
  sessions: Session[];
}
export interface CalendarFile { season: number; updatedAt: string; weekends: Weekend[] }
export interface StandingsFile { season: number; updatedAt: string; drivers: ApiDriverStanding[]; teams: ApiTeamStanding[] }
export interface ResultsFile {
  session: Session & { competition: Weekend['competition']; circuit: Weekend['circuit'] };
  updatedAt: string;
  results: ApiRaceRanking[];
  fastestLaps?: ApiFastestLap[];
  pitstops?: ApiPitstop[];
}
export interface GridFile { session: ResultsFile['session']; updatedAt: string; grid: ApiGrid[] }
export interface F1State { resultsDone: number[]; gridDone: number[] }

export const SESSION_LABELS: Record<string, string> = {
  Race: 'Race',
  Sprint: 'Sprintrace',
  '1st Qualifying': 'Kwalificatie 1',
  '2nd Qualifying': 'Kwalificatie 2',
  '3rd Qualifying': 'Kwalificatie 3',
  '1st Sprint Shootout': 'Sprintkwalificatie 1',
  '2nd Sprint Shootout': 'Sprintkwalificatie 2',
  '3rd Sprint Shootout': 'Sprintkwalificatie 3',
  '1st Practice': 'Eerste vrije training',
  '2nd Practice': 'Tweede vrije training',
  '3rd Practice': 'Derde vrije training',
};
