/**
 * Nederlandse namen voor wat API-Sports in het Engels levert: landen, landenteams, rondes, wedstrijdstatus
 * en F1-grands prix. Onbekende namen blijven zoals de API ze geeft.
 */

const COUNTRIES: Record<string, string> = {
  Albania: 'Albanië', Algeria: 'Algerije', Andorra: 'Andorra', Argentina: 'Argentinië', Armenia: 'Armenië', Australia: 'Australië',
  Austria: 'Oostenrijk', Azerbaijan: 'Azerbeidzjan', Bahrain: 'Bahrein', Belarus: 'Wit-Rusland', Belgium: 'België',
  'Bosnia and Herzegovina': 'Bosnië en Herzegovina', 'Bosnia & Herzegovina': 'Bosnië en Herzegovina', Brazil: 'Brazilië', Bulgaria: 'Bulgarije',
  Cameroon: 'Kameroen', Canada: 'Canada', Chile: 'Chili', China: 'China', Colombia: 'Colombia', 'Costa Rica': 'Costa Rica', Croatia: 'Kroatië',
  Cyprus: 'Cyprus', 'Czech Republic': 'Tsjechië', Czechia: 'Tsjechië', Denmark: 'Denemarken', Ecuador: 'Ecuador', Egypt: 'Egypte',
  England: 'Engeland', Estonia: 'Estland', 'Faroe Islands': 'Faeröer', Finland: 'Finland', France: 'Frankrijk', Georgia: 'Georgië',
  Germany: 'Duitsland', Ghana: 'Ghana', Gibraltar: 'Gibraltar', Greece: 'Griekenland', Hungary: 'Hongarije', Iceland: 'IJsland',
  Iran: 'Iran', Iraq: 'Irak', Ireland: 'Ierland', 'Republic of Ireland': 'Ierland', Israel: 'Israël', Italy: 'Italië',
  'Ivory Coast': 'Ivoorkust', "Côte d'Ivoire": 'Ivoorkust', Japan: 'Japan', Kazakhstan: 'Kazachstan', Kosovo: 'Kosovo', Latvia: 'Letland',
  Liechtenstein: 'Liechtenstein', Lithuania: 'Litouwen', Luxembourg: 'Luxemburg', Malta: 'Malta', Mexico: 'Mexico', Moldova: 'Moldavië',
  Monaco: 'Monaco', Montenegro: 'Montenegro', Morocco: 'Marokko', Netherlands: 'Nederland', 'New Zealand': 'Nieuw-Zeeland', Nigeria: 'Nigeria',
  'North Macedonia': 'Noord-Macedonië', 'Northern Ireland': 'Noord-Ierland', Norway: 'Noorwegen', Paraguay: 'Paraguay', Peru: 'Peru',
  Poland: 'Polen', Portugal: 'Portugal', Qatar: 'Qatar', Romania: 'Roemenië', Russia: 'Rusland', 'San Marino': 'San Marino',
  'Saudi Arabia': 'Saoedi-Arabië', Scotland: 'Schotland', Senegal: 'Senegal', Serbia: 'Servië', Singapore: 'Singapore', Slovakia: 'Slowakije',
  Slovenia: 'Slovenië', 'South Africa': 'Zuid-Afrika', 'South Korea': 'Zuid-Korea', 'Korea Republic': 'Zuid-Korea', Spain: 'Spanje',
  Sweden: 'Zweden', Switzerland: 'Zwitserland', Tunisia: 'Tunesië', Turkey: 'Turkije', Türkiye: 'Turkije', Ukraine: 'Oekraïne',
  'United Arab Emirates': 'Verenigde Arabische Emiraten', UAE: 'Verenigde Arabische Emiraten', 'United States': 'Verenigde Staten',
  USA: 'Verenigde Staten', Uruguay: 'Uruguay', Uzbekistan: 'Oezbekistan', Wales: 'Wales', 'Abu Dhabi': 'Abu Dhabi',
};

export const countryNl = (name: string) => COUNTRIES[name?.trim()] ?? name?.trim();

/** Landenteams: 'Netherlands W' → 'Oranje Leeuwinnen', 'Germany U21' → 'Duitsland onder 21', 'Slovenia W' → 'Slovenië (vrouwen)'. */
export function nationalTeamNl(name: string): string {
  if (name === 'Netherlands') return 'Nederland';
  if (name === 'Netherlands U21') return 'Jong Oranje';
  if (name === 'Netherlands W') return 'Oranje Leeuwinnen';
  const m = name.match(/^(.*?) (W|U\d{2})$/);
  if (m && COUNTRIES[m[1]]) return m[2] === 'W' ? `${COUNTRIES[m[1]]} (vrouwen)` : `${COUNTRIES[m[1]]} onder ${m[2].slice(1)}`;
  return COUNTRIES[name] ?? name;
}

