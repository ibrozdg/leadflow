import { NextResponse } from 'next/server';
import { actorName, apify, fail, guard, toRunInfo } from '@/lib/apify';
import { ID_RE } from '@/lib/flows';

export const dynamic = 'force-dynamic';
const bad = () => NextResponse.json({ error: 'Geçersiz run kimliği.' }, { status: 400 });

export async function GET(_: Request, { params }: { params: { id: string } }) {
  const denied = await guard(); if (denied) return denied;
  if (!ID_RE.test(params.id)) return bad();
  try {
    const r = await apify<any>(`/actor-runs/${params.id}`);
    const run = toRunInfo(r.data);
    run.actorName = await actorName(run.actorId);
    return NextResponse.json({ run });
  } catch (e) { return fail(e); }
}

// Çalışan run'ı durdurur.
export async function DELETE(_: Request, { params }: { params: { id: string } }) {
  const denied = await guard(); if (denied) return denied;
  if (!ID_RE.test(params.id)) return bad();
  try {
    const r = await apify<any>(`/actor-runs/${params.id}/abort`, { method: 'POST' });
    return NextResponse.json({ run: toRunInfo(r.data) });
  } catch (e) { return fail(e); }
}
