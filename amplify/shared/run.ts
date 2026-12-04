import { ApiSportsClient, type Sport } from './lib/apisports';
import { ImageMirror } from './lib/images';
import { S3ImageStore, S3Store } from './lib/store';
import * as football from './football/collect';
import * as f1 from './f1/collect';

export type Mode = 'daily' | 'live' | 'watch';

/**
 * Eén ophaal-run. Wordt aangeroepen door de vier geplande functies.
 * Leest de buckets en instellingen uit omgevingsvariabelen die backend.ts zet.
 */
export async function runCollector(sport: Sport, mode: Mode, apiKey: string) {
  if (!apiKey) throw new Error('APISPORTS_KEY ontbreekt: zet het secret in de Amplify-console (Hosting > Secrets)');
  const store = new S3Store(process.env.DATA_BUCKET!);
  const imagesBucket = process.env.MEDIA_BUCKET;
  // Minuut- en 10-minuten-runs kopiëren weinig afbeeldingen per keer, zodat ze binnen hun korte looptijd blijven.
  const images = new ImageMirror(imagesBucket ? new S3ImageStore(imagesBucket) : undefined, store, process.env.MEDIA_BASE_URL, { maxPerRun: mode === 'daily' ? 150 : 15 });
  const api = new ApiSportsClient(sport, apiKey, store, { reserveFraction: Number(process.env.QUOTA_RESERVE ?? '0.2') });
  const ctx = { api, store, images, now: () => new Date(), log: (m: string) => console.log(m) };
  const started = Date.now();
  let result: { calls?: number } | void = undefined;
  let error: unknown;
  try {
    if (sport === 'football') result = mode === 'daily' ? await football.runDaily(ctx) : await football.runLive(ctx);
    else result = mode === 'daily' ? await f1.runDaily(ctx) : await f1.runWatch(ctx);
    const copied = await images.flush();
    if (copied) console.log(`afbeeldingen gekopieerd: ${copied}`);
  } catch (e) {
    error = e;
  }
  // Een minuut-run zonder calls schrijft niets, om S3-writes te sparen.
  const idle = !error && mode !== 'daily' && result?.calls === 0;
  if (!idle) {
    await api.saveQuota();
    const q = await api.loadQuota();
    await store.putJson(`state/last-run-${sport}-${mode}.json`, { at: new Date().toISOString(), ms: Date.now() - started, quota: q, error: error ? String(error) : undefined });
  }
  if (error) throw error;
  return result ?? { ok: true };
}
