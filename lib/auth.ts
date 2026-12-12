// Tek kullanıcılı giriş: APP_PASSWORD ortam değişkeni. Edge (middleware) ve Node'da çalışır.
export const COOKIE = 'lf_session';

export async function sessionToken(password: string): Promise<string> {
  const data = new TextEncoder().encode(`leadflow:v1:${password}`);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** 'ok' | 'denied' | 'unconfigured'. Canlıda şifre tanımlı değilse panel kapalı kalır. */
export async function checkSession(cookieValue: string | undefined): Promise<'ok' | 'denied' | 'unconfigured'> {
  const pw = process.env.APP_PASSWORD;
  if (!pw) return process.env.NODE_ENV === 'production' ? 'unconfigured' : 'ok';
  if (!cookieValue) return 'denied';
  return safeEqual(cookieValue, await sessionToken(pw)) ? 'ok' : 'denied';
}

export async function passwordMatches(candidate: string): Promise<boolean> {
  const pw = process.env.APP_PASSWORD;
  if (!pw) return false;
  return safeEqual(await sessionToken(candidate), await sessionToken(pw));
}