const ROUND_FIXED: Record<string, string> = {
  'Round of 128': '1/64 finale', 'Round of 64': '1/32 finale', 'Round of 32': '1/16 finale', 'Round of 16': 'Achtste finale',
  '8th Finals': 'Achtste finale', 'Quarter-finals': 'Kwartfinale', 'Quarter-final': 'Kwartfinale', 'Semi-finals': 'Halve finale',
  'Semi-final': 'Halve finale', Final: 'Finale', '3rd Place Final': 'Troostfinale', 'Friendly International': 'Vriendschappelijk',
  'Club Friendlies': 'Oefenwedstrijd', 'Knockout Round Play-offs': 'Tussenronde', 'Play-offs': 'Play-offs', 'Relegation Round': 'Degradatieronde',
  'Promotion Play-offs': 'Promotie/degradatie play-offs', Preliminary: 'Voorronde', 'Preliminary Round': 'Voorronde',
};

/** 'Regular Season - 13' → 'Speelronde 13', 'Round of 32' → '1/16 finale', 'League A - 5' → 'League A, speelronde 5'. */
export function roundNl(round: string): string {
  if (!round) return round;
  if (ROUND_FIXED[round]) return ROUND_FIXED[round];
  let m;
  if ((m = round.match(/^Regular Season - (\d+)$/))) return `Speelronde ${m[1]}`;
  if ((m = round.match(/^League Stage - (\d+)$/))) return `Competitiefase, speelronde ${m[1]}`;
  if ((m = round.match(/^Group Stage - (\d+)$/))) return `Groepsfase, speelronde ${m[1]}`;
  if ((m = round.match(/^Group ([A-Z]) - (\d+)$/))) return `Groep ${m[1]}, speelronde ${m[2]}`;
  if ((m = round.match(/^League ([A-D]) - (\d+)$/))) return `League ${m[1]}, speelronde ${m[2]}`;
  if ((m = round.match(/^(\d+)(?:st|nd|rd|th) Qualifying Round$/))) return `${m[1]}e voorronde`;
  if ((m = round.match(/^(\d+)(?:st|nd|rd|th) Round$/))) return `${m[1]}e ronde`;
  return round;
}

const STATUS: Record<string, string> = {
  TBD: 'Tijd nog onbekend', NS: 'Nog niet begonnen', '1H': 'Eerste helft', HT: 'Rust', '2H': 'Tweede helft', ET: 'Verlenging',
  BT: 'Pauze voor verlenging', P: 'Strafschoppen', SUSP: 'Stilgelegd', INT: 'Onderbroken', FT: 'Afgelopen', AET: 'Afgelopen na verlenging',
  PEN: 'Afgelopen na strafschoppen', PST: 'Uitgesteld', CANC: 'Afgelast', ABD: 'Gestaakt', AWD: 'Reglementaire uitslag', WO: 'Walk-over', LIVE: 'Bezig',
};
export const statusNl = (short: string, long: string) => STATUS[short] ?? long;

const GP_PLACES: Record<string, string> = {
  'Abu Dhabi': 'Abu Dhabi', Australian: 'Australië', Australia: 'Australië', Bahrain: 'Bahrein', 'Saudi Arabian': 'Saoedi-Arabië',
  'Saudi Arabia': 'Saoedi-Arabië', Japanese: 'Japan', Japan: 'Japan', Chinese: 'China', China: 'China', Miami: 'Miami',
  'Emilia Romagna': 'Emilia-Romagna', 'Emilia-Romagna': 'Emilia-Romagna', Monaco: 'Monaco', Spanish: 'Spanje', Spain: 'Spanje',
  'Barcelona-Catalunya': 'Spanje', Madrid: 'Madrid', Canadian: 'Canada', Canada: 'Canada', Austrian: 'Oostenrijk', Austria: 'Oostenrijk',
  British: 'Groot-Brittannië', 'Great Britain': 'Groot-Brittannië', Belgian: 'België', Belgium: 'België', Hungarian: 'Hongarije',
  Hungary: 'Hongarije', Dutch: 'Nederland', Netherlands: 'Nederland', Italian: 'Italië', Italy: 'Italië', Azerbaijan: 'Azerbeidzjan',
  Singapore: 'Singapore', 'United States': 'de Verenigde Staten', USA: 'de Verenigde Staten', US: 'de Verenigde Staten',
  'Mexico City': 'Mexico', Mexican: 'Mexico', Mexico: 'Mexico', 'São Paulo': 'Brazilië', 'Sao Paulo': 'Brazilië', Brazilian: 'Brazilië',
  Brazil: 'Brazilië', 'Las Vegas': 'Las Vegas', Qatar: 'Qatar', Portuguese: 'Portugal', Portugal: 'Portugal', Turkish: 'Turkije', Turkey: 'Turkije',
};

/** 'Abu Dhabi Grand Prix' → 'Grand Prix van Abu Dhabi', zoals GPR Sportradio het schrijft. */
export function grandPrixNl(name: string): string {
  const m = name?.match(/^(.*) Grand Prix$/);
  if (!m) return name;
  const place = GP_PLACES[m[1]] ?? COUNTRIES[m[1]];
  return place ? `Grand Prix van ${place}` : name;
}
