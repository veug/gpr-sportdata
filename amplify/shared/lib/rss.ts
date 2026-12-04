/** Eén nieuwsbericht in de bulletin-feed. Wordt als JSON én als RSS-item geleverd. */
export interface BulletinItem {
  id: string; // stabiel, wordt de RSS-guid
  category: string; // de competitie of het F1-onderdeel, bv. "Eredivisie"
  type: string; // uitslag | live | programma | stand | sessie | uitslag-sessie | startopstelling | kampioenschap
  title: string;
  text: string;
  date: string; // ISO 8601
  link?: string;
  image?: string;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Bouwt een RSS 2.0-feed. */
export function buildRss(channel: { title: string; description: string; link: string; updated: string }, items: BulletinItem[]): string {
  const rfc = (iso: string) => new Date(iso).toUTCString();
  const body = items.map((i) => [
    '    <item>',
    `      <title>${esc(i.title)}</title>`,
    `      <description>${esc(i.text)}</description>`,
    `      <category>${esc(i.category)}</category>`,
    `      <guid isPermaLink="false">${esc(i.id)}</guid>`,
    `      <pubDate>${rfc(i.date)}</pubDate>`,
    i.link ? `      <link>${esc(i.link)}</link>` : '',
    i.image ? `      <enclosure url="${esc(i.image)}" type="image/png" length="0"/>` : '',
    '    </item>',
  ].filter(Boolean).join('\n')).join('\n');
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0">',
    '  <channel>',
    `    <title>${esc(channel.title)}</title>`,
    `    <link>${esc(channel.link)}</link>`,
    `    <description>${esc(channel.description)}</description>`,
    '    <language>nl-nl</language>',
    `    <lastBuildDate>${rfc(channel.updated)}</lastBuildDate>`,
    body,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');
}
