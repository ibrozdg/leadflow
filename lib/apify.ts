import 'server-only';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { COOKIE, checkSession } from './auth';

const BASE = 'https://api.apify.com/v2';

export class ApifyError extends Error {
  status: number;
  constructor(message: string, status: number) { super(message); this.status = status; }
}

/** Sunucu tarafı Apify çağrısı. Token yalnızca APIFY_TOKEN ortam değişkeninden okunur, tarayıcıya hiç gitmez. */
export async function apify<T = any>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const token = process.env.APIFY_TOKEN;
  if (!token) throw new ApifyError('APIFY_TOKEN tanımlı değil. Vercel → Settings → Environment Variables bölümüne ekleyip yeniden deploy et.', 503);
  let res: Response;
  try {
    res = await fetch(BASE + path, {
      method: init?.method || 'GET',
      headers: { Authorization: `Bearer ${token}`, ...(init?.body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: 'no-store',
    });
  } catch {
    throw new ApifyError('Apify’a ulaşılamadı. Biraz sonra tekrar dene.', 502);
  }
  const text = await res.text();
  let json: any = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* JSON değil */ }
  if (!res.ok) {
    const msg = json?.error?.message || `Apify hatası (${res.status})`;
    const friendly = res.status === 401 ? 'Apify token geçersiz veya süresi dolmuş.' : res.status === 404 ? 'Apify’da bulunamadı: ' + msg : res.status === 402 ? 'Apify bakiyesi/limiti yetersiz: ' + msg : msg;
    throw new ApifyError(friendly, res.status === 401 ? 503 : res.status >= 500 ? 502 : res.status);
  }
  return json as T;
}

/** Her API rotasının başında çağrılır (middleware'e ek ikinci kontrol). */
export async function guard(): Promise<NextResponse | null> {
  const state = await checkSession(cookies().get(COOKIE)?.value);
  if (state === 'ok') return null;
  return NextResponse.json({ error: state === 'unconfigured' ? 'APP_PASSWORD tanımlı değil.' : 'Oturum gerekli.' }, { status: 401 });
}

export function fail(e: unknown): NextResponse {
  if (e instanceof ApifyError) return NextResponse.json({ error: e.message }, { status: e.status });
  console.error(e);
  return NextResponse.json({ error: 'Beklenmeyen bir hata oluştu.' }, { status: 500 });
}

export type RunInfo = {
  id: string; status: string; actorId: string; actorName?: string;
  startedAt: string | null; finishedAt: string | null; datasetId: string | null;
  costUsd: number | null; statusMessage?: string | null;
};

export function toRunInfo(d: any): RunInfo {
  return {
    id: d.id, status: d.status, actorId: d.actId,
    startedAt: d.startedAt || null, finishedAt: d.finishedAt || null,
    datasetId: d.defaultDatasetId || null,
    costUsd: typeof d.usageTotalUsd === 'number' ? d.usageTotalUsd : null,
    statusMessage: d.statusMessage || null,
  };
}

const nameCache = new Map<string, string>();
export async function actorName(actId: string): Promise<string> {
  if (!actId) return 'Actor';
  const hit = nameCache.get(actId);
  if (hit) return hit;
  try {
    const r = await apify<any>(`/acts/${encodeURIComponent(actId)}`);
    const name = r?.data?.username && r?.data?.name ? `${r.data.username}/${r.data.name}` : r?.data?.title || actId;
    nameCache.set(actId, name);
    return name;
  } catch { return actId; }
}
