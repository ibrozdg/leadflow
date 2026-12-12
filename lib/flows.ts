// Akış tanımları — hem istemci hem sunucu tarafından kullanılır (gizli bilgi içermez).
export type FlowId = 'bireysel' | 'sirket' | 'sektor' | 'ozel' | 'dataset';

export const GOOGLE_MAPS_ACTOR = 'compass/crawler-google-places';

export type Flow = {
  id: FlowId;
  label: string;
  title: string;
  hint: string;
  queryLabel: string;
  queryPlaceholder: string;
  defaultQuery: string;
};

export const FLOWS: Flow[] = [
  {
    id: 'bireysel',
    label: 'Bireysel',
    title: 'Bireysel Uzman Collector',
    hint: 'Google Haritalar’da kendi adına kayıtlı serbest meslek sahipleri (danışman, avukat, koç, diyetisyen…)',
    queryLabel: 'Meslek / uzmanlık',
    queryPlaceholder: 'örn. emlak danışmanı',
    defaultQuery: 'emlak danışmanı',
  },
  {
    id: 'sirket',
    label: 'Şirket',
    title: 'Company Data Collector',
    hint: 'Google Haritalar’daki işletmeler: ad, telefon, web sitesi, adres, puan',
    queryLabel: 'Şirket araması',
    queryPlaceholder: 'örn. yazılım şirketi',
    defaultQuery: 'yazılım şirketi',
  },
  {
    id: 'sektor',
    label: 'Sektör',
    title: 'Sector Dataset Collector',
    hint: 'Bir sektörün seçilen bölgedeki tüm işletmeleri',
    queryLabel: 'Sektör',
    queryPlaceholder: 'örn. otel',
    defaultQuery: 'otel',
  },
  {
    id: 'ozel',
    label: 'Özel',
    title: 'Custom Data Flow',
    hint: 'Kendi seçtiğin herhangi bir Apify Actor’ı, kendi JSON girdinle',
    queryLabel: 'Actor ID',
    queryPlaceholder: 'kullanici/actor-adi',
    defaultQuery: '',
  },
  {
    id: 'dataset',
    label: 'Dataset içe aktar',
    title: 'Lead Dataset Import',
    hint: 'Apify’da zaten var olan bir dataset’i panele yükle (yeni çalıştırma yapmaz, ücret doğmaz)',
    queryLabel: 'Dataset ID',
    queryPlaceholder: 'örn. aBcD1234efGh5678',
    defaultQuery: '',
  },
];

export const SECTORS = ['otel', 'restoran', 'güzellik salonu', 'diş kliniği', 'emlak ofisi', 'özel okul', 'spor salonu', 'avukatlık bürosu', 'oto galeri', 'mobilya mağazası'];
export const LIMITS = [25, 50, 100, 250, 500];
export const MAX_LIMIT = 500;

export type StartBody = {
  flow: FlowId;
  query?: string;
  region?: string;
  limit?: number;
  enrichContacts?: boolean;
  actorId?: string;
  input?: unknown;
};

const ACTOR_RE = /^[A-Za-z0-9][\w.-]*[\/~][\w.-]+$|^[A-Za-z0-9]{17}$/;
export const ID_RE = /^[A-Za-z0-9]{8,40}$/;

/** Panel formunu Apify çağrısına çevirir. Hata varsa { error } döner. */
export function buildRun(body: StartBody): { actorId: string; input: Record<string, unknown> } | { error: string } {
  const limit = Math.min(Math.max(Number(body.limit) || 25, 1), MAX_LIMIT);
  if (body.flow === 'ozel') {
    const actorId = (body.actorId || '').trim();
    if (!ACTOR_RE.test(actorId)) return { error: 'Geçerli bir Actor ID gir (örn. kullanici/actor-adi).' };
    const input = body.input ?? {};
    if (typeof input !== 'object' || Array.isArray(input) || input === null) return { error: 'Actor girdisi bir JSON nesnesi olmalı.' };
    return { actorId, input: input as Record<string, unknown> };
  }
  if (body.flow === 'bireysel' || body.flow === 'sirket' || body.flow === 'sektor') {
    const query = (body.query || '').trim().slice(0, 200);
    const region = (body.region || '').trim().slice(0, 120);
    if (!query) return { error: 'Arama sorgusu boş olamaz.' };
    if (!region) return { error: 'Bölge boş olamaz.' };
    return {
      actorId: GOOGLE_MAPS_ACTOR,
      input: {
        searchStringsArray: [query],
        locationQuery: region,
        maxCrawledPlacesPerSearch: limit,
        language: 'tr',
        skipClosedPlaces: false,
        scrapeContacts: !!body.enrichContacts,
        // Kişisel veri üreten eklentiler bilinçli olarak kapalı:
        maxReviews: 0,
        maxImages: 0,
        maximumLeadsEnrichmentRecords: 0,
        scrapeReviewsPersonalData: false,
      },
    };
  }
  return { error: 'Bilinmeyen akış.' };
}
