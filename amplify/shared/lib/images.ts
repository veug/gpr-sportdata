import type { ImageStore, Store } from './store';
import type { FetchLike } from './apisports';

const MEDIA_HOST = 'https://media.api-sports.io/';

/**
 * Kopieert afbeeldingen van media.api-sports.io naar de eigen bucket en herschrijft de URL's in de output.
 * Afbeeldingen tellen niet mee voor het dagquotum, maar hebben wel een limiet per seconde/minuut;
 * daarom maximaal `maxPerRun` nieuwe per run en een pauze tussen downloads.
 */
export class ImageMirror {
  private known = new Set<string>();
  private loaded = false;
  private pending = new Set<string>();

  constructor(
    private images: ImageStore | undefined,
    private store: Store,
    private baseUrl: string | undefined,
    private opts: { maxPerRun?: number; delayMs?: number; fetch?: FetchLike } = {},
  ) {}

  private async load() {
    if (this.loaded) return;
    const idx = await this.store.getJson<string[]>('state/images-index.json');
    (idx ?? []).forEach((k) => this.known.add(k));
    this.loaded = true;
  }

  /** Zet alle media-URL's in een object om naar de eigen URL (voor zover al gekopieerd) en onthoudt de nieuwe. */
  async rewrite<T>(value: T): Promise<T> {
    if (!this.images || !this.baseUrl) return value;
    await this.load();
    const base = this.baseUrl.replace(/\/$/, '') + '/';
    const walk = (v: any): any => {
      if (typeof v === 'string' && v.startsWith(MEDIA_HOST)) {
        const key = v.slice(MEDIA_HOST.length);
        if (this.known.has(key)) return base + key;
        this.pending.add(key);
        return v;
      }
      if (Array.isArray(v)) return v.map(walk);
      if (v && typeof v === 'object') { const o: any = {}; for (const [k, x] of Object.entries(v)) o[k] = walk(x); return o; }
      return v;
    };
    return walk(value);
  }

  /** Kopieert de afbeeldingen die bij rewrite() nog ontbraken. Geeft het aantal gekopieerde terug. */
  async flush(): Promise<number> {
    if (!this.images || !this.baseUrl || this.pending.size === 0) return 0;
    await this.load();
    const doFetch: FetchLike = this.opts.fetch ?? (globalThis.fetch as unknown as FetchLike);
    const max = this.opts.maxPerRun ?? 150;
    let copied = 0;
    for (const key of this.pending) {
      if (copied >= max) break;
      if (this.known.has(key)) continue;
      if (await this.images.exists(key)) { this.known.add(key); continue; }
      const res: any = await doFetch(MEDIA_HOST + key);
      if (res.ok) {
        const buf = new Uint8Array(await res.arrayBuffer());
        await this.images.put(key, buf, res.headers.get('content-type') ?? guessType(key));
        this.known.add(key);
        copied++;
      }
      await new Promise((r) => setTimeout(r, this.opts.delayMs ?? 400));
    }
    this.pending.clear();
    await this.store.putJson('state/images-index.json', [...this.known]);
    return copied;
  }
}

function guessType(key: string) {
  if (key.endsWith('.svg')) return 'image/svg+xml';
  if (key.endsWith('.jpg') || key.endsWith('.jpeg')) return 'image/jpeg';
  return 'image/png';
}
