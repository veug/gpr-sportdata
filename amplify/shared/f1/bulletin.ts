import type { BulletinItem } from '../lib/rss';
import { nlDateTime, DAY, HOUR } from '../lib/time';
import type { CalendarFile, GridFile, ResultsFile, StandingsFile } from './types';

const CAT = 'Formule 1';
const list = (rows: { position: number | null; driver: { name: string }; team: { name: string } }[], n: number) =>
  rows.filter((r) => r.position !== null).slice(0, n).map((r) => `${r.position}. ${r.driver.name} (${r.team.name})`).join(', ');

function headline(type: string, winner: string) {
  if (type === 'Race' || type === 'Sprint') return `${winner} wint`;
  if (type === '3rd Qualifying' || type === '3rd Sprint Shootout') return `pole voor ${winner}`;
  return `${winner} snelste`;
}

export function buildF1Bulletin(cal: CalendarFile | undefined, results: ResultsFile[], grids: GridFile[], standings: StandingsFile | undefined, now: Date): BulletinItem[] {
  const t = now.getTime();
  const items: BulletinItem[] = [];

  // Programma van raceweekenden die binnen 7 dagen beginnen of bezig zijn.
  for (const w of cal?.weekends ?? []) {
    const first = Math.min(...w.sessions.map((s) => new Date(s.date).getTime()));
    const last = Math.max(...w.sessions.map((s) => new Date(s.date).getTime()));
    if (first - t > 7 * DAY || last + 3 * HOUR < t) continue;
    const upcoming = w.sessions.filter((s) => new Date(s.date).getTime() > t && s.status !== 'Cancelled');
    if (!upcoming.length) continue;
    items.push({
      id: `programma-${w.competition.id}-${cal!.season}-${upcoming.length}`, category: CAT, type: 'programma',
      title: `${w.competition.name}: programma`,
      text: `${w.circuit.name}, ${w.competition.city}, ${w.competition.country}. ` + upcoming.map((s) => `${s.label}: ${nlDateTime(s.date)}`).join('; ') + '.',
      date: new Date(Math.min(t, first - DAY)).toISOString(), image: w.circuit.image,
    });
  }

  // Uitslagen van sessies uit de afgelopen 72 uur.
  for (const r of results) {
    const end = new Date(r.session.date).getTime() + 2 * HOUR;
    if (t - end > 72 * HOUR || !r.results.length) continue;
    const isRace = r.session.type === 'Race' || r.session.type === 'Sprint';
    const n = isRace ? 10 : r.session.type.includes('Practice') ? 3 : 10;
    const fl = r.fastestLaps?.[0];
    items.push({
      id: `uitslag-${r.session.id}`, category: CAT, type: 'uitslag-sessie',
      title: `${r.session.competition.name}, ${r.session.label.toLowerCase()}: ${headline(r.session.type, r.results[0].driver.name)}`,
      text: list(r.results, n) + '.' + (fl ? ` Snelste ronde: ${fl.driver.name} (${fl.time}, ronde ${fl.lap}).` : ''),
      date: new Date(end).toISOString(),
    });
  }

  // Startopstelling.
  for (const g of grids) {
    if (!g.grid.length || new Date(g.session.date).getTime() < t - 6 * HOUR) continue;
    items.push({
      id: `startopstelling-${g.session.id}`, category: CAT, type: 'startopstelling', title: `${g.session.competition.name}: startopstelling`,
      text: list(g.grid, 10) + '.', date: g.updatedAt,
    });
  }

  // Kampioenschap, na een race in de afgelopen 72 uur.
  const lastRace = results.filter((r) => r.session.type === 'Race').sort((a, b) => b.session.date.localeCompare(a.session.date))[0];
  if (standings && lastRace && t - new Date(lastRace.session.date).getTime() < 72 * HOUR && standings.drivers.length) {
    items.push({
      id: `kampioenschap-${standings.season}-${lastRace.session.id}`, category: CAT, type: 'kampioenschap', title: `Stand wereldkampioenschap na ${lastRace.session.competition.name}`,
      text: 'Coureurs: ' + standings.drivers.slice(0, 5).map((d) => `${d.position}. ${d.driver.name} ${d.points ?? 0} pt`).join(', ') +
        '. Constructeurs: ' + standings.teams.slice(0, 3).map((x) => `${x.position}. ${x.team.name} ${x.points ?? 0} pt`).join(', ') + '.',
      date: standings.updatedAt,
    });
  }

  return items.sort((a, b) => b.date.localeCompare(a.date));
}
