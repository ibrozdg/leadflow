import { NextResponse } from 'next/server';
import { apify, fail, guard } from '@/lib/apify';
import { ID_RE, MAX_HASHTAGS, MAX_LIMIT } from '@/lib/flows';
import { toVideos } from '@/lib/videos';

export const dynamic = 'force-dynamic';
const PAGE = 1000;
const MAX_ITEMS = MAX_HASHTAGS * MAX_LIMIT;

// Bir Instagram hashtag dataset'ini video satırlarına çevirerek döner (Viral videolar akışı).
export async function GET(req: Request) {
  const denied = await guard(); if (denied) return denied;
  const id = new URL(req.url).searchParams.get('datasetId') || '';
  if (!ID_RE.test(id)) return NextResponse.json({ error: 'Geçersiz dataset kimliği.' }, { status: 400 });
  try {
    // 5 hashtag × 500 gönderi = 2500 kayda kadar çıkabilir; hepsini sayfa sayfa oku ki sıralama eksik kalmasın.
    const list: any[] = [];
    for (let offset = 0; offset < MAX_ITEMS; offset += PAGE) {
      const items = await apify<any[]>(`/datasets/${id}/items?clean=true&offset=${offset}&limit=${PAGE}`);
      const page = Array.isArray(items) ? items : [];
      list.push(...page);
      if (page.length < PAGE) break;
    }
    return NextResponse.json({ datasetId: id, scanned: list.length, videos: toVideos(list) });
  } catch (e) { return fail(e); }
}
