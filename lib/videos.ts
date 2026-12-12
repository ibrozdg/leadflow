// Instagram hashtag Actor çıktısını "video" satırına çevirir (Viral videolar akışı).
export type Video = {
  id: string;
  url: string;
  hashtag: string;         // hangi hashtag aramasından geldiği
  owner: string;
  ownerName: string;
  caption: string;
  kind: 'Reel' | 'Video' | 'Görsel' | 'Albüm';
  isVideo: boolean;
  plays: number | null;
  likes: number | null;    // hesap beğeni sayısını gizlediyse null
  comments: number | null;
  shares: number | null;
  engagement: number;      // beğeni + yorum + paylaşım
  rate: number | null;     // etkileşim / izlenme (%)
  duration: number | null; // saniye
  postedAt: string | null;
};

const n = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
const s = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

export function toVideo(o: any): Video | null {
  if (!o || typeof o !== 'object' || o.error) return null;
  const shortCode = s(o.shortCode);
  const url = s(o.url) || (shortCode ? `https://www.instagram.com/p/${shortCode}/` : '');
  if (!url) return null;
  const plays = n(o.videoPlayCount) ?? n(o.igPlayCount) ?? n(o.videoViewCount);
  const isVideo = o.type === 'Video' || o.productType === 'clips' || plays !== null || !!o.videoUrl;
  const likes = n(o.likesCount), comments = n(o.commentsCount), shares = n(o.sharesCount);
  const engagement = (likes ?? 0) + (comments ?? 0) + (shares ?? 0);
  return {
    id: s(o.id) || shortCode || url,
    url,
    hashtag: s(o.searchTerm).replace(/^#/, ''),
    owner: s(o.ownerUsername),
    ownerName: s(o.ownerFullName),
    caption: s(o.caption).replace(/\s+/g, ' ').slice(0, 300),
    kind: o.productType === 'clips' ? 'Reel' : isVideo ? 'Video' : o.type === 'Sidecar' ? 'Albüm' : 'Görsel',
    isVideo,
    plays, likes, comments, shares, engagement,
    rate: plays ? Math.round((engagement / plays) * 1000) / 10 : null,
    duration: n(o.videoDuration),
    postedAt: s(o.timestamp) || null,
  };
}

/** Aynı gönderi birden çok hashtag'de çıkarsa tek satırda birleştirir. */
export function toVideos(items: unknown[]): Video[] {
  const map = new Map<string, Video>();
  for (const item of items) {
    const v = toVideo(item);
    if (!v) continue;
    const hit = map.get(v.id);
    if (!hit) map.set(v.id, v);
    else if (v.hashtag && !hit.hashtag.split(', ').includes(v.hashtag)) hit.hashtag = hit.hashtag ? `${hit.hashtag}, ${v.hashtag}` : v.hashtag;
  }
  return Array.from(map.values());
}
