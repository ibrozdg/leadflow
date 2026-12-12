import { NextResponse } from 'next/server';
import { apify, guard, ApifyError } from '@/lib/apify';

export const dynamic = 'force-dynamic';

export async function GET() {
  const denied = await guard(); if (denied) return denied;
  if (!process.env.APIFY_TOKEN) return NextResponse.json({ connected: false, reason: 'APIFY_TOKEN tanımlı değil.' });
  try {
    const me = await apify<any>('/users/me');
    return NextResponse.json({ connected: true, username: me?.data?.username || null, plan: me?.data?.plan?.id || null });
  } catch (e) {
    return NextResponse.json({ connected: false, reason: e instanceof ApifyError ? e.message : 'Bağlantı kurulamadı.' });
  }
}
