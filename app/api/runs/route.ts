import { NextResponse } from 'next/server';
import { actorName, apify, fail, guard, toRunInfo } from '@/lib/apify';
import { buildRun, StartBody } from '@/lib/flows';

export const dynamic = 'force-dynamic';

// Son çalıştırmalar — doğrudan Apify hesabından okunur (veritabanı yok).
export async function GET() {
  const denied = await guard(); if (denied) return denied;
  try {
    const r = await apify<any>('/actor-runs?desc=1&limit=15');
    const runs = (r?.data?.items || []).map(toRunInfo);
    const names = await Promise.all(runs.map((x: any) => actorName(x.actorId)));
    runs.forEach((x: any, i: number) => (x.actorName = names[i]));
    return NextResponse.json({ runs, total: r?.data?.total ?? runs.length });
  } catch (e) { return fail(e); }
}

// Yeni çalıştırma başlatır; beklemeden run kimliğini döner.
export async function POST(req: Request) {
  const denied = await guard(); if (denied) return denied;
  const body = (await req.json().catch(() => null)) as StartBody | null;
  if (!body) return NextResponse.json({ error: 'Geçersiz istek.' }, { status: 400 });
  const built = buildRun(body);
  if ('error' in built) return NextResponse.json({ error: built.error }, { status: 400 });
  try {
    const r = await apify<any>(`/acts/${encodeURIComponent(built.actorId.replace('/', '~'))}/runs`, { method: 'POST', body: built.input });
    return NextResponse.json({ run: { ...toRunInfo(r.data), actorName: built.actorId }, label: built.label });
  } catch (e) { return fail(e); }
}
