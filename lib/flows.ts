// Kaynak ve akış tanımları — hem istemci hem sunucu tarafından kullanılır (gizli bilgi içermez).
export type FlowId = 'coklu' | 'viral' | 'ozel' | 'dataset';
export type SourceKind = 'keyword' | 'hashtag' | 'url';

export type Source = {
  id: string;
  platform: string;
  label: string;
  kind: SourceKind;
  actor: string;
  returns: string;
  usesRegion?: boolean;
  urlHint?: string;
};

// Her kaynak bir Apify Actor'ına karşılık gelir. Actor adları Apify Store'dan doğrulanmıştır (Aralık 2026).
export const SOURCES: Source[] = [
  { id: 'maps', platform: 'Google Haritalar', label: 'İşletmeler', kind: 'keyword', actor: 'compass/crawler-google-places', returns: 'ad, telefon, web sitesi, adres, puan', usesRegion: true },
  { id: 'youtube', platform: 'YouTube', label: 'Video ve kanal araması', kind: 'keyword', actor: 'streamers/youtube-scraper', returns: 'video, kanal, abone, izlenme' },
  { id: 'ig_profile', platform: 'Instagram', label: 'Hesap araması', kind: 'keyword', actor: 'apify/instagram-scraper', returns: 'hesap, biyografi, takipçi, web sitesi' },
  { id: 'ig_hashtag', platform: 'Instagram', label: 'Hashtag gönderileri', kind: 'hashtag', actor: 'apify/instagram-hashtag-scraper', returns: 'gönderi, hesap, beğeni' },
  { id: 'tt_search', platform: 'TikTok', label: 'Video araması', kind: 'keyword', actor: 'clockworks/tiktok-scraper', returns: 'video, hesap, takipçi, izlenme' },
  { id: 'tt_hashtag', platform: 'TikTok', label: 'Hashtag videoları', kind: 'hashtag', actor: 'clockworks/tiktok-scraper', returns: 'video, hesap, takipçi, izlenme' },
  { id: 'x_search', platform: 'X (Twitter)', label: 'Gönderi araması', kind: 'keyword', actor: 'apidojo/tweet-scraper', returns: 'gönderi, hesap, takipçi' },
  { id: 'x_hashtag', platform: 'X (Twitter)', label: 'Hashtag gönderileri', kind: 'hashtag', actor: 'apidojo/tweet-scraper', returns: 'gönderi, hesap, takipçi' },
  { id: 'fb_groups', platform: 'Facebook', label: 'Grup araması', kind: 'keyword', actor: 'datahamster/facebook-groups-search', returns: 'grup adı, üye sayısı, açıklama' },
  { id: 'fb_group_posts', platform: 'Facebook', label: 'Grup gönderileri', kind: 'url', actor: 'apify/facebook-groups-scraper', returns: 'herkese açık grubun gönderileri', urlHint: 'facebook.com/groups/…' },
  { id: 'fb_pages', platform: 'Facebook', label: 'Sayfa bilgileri', kind: 'url', actor: 'apify/facebook-pages-scraper', returns: 'e-posta, telefon, web sitesi, takipçi', urlHint: 'facebook.com/sayfa-adi' },
  { id: 'li_company', platform: 'LinkedIn', label: 'Şirket araması', kind: 'keyword', actor: 'harvestapi/linkedin-company-search', returns: 'şirket, web sitesi, sektör, çalışan sayısı' },
];

export const PLATFORMS = Array.from(new Set(SOURCES.map((s) => s.platform)));
export const sourceById = (id: string) => SOURCES.find((s) => s.id === id);
export const sourceName = (s: Source) => `${s.platform} · ${s.label}`;

export const FLOWS: { id: FlowId; label: string; title: string; hint: string }[] = [
  { id: 'coklu', label: 'Çoklu kaynak', title: 'Multi-Source Collector', hint: 'Aynı aramayı seçtiğin tüm platformlarda aynı anda çalıştır' },
  { id: 'viral', label: 'Viral videolar', title: 'Hashtag Top Videos', hint: 'Hashtag ver; en çok izlenen, beğenilen ve yorum alan Instagram videolarını sırala' },
  { id: 'ozel', label: 'Özel', title: 'Custom Data Flow', hint: 'Kendi seçtiğin herhangi bir Apify Actor’ı, kendi JSON girdinle' },
  { id: 'dataset', label: 'Dataset içe aktar', title: 'Lead Dataset Import', hint: 'Apify’da zaten var olan bir dataset’i panele yükle (yeni çalıştırma yapmaz, ücret doğmaz)' },
];

export const LIMITS = [25, 50, 100, 250, 500];
export const MAX_LIMIT = 500;
export const MAX_URLS = 20;
export const MAX_HASHTAGS = 5;
// apify/instagram-hashtag-scraper sonuç başına ücreti (Bronze, Aralık 2026) — yalnızca paneldeki tahmini maliyet için.
export const IG_HASHTAG_USD_PER_RESULT = 0.0023;

export type StartBody = {
  source?: string;      // SOURCES içinden bir kimlik
  query?: string;
  hashtag?: string;
  hashtags?: string[];  // Viral videolar: tek çalıştırmada birden çok hashtag
  contentType?: 'reels' | 'posts';
  urls?: string[];
  region?: string;
  limit?: number;
  enrichContacts?: boolean;
  actorId?: string;     // source yoksa: özel Actor
  input?: unknown;
};

