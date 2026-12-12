import { NextResponse } from 'next/server';
import { apify, fail, guard } from '@/lib/apify';
import { ID_RE } from '@/lib/flows';
import { normalize } from '@/lib/normalize';

export const dynamic = 'force-dynamic';
const PAGE = 1000;

// Bir dataset'in kayıtlarını tablo satırlarına çevirerek döner.
export async function GET(req: Request) {
  const denied = await guard(); if (denied) return denied;
  const id = new URL(req.url).searchParams.get('datasetId') || '';
  if (!ID_RE.test(id)) return NextResponse.json({ error: 'Geçersiz dataset kimliği.' }, { status: 400 });
  try {
    const [meta, items] = await Promise.all([
      apify<any>(`/datasets/${id}`),
      apify<any[]>(`/datasets/${id}/items?clean=true&limit=${PAGE}`),
    ]);
    const list = Array.isArray(items) ? items : [];
    return NextResponse.json({
      datasetId: id,
      total: meta?.data?.cleanItemCount ?? meta?.data?.itemCount ?? list.length,
      loaded: list.length,
      leads: list.map(normalize),
    });
  } catch (e) { return fail(e); }
}
