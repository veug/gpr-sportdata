import type { Store } from './store';

export type Sport = 'football' | 'f1';

const BASE: Record<Sport, string> = {
  football: 'https://v3.football.api-sports.io',
  f1: 'https://v1.formula-1.api-sports.io',
};

/** Wat we per API bijhouden over het dagquotum (uit de x-ratelimit-requests-* headers). */
export interface QuotaState {
  date: string; // UTC-datum waarop de teller hoort
  limit?: number;
  remaining?: number;
  callsByUs: number; // ons eigen aantal calls vandaag, als controle
  updatedAt?: string;
}

export interface ApiResponse<T> {
  get: string;
  parameters: Record<string, string>;
  errors: unknown;
  results: number;
  paging?: { current: number; total: number };
  response: T;
}

export class QuotaExceededError extends Error {}

/** Minimaal fetch-type, zodat de tests een nep-fetch kunnen geven. */
export type FetchLike = (url: string, init?: { headers?: Record<string, string> }) => Promise<{
  ok: boolean; status: number; headers: { get(name: string): string | null }; json(): Promise<any>;
}>;

/**
 * Client voor één API-Sports-API. Houdt het dagquotum bij in de Store en weigert calls
 * zodra het restant onder de ingestelde reserve zakt (standaard 20% van het dagquotum).
 */
export class ApiSportsClient {
  private quota?: QuotaState;

  constructor(
    private sport: Sport,
    private apiKey: string,
    private store: Store,
    private opts: { reserveFraction?: number; fetch?: FetchLike; now?: () => Date } = {},
  ) {}

  private now() { return this.opts.now ? this.opts.now() : new Date(); }
  private quotaKey() { return `state/quota-${this.sport}.json`; }

  async loadQuota(): Promise<QuotaState> {
    const today = this.now().toISOString().slice(0, 10);
    if (this.quota && this.quota.date === today) return this.quota;
    const saved = await this.store.getJson<QuotaState>(this.quotaKey());
    this.quota = saved && saved.date === today ? saved : { date: today, callsByUs: 0 };
    return this.quota;
  }

  /** Hoeveel calls er vandaag nog over zijn volgens de laatste headers (of undefined als nog onbekend). */
  async remaining(): Promise<number | undefined> {
    return (await this.loadQuota()).remaining;
  }

  /** True als er nog ruimte is boven de reserve. `essential` mag tot 5% doorgaan. */
  async canCall(essential = false): Promise<boolean> {
    const q = await this.loadQuota();
    if (q.limit === undefined || q.remaining === undefined) return true;
    const reserve = essential ? 0.05 : this.opts.reserveFraction ?? 0.2;
    return q.remaining > q.limit * reserve;
  }

  async get<T>(endpoint: string, params: Record<string, string | number | undefined> = {}, essential = false): Promise<ApiResponse<T>> {
    if (!(await this.canCall(essential))) throw new QuotaExceededError(`${this.sport}: dagquotum bijna op, call naar ${endpoint} overgeslagen`);
    const url = new URL(`${BASE[this.sport]}/${endpoint}`);
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') url.searchParams.set(k, String(v));
    const doFetch: FetchLike = this.opts.fetch ?? (globalThis.fetch as unknown as FetchLike);
    const res = await doFetch(url.toString(), { headers: { 'x-apisports-key': this.apiKey } });

    const q = await this.loadQuota();
    q.callsByUs += 1;
    const lim = Number(res.headers.get('x-ratelimit-requests-limit'));
    const rem = Number(res.headers.get('x-ratelimit-requests-remaining'));
    if (Number.isFinite(lim) && lim > 0) q.limit = lim;
    if (Number.isFinite(rem) && res.headers.get('x-ratelimit-requests-remaining') !== null) q.remaining = rem;
    q.updatedAt = this.now().toISOString();

    if (res.status === 429) throw new Error(`${this.sport}: rate limit (429) bij ${endpoint}`);
    if (!res.ok) throw new Error(`${this.sport}: HTTP ${res.status} bij ${endpoint}`);
    const body = (await res.json()) as ApiResponse<T>;
    const errs = body.errors as any;
    const hasErrors = Array.isArray(errs) ? errs.length > 0 : errs && Object.keys(errs).length > 0;
    if (hasErrors) throw new Error(`${this.sport}: fout van API bij ${endpoint}: ${JSON.stringify(errs)}`);
    return body;
  }

  /** Slaat de quotumstand op. Roep dit aan het eind van elke run aan. */
  async saveQuota(): Promise<void> {
    if (this.quota) await this.store.putJson(this.quotaKey(), this.quota);
  }
}
