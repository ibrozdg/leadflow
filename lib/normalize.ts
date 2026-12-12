export type Lead = {
  id: string;
  name: string;
  category: string;
  phone: string;
  email: string;
  website: string;
  location: string;
  rating: number | null;
  reviews: number | null;
  url: string;
  score: number;
};

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
const first = (v: unknown): string => (Array.isArray(v) ? str(v.find((x) => str(x))) : str(v));
const pick = (o: Record<string, any>, keys: string[]): string => {
  for (const k of keys) { const s = first(o[k]); if (s) return s; }
  return '';
};
const num = (v: unknown): number | null => { const n = typeof v === 'string' ? parseFloat(v) : typeof v === 'number' ? v : NaN; return Number.isFinite(n) ? n : null; };

/** Herhangi bir Actor çıktısını tablo satırına çevirir. Google Haritalar alanları önceliklidir, diğer Actor'lar için yaygın alan adlarına düşer. */
export function normalize(item: any, index: number): Lead {
  const o: Record<string, any> = item && typeof item === 'object' ? item : { value: item };
  const website = pick(o, ['website', 'domain', 'homepage', 'externalUrl']);
  const url = pick(o, ['url', 'link', 'profileUrl', 'placeUrl']);
  let name = pick(o, ['title', 'name', 'fullName', 'companyName', 'displayName', 'username']);
  if (!name) name = website || url || first(Object.values(o).filter((v) => typeof v === 'string')) || `Kayıt ${index + 1}`;
  const phone = pick(o, ['phone', 'phoneUnformatted', 'phones', 'phoneNumber', 'telephone']);
  const email = pick(o, ['email', 'emails', 'mail']);
  const location = pick(o, ['city', 'address', 'location', 'street', 'country']);
  const rating = num(o.totalScore ?? o.rating ?? o.stars);
  const reviews = num(o.reviewsCount ?? o.reviews ?? o.numberOfReviews);
  // Veri skoru: kayda ulaşmak için ne kadar bilgi olduğunu gösterir (0-100).
  let score = 0;
  if (phone) score += 30;
  if (email) score += 25;
  if (website) score += 20;
  if (rating !== null) score += Math.round(Math.min(rating, 5) * 3);
  if (reviews !== null) score += reviews >= 50 ? 10 : reviews >= 10 ? 6 : reviews > 0 ? 3 : 0;
  return {
    id: pick(o, ['placeId', 'id', 'cid']) || `row-${index}`,
    name: name.slice(0, 140),
    category: pick(o, ['categoryName', 'category', 'categories', 'type', 'jobTitle', 'industry']).slice(0, 80),
    phone, email, website, location: location.slice(0, 120), rating, reviews, url,
    score: Math.min(score, 100),
  };
}
