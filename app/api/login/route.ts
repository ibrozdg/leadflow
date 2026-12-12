import { NextResponse } from 'next/server';
import { COOKIE, passwordMatches, sessionToken } from '@/lib/auth';

export async function POST(req: Request) {
  if (!process.env.APP_PASSWORD) return NextResponse.json({ error: 'APP_PASSWORD tanımlı değil. Vercel ortam değişkenlerine ekleyip yeniden deploy et.' }, { status: 503 });
  const body = await req.json().catch(() => ({}));
  const password = typeof body?.password === 'string' ? body.password : '';
  await new Promise((r) => setTimeout(r, 600)); // deneme-yanılmayı yavaşlat
  if (!password || !(await passwordMatches(password))) return NextResponse.json({ error: 'Şifre hatalı.' }, { status: 401 });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, await sessionToken(password), { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 30 });
  return res;
}