const ACTOR_RE = /^[A-Za-z0-9][\w.-]*[\/~][\w.-]+$|^[A-Za-z0-9]{17}$/;
export const ID_RE = /^[A-Za-z0-9]{8,40}$/;

/** "#Antalya Otel" → "antalyaotel" */
export function cleanHashtag(v: string): string {
  return (v || '').replace(/[#\s]/g, '').replace(/[^\p{L}\p{N}_]/gu, '').toLocaleLowerCase('tr').slice(0, 80);
}

function cleanUrls(urls: unknown, mustContain: string): string[] {
  const out: string[] = [];
  for (const raw of Array.isArray(urls) ? urls : []) {
    if (typeof raw !== 'string' || !raw.trim()) continue;
    try {
      const u = new URL(raw.trim().startsWith('http') ? raw.trim() : 'https://' + raw.trim());
      if (u.protocol === 'https:' && (u.hostname === mustContain || u.hostname.endsWith('.' + mustContain))) out.push(u.toString());
    } catch { /* geçersiz adres atlanır */ }
  }
  return Array.from(new Set(out)).slice(0, MAX_URLS);
}

type Built = { actorId: string; input: Record<string, unknown>; label: string } | { error: string };

/** Panel formunu Apify çağrısına çevirir. Hata varsa { error } döner. */
export function buildRun(body: StartBody): Built {
  const limit = Math.min(Math.max(Math.floor(Number(body.limit)) || 25, 1), MAX_LIMIT);

  if (!body.source) {
    const actorId = (body.actorId || '').trim();
    if (!ACTOR_RE.test(actorId)) return { error: 'Geçerli bir Actor ID gir (örn. kullanici/actor-adi).' };
    const input = body.input ?? {};
    if (typeof input !== 'object' || Array.isArray(input) || input === null) return { error: 'Actor girdisi bir JSON nesnesi olmalı.' };
    return { actorId, input: input as Record<string, unknown>, label: actorId };
  }

  const s = sourceById(body.source);
  if (!s) return { error: 'Bilinmeyen kaynak.' };
  const label = sourceName(s);
  const query = (body.query || '').trim().slice(0, 200);
  const tags = Array.from(new Set([...(Array.isArray(body.hashtags) ? body.hashtags : []), body.hashtag].map((h) => cleanHashtag(typeof h === 'string' ? h : '')).filter(Boolean))).slice(0, MAX_HASHTAGS);
  const tag = tags[0] || '';
  if (s.kind === 'keyword' && !query) return { error: `${label}: anahtar kelime boş olamaz.` };
  if (s.kind === 'hashtag' && !tag) return { error: `${label}: hashtag boş olamaz.` };
  const done = (input: Record<string, unknown>): Built => ({ actorId: s.actor, input, label });

  switch (s.id) {
    case 'maps': {
      const region = (body.region || '').trim().slice(0, 120);
      if (!region) return { error: `${label}: bölge boş olamaz.` };
      return done({
        searchStringsArray: [query], locationQuery: region, maxCrawledPlacesPerSearch: limit, language: 'tr',
        scrapeContacts: !!body.enrichContacts,
        // Kişisel veri üreten eklentiler bilinçli olarak kapalı:
        maxReviews: 0, maxImages: 0, maximumLeadsEnrichmentRecords: 0, scrapeReviewsPersonalData: false,
      });
    }
    case 'youtube': return done({ searchQueries: [query], maxResults: limit, maxResultsShorts: 0, maxResultStreams: 0 });
    case 'ig_profile': return done({ search: query, searchType: 'user', searchLimit: Math.min(limit, 250), resultsType: 'details', resultsLimit: 1 });
    case 'ig_hashtag': {
      const input = { hashtags: tags, resultsType: body.contentType === 'reels' ? 'reels' : 'posts', resultsLimit: limit };
      return body.contentType ? { actorId: s.actor, input, label: `Instagram · ${tags.map((t) => '#' + t).join(' ')}` } : done(input);
    }
    case 'tt_search': return done({ searchQueries: [query], resultsPerPage: limit });
    case 'tt_hashtag': return done({ hashtags: [tag], resultsPerPage: limit });
    case 'x_search': return done({ searchTerms: [query], maxItems: limit });
    case 'x_hashtag': return done({ searchTerms: ['#' + tag], maxItems: limit });
    case 'fb_groups': return done({ queries: [query], resultsPerQuery: limit, maxItems: limit });
    case 'li_company': return done({ searchQuery: query, maxItems: limit });
    case 'fb_group_posts': {
      const urls = cleanUrls(body.urls, 'facebook.com').filter((u) => u.includes('/groups/'));
      if (!urls.length) return { error: `${label}: en az bir Facebook grup adresi gir (facebook.com/groups/…).` };
      return done({ startUrls: urls.map((url) => ({ url })), resultsLimit: limit });
    }
    case 'fb_pages': {
      const urls = cleanUrls(body.urls, 'facebook.com').filter((u) => !u.includes('/groups/'));
      if (!urls.length) return { error: `${label}: en az bir Facebook sayfa adresi gir.` };
      return done({ startUrls: urls.map((url) => ({ url })) });
    }
  }
  return { error: 'Bilinmeyen kaynak.' };
}
