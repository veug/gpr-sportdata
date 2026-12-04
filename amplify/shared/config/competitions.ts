/**
 * De voetbalcompetities die worden opgehaald.
 *
 * Elke competitie wordt dagelijks opgezocht via /leagues?country=<country> en gematcht op naam
 * (hoofdletterongevoelig, een van de namen in `names`). Zo staat er geen league-id uit het hoofd in de code.
 * Wordt een competitie niet gevonden, dan staat die in /football/competitions onder "unresolved",
 * met de namen die API-Sports in dat land wel kent. Vul dan de juiste naam aan, of zet `id` vast.
 *
 * `label` is de naam die in de JSON- en RSS-output komt.
 * `dutchOnly`: alleen wedstrijden met een Nederlands team (voor interlands, vriendschappelijk enz.).
 */
export interface CompetitionConfig {
  key: string;
  label: string;
  country: string;
  names: string[];
  id?: number;
  group: 'nl' | 'europa' | 'interlands' | 'buitenland';
  dutchOnly?: boolean;
}

/**
 * Teamnamen die als "Nederlands team" tellen bij dutchOnly-competities: Oranje, Jong Oranje en de Leeuwinnen.
 * Jeugdploegen (bv. 'Netherlands U19', 'Netherlands U17') kun je hier toevoegen als je die ook wilt.
 */
export const DUTCH_TEAM_NAMES = ['Netherlands', 'Netherlands U21', 'Netherlands W'];

export const COMPETITIONS: CompetitionConfig[] = [
  // Nederland
  { key: 'eredivisie', label: 'Eredivisie', country: 'Netherlands', names: ['Eredivisie'], group: 'nl' },
  { key: 'eerste-divisie', label: 'Eerste Divisie', country: 'Netherlands', names: ['Eerste Divisie'], group: 'nl' },
  { key: 'knvb-beker', label: 'KNVB Beker', country: 'Netherlands', names: ['KNVB Beker'], group: 'nl' },
  { key: 'johan-cruijff-schaal', label: 'Johan Cruijff Schaal', country: 'Netherlands', names: ['Super Cup', 'Johan Cruijff Schaal'], group: 'nl' },
  { key: 'vrouwen-eredivisie', label: 'Vrouwen Eredivisie', country: 'Netherlands', names: ['Eredivisie Women', 'Vrouwen Eredivisie', 'Eredivisie Vrouwen'], group: 'nl' },

  // Europese clubtoernooien
  { key: 'champions-league', label: 'Champions League', country: 'World', names: ['UEFA Champions League'], group: 'europa' },
  { key: 'europa-league', label: 'Europa League', country: 'World', names: ['UEFA Europa League'], group: 'europa' },
  { key: 'conference-league', label: 'Conference League', country: 'World', names: ['UEFA Europa Conference League', 'UEFA Conference League'], group: 'europa' },
  { key: 'uefa-super-cup', label: 'UEFA Super Cup', country: 'World', names: ['UEFA Super Cup'], group: 'europa' },
  { key: 'champions-league-vrouwen', label: 'Champions League Vrouwen', country: 'World', names: ['UEFA Champions League Women'], group: 'europa' },

  // Interlands (alleen wedstrijden van Nederlandse teams)
  { key: 'nations-league', label: 'Nations League', country: 'World', names: ['UEFA Nations League'], group: 'interlands', dutchOnly: true },
  { key: 'wk-kwalificatie', label: 'WK-kwalificatie', country: 'World', names: ['World Cup - Qualification Europe'], group: 'interlands', dutchOnly: true },
  { key: 'wk', label: 'WK', country: 'World', names: ['World Cup'], group: 'interlands', dutchOnly: true },
  { key: 'ek-kwalificatie', label: 'EK-kwalificatie', country: 'World', names: ['Euro Championship - Qualification'], group: 'interlands', dutchOnly: true },
  { key: 'ek', label: 'EK', country: 'World', names: ['Euro Championship'], group: 'interlands', dutchOnly: true },
  { key: 'vriendschappelijk', label: 'Vriendschappelijke interland', country: 'World', names: ['Friendlies'], group: 'interlands', dutchOnly: true },
  { key: 'ek-onder-21', label: 'EK onder 21', country: 'World', names: ['UEFA U21 Championship'], group: 'interlands', dutchOnly: true },
  { key: 'ek-onder-21-kwalificatie', label: 'EK onder 21 - kwalificatie', country: 'World', names: ['UEFA U21 Championship - Qualification', 'Euro U21 - Qualification'], group: 'interlands', dutchOnly: true },
  { key: 'nations-league-vrouwen', label: 'Nations League Vrouwen', country: 'World', names: ["UEFA Nations League - Women", "UEFA Women's Nations League"], group: 'interlands', dutchOnly: true },
  { key: 'wk-vrouwen-kwalificatie', label: 'WK-kwalificatie Vrouwen', country: 'World', names: ['World Cup - Women - Qualification Europe'], group: 'interlands', dutchOnly: true },
  { key: 'ek-vrouwen', label: 'EK Vrouwen', country: 'World', names: ['UEFA Championship - Women', 'Euro Championship - Women'], group: 'interlands', dutchOnly: true },

  // Buitenlandse competities en bekers
  { key: 'premier-league', label: 'Premier League', country: 'England', names: ['Premier League'], group: 'buitenland' },
  { key: 'fa-cup', label: 'FA Cup', country: 'England', names: ['FA Cup'], group: 'buitenland' },
  { key: 'la-liga', label: 'La Liga', country: 'Spain', names: ['La Liga'], group: 'buitenland' },
  { key: 'copa-del-rey', label: 'Copa del Rey', country: 'Spain', names: ['Copa del Rey'], group: 'buitenland' },
  { key: 'bundesliga', label: 'Bundesliga', country: 'Germany', names: ['Bundesliga'], group: 'buitenland' },
  { key: 'dfb-pokal', label: 'DFB-Pokal', country: 'Germany', names: ['DFB Pokal'], group: 'buitenland' },
  { key: 'serie-a', label: 'Serie A', country: 'Italy', names: ['Serie A'], group: 'buitenland' },
  { key: 'coppa-italia', label: 'Coppa Italia', country: 'Italy', names: ['Coppa Italia'], group: 'buitenland' },
  { key: 'ligue-1', label: 'Ligue 1', country: 'France', names: ['Ligue 1'], group: 'buitenland' },
  { key: 'coupe-de-france', label: 'Coupe de France', country: 'France', names: ['Coupe de France'], group: 'buitenland' },
  { key: 'jupiler-pro-league', label: 'Jupiler Pro League', country: 'Belgium', names: ['Jupiler Pro League'], group: 'buitenland' },
];
