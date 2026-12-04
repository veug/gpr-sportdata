import { S3Client, GetObjectCommand, PutObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';

/** Opslag van JSON- en tekstbestanden. In AWS is dit S3; in de tests een Map. */
export interface Store {
  getJson<T>(key: string): Promise<T | undefined>;
  putJson(key: string, value: unknown): Promise<void>;
  getText(key: string): Promise<string | undefined>;
  putText(key: string, body: string, contentType: string): Promise<void>;
}

export class S3Store implements Store {
  constructor(private bucket: string, private s3 = new S3Client({})) {}

  async getText(key: string): Promise<string | undefined> {
    try {
      const res = await this.s3.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
      return await res.Body!.transformToString('utf-8');
    } catch (e: any) {
      if (e?.name === 'NoSuchKey' || e?.$metadata?.httpStatusCode === 404) return undefined;
      throw e;
    }
  }

  async getJson<T>(key: string): Promise<T | undefined> {
    const t = await this.getText(key);
    return t === undefined ? undefined : (JSON.parse(t) as T);
  }

  async putText(key: string, body: string, contentType: string): Promise<void> {
    await this.s3.send(new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentType: contentType }));
  }

  async putJson(key: string, value: unknown): Promise<void> {
    await this.putText(key, JSON.stringify(value), 'application/json; charset=utf-8');
  }
}

export class MemoryStore implements Store {
  data = new Map<string, string>();
  async getText(key: string) { return this.data.get(key); }
  async getJson<T>(key: string) { const t = this.data.get(key); return t === undefined ? undefined : (JSON.parse(t) as T); }
  async putText(key: string, body: string, _contentType?: string) { this.data.set(key, body); }
  async putJson(key: string, value: unknown) { this.data.set(key, JSON.stringify(value)); }
}

/** Opslag van afbeeldingen (de bucket die je zelf aanmaakt). */
export interface ImageStore {
  exists(key: string): Promise<boolean>;
  put(key: string, body: Uint8Array, contentType: string): Promise<void>;
}

export class S3ImageStore implements ImageStore {
  constructor(private bucket: string, private s3 = new S3Client({})) {}
  async exists(key: string) {
    try { await this.s3.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key })); return true; }
    catch (e: any) { if (e?.$metadata?.httpStatusCode === 404 || e?.name === 'NotFound') return false; throw e; }
  }
  async put(key: string, body: Uint8Array, contentType: string) {
    await this.s3.send(new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentType: contentType, CacheControl: 'public, max-age=604800' }));
  }
}

export class MemoryImageStore implements ImageStore {
  data = new Map<string, number>();
  async exists(key: string) { return this.data.has(key); }
  async put(key: string, body: Uint8Array) { this.data.set(key, body.length); }
}
