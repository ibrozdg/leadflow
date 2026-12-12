export type Lead = {
  id: string;
  source: string;        // istemci doldurur (hangi kaynaktan geldiği)
  name: string;
  handle: string;        // hesap / kanal adı
  category: string;
  text: string;          // gönderi metni veya açıklama özeti
  phone: string;
  email: string;
  website: string;
  location: string;
  rating: number | null;
  reviews: number | null;
  followers: number | null;
  engagement: number | null;
  url: string;
  score: number;
};

const get = (o: any, path: string): unknown => path.split('.').reduce((v, k) => (v && typeof v === 'object' ? v[k] : undefined), o);
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
const first = (v: unknown): string => {
  if (Array.isArray(v)) { for (const x of v) { const s = typeof x === 'object' && x ? str((x as any).name ?? (x as any).url ?? (x as any).value) : str(x); if (s) return s; } return ''; }
  return str(v);
};
const pick = (o: any, keys: string[]): string => { for (const k of keys) { const s = first(get(o, k)); if (s) return s; } return ''; };
const num = (v: unknown): number | null => { const n = typeof v === 'string' ? parseFloat(v.replace(/[^\d.,-]/g, '').replace(',', '.')) : typeof v === 'number' ? v : NaN; return Number.isFinite(n) ? n : null; };
const pickNum = (o: any, keys: string[]): number | null => { for (const k of keys) { const n = num(get(o, k)); if (n !== null) return n; } return null; };
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const SOCIAL_HOST = /(^|\.)(facebook|instagram|tiktok|youtube|linkedin|twitter|x)\.com$|(^|\.)youtu\.be$/i;
const isSocial = (u: string) => { try { return SOCIAL_HOST.test(new URL(u.startsWith('http') ? u : 'https://' + u).hostname); } catch { return false; } };

/**
 * Herhangi bir Actor çıktısını tablo satırına çevirir. Google Haritalar, YouTube, Instagram, TikTok, X,
 * Facebook ve LinkedIn Actor'larının yaygın alan adlarını tanır; tanımadığı çıktıda en yakın alana düşer.
 */
export function normalize(item: any, index: number): Lead {
  const o: any = item && typeof item === 'object' ? item : { value: item };
  const handle = pick(o, ['ownerUsername', 'username', 'authorMeta.name', 'author.userName', 'channelName', 'channelUsername', 'user.name', 'universalName', 'pageName']).replace(/^@/, '');
  const text = pick(o, ['text', 'caption', 'fullText', 'description', 'biography', 'about', 'intro', 'tagline', 'postText']).replace(/\s+/g, ' ');
  const bio = pick(o, ['biography', 'description', 'about', 'intro', 'authorMeta.signature', 'author.description', 'info']);
  let website = pick(o, ['website', 'externalUrl', 'websites', 'domain', 'homepage', 'websiteUrl', 'authorMeta.bioLink', 'author.entities.url.urls.0.expanded_url']);
  const url = pick(o, ['url', 'webVideoUrl', 'postUrl', 'pageUrl', 'linkedinUrl', 'facebookUrl', 'profileUrl', 'channelUrl', 'twitterUrl', 'link', 'inputUrl']);
  if (website && isSocial(website)) website = '';
  let name = pick(o, ['title', 'fullName', 'ownerFullName', 'name', 'authorMeta.nickName', 'author.name', 'groupTitle', 'companyName', 'displayName']);
  if (!name) name = handle || (text ? text.slice(0, 70) : '') || website || url || first(Object.values(o).filter((v) => typeof v === 'string')) || `Kayıt ${index + 1}`;
  const phone = pick(o, ['phone', 'phoneUnformatted', 'phones', 'phoneNumber', 'telephone', 'businessPhoneNumber', 'publicPhoneNumber']);
  let email = pick(o, ['email', 'emails', 'businessEmail', 'publicEmail', 'mail']);
  if (!email) { const m = bio.match(EMAIL_RE); if (m) email = m[0]; } // yalnızca hesabın kendi biyografisinde/açıklamasında yayımladığı adres
  const location = pick(o, ['city', 'address', 'locationName', 'location', 'locations.0.city', 'headquarter.city', 'street', 'country', 'author.location']);
  const rating = pickNum(o, ['totalScore', 'rating', 'stars']);
  const reviews = pickNum(o, ['reviewsCount', 'numberOfReviews']);
  const followers = pickNum(o, ['followersCount', 'followers', 'authorMeta.fans', 'author.followers', 'numberOfSubscribers', 'memberCount', 'membersCount', 'members', 'followerCount', 'likes', 'employeeCount']);
  const engagement = pickNum(o, ['likesCount', 'diggCount', 'likeCount', 'viewCount', 'playCount', 'videoViewCount', 'reactionsCount', 'likes']);

  // Veri skoru: kayda ulaşmak için ne kadar bilgi olduğunu gösterir (0-100).
  let score = 0;
  if (phone) score += 30;
  if (email) score += 25;
  if (website) score += 20;
  if (rating !== null) score += Math.round(Math.min(rating, 5) * 3);
  if (reviews !== null) score += reviews >= 50 ? 10 : reviews >= 10 ? 6 : reviews > 0 ? 3 : 0;
  if (followers !== null) score += followers >= 10000 ? 15 : followers >= 1000 ? 10 : followers > 0 ? 5 : 0;
  if (handle || url) score += 10;

  return {
    id: pick(o, ['placeId', 'id', 'cid', 'postId', 'shortCode']) || url || `row-${index}`,
    source: '',
    name: name.slice(0, 140), handle: handle.slice(0, 60),
    category: pick(o, ['categoryName', 'businessCategoryName', 'category', 'categories', 'industries', 'industry', 'type', 'privacy']).slice(0, 80),
    text: text.slice(0, 220),
    phone, email, website, location: location.slice(0, 120), rating, reviews, followers, engagement, url,
    score: Math.min(score, 100),
  };
}
