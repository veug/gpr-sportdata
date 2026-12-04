import type { BulletinItem } from '../lib/rss';
import { nlTime, HOUR, DAY } from '../lib/time';
import { FINISHED_STATUSES, LIVE_STATUSES, type Match, type StandingsFile } from './types';

const score = (m: Match) => {
  const base = `${m.home.name} - ${m.away.name} ${m.goals.home ?? 0}-${m.goals.away ?? 0}`;
  const shootout = m.status.short === 'PEN' || m.status.short === 'P';
  return shootout && m.penalties.home !== null && m.penalties.away !== null ? `${base} (${m.penalties.home}-${m.penalties.away} na strafschoppen)` : base;
};

const minute = (e: { minute: number; extra: number | null }) => (e.extra ? `${e.minute}+${e.extra}'` : `${e.minute}'`);

/** "12' Brobbey (Ajax), 55' De Jong (PSV, strafschop)" en rode kaarten apart. */
export function describeEvents(m: Match): string {
  const ev = m.events ?? [];
  const goals = ev.filter((e) => e.type === 'Goal' && e.detail !== 'Missed Penalty').map((e) => {
    const extra = e.detail === 'Penalty' ? ', strafschop' : e.detail === 'Own Goal' ? ', eigen doelpunt' : '';
    return `${minute(e)} ${e.player ?? 'onbekend'} (${e.team}${extra})`;
  });
  const reds = ev.filter((e) => e.type === 'Card' && /red|second yellow/i.test(e.detail)).map((e) => `${minute(e)} ${e.player ?? 'onbekend'} (${e.team})`);
  const parts = [];
  if (goals.length) parts.push(`Doelpunten: ${goals.join(', ')}.`);
  if (reds.length) parts.push(`Rode kaart: ${reds.join(', ')}.`);
  return parts.join(' ');
}

export function buildFootballBulletin(matchesByComp: Match[][], standings: StandingsFile[], now: Date): BulletinItem[] {
  const t = now.getTime();
  const items: BulletinItem[] = [];
  const all = matchesByComp.flat();
  const recentlyPlayed = new Set<string>();

  for (const m of all) {
    const kick = new Date(m.date).getTime();
    const label = m.competition.label;
    if (LIVE_STATUSES.includes(m.status.short) && kick <= t && t - kick < 6 * HOUR) {
      const state = m.status.short === 'HT' ? 'rust' : m.status.elapsed ? `${m.status.elapsed}e minuut` : 'bezig';
      items.push({
        id: `live-${m.id}-${m.goals.home ?? 0}-${m.goals.away ?? 0}-${m.status.short}`, category: label, type: 'live',
        title: `${label} (live, ${state}): ${score(m)}`, text: [describeEvents(m), m.round].filter(Boolean).join(' '), date: now.toISOString(),
      });
    } else if (FINISHED_STATUSES.includes(m.status.short) && t - kick < 48 * HOUR && kick <= t) {
      recentlyPlayed.add(m.competition.key);
      const extra = m.status.short === 'AET' ? ' (na verlenging)' : '';
      items.push({
        id: `uitslag-${m.id}`, category: label, type: 'uitslag', title: `${label}: ${score(m)}${extra}`,
        text: [describeEvents(m), m.round, m.venue].filter(Boolean).join(' · '), date: new Date(kick + 2 * HOUR).toISOString(),
      });
    }
  }

  // Programma: per competitie per dag één bericht, voor vandaag, morgen en overmorgen (hele dagen, Nederlandse tijd).
  const nlDay = (ms: number) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam' }).format(new Date(ms));
  const days = new Set([nlDay(t), nlDay(t + DAY), nlDay(t + 2 * DAY)]);
  const program = new Map<string, Match[]>();
  for (const m of all) {
    const kick = new Date(m.date).getTime();
    if (m.status.short !== 'NS' && m.status.short !== 'TBD') continue;
    if (kick < t) continue;
    const day = nlDay(kick);
    if (!days.has(day)) continue;
    const k = `${m.competition.key}|${day}`;
    program.set(k, [...(program.get(k) ?? []), m]);
  }
  for (const [k, list] of program) {
    const [key, day] = k.split('|');
    list.sort((a, b) => a.date.localeCompare(b.date));
    const label = list[0].competition.label;
    const dayName = new Intl.DateTimeFormat('nl-NL', { timeZone: 'Europe/Amsterdam', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(list[0].date));
    items.push({
      id: `programma-${key}-${day}`, category: label, type: 'programma', title: `${label} op ${dayName}`,
      text: list.map((m) => `${nlTime(m.date)} ${m.home.name} - ${m.away.name}`).join('; ') + '.',
      date: now.toISOString(),
    });
  }

  // Stand: top 5 van competities die de afgelopen 48 uur hebben gespeeld.
  for (const s of standings) {
    if (!recentlyPlayed.has(s.competition.key)) continue;
    for (const g of s.groups) {
      if (!g.table.length) continue;
      const name = s.groups.length > 1 ? `${s.competition.label}, ${g.name}` : s.competition.label;
      items.push({
        id: `stand-${s.competition.key}-${g.name}-${s.updatedAt.slice(0, 13)}`, category: s.competition.label, type: 'stand', title: `Stand ${name}`,
        text: g.table.slice(0, 5).map((r) => `${r.rank}. ${r.team.name} ${r.points} pt (${r.played} gespeeld)`).join(', ') + '.', date: s.updatedAt,
      });
    }
  }

  return items.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 250);
}
