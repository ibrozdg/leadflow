'use client';
import { useMemo, useState } from 'react';
import { ArrowDown, ArrowDownToLine, ArrowUp, ExternalLink, Flame, Search } from 'lucide-react';
import type { Video } from '@/lib/videos';

type SortKey = 'plays' | 'likes' | 'comments' | 'shares' | 'engagement' | 'rate' | 'postedAt';
const COLS: { key: SortKey; label: string }[] = [
  { key: 'plays', label: 'İZLENME' }, { key: 'likes', label: 'BEĞENİ' }, { key: 'comments', label: 'YORUM' },
  { key: 'shares', label: 'PAYLAŞIM' }, { key: 'engagement', label: 'ETKİLEŞİM' }, { key: 'rate', label: 'ORAN' }, { key: 'postedAt', label: 'TARİH' },
];
const PAGE_SIZE = 25;
const fmt = (v: number | null) => (v == null ? '—' : v >= 1e6 ? (v / 1e6).toLocaleString('tr-TR', { maximumFractionDigits: 1 }) + ' Mn' : v >= 1e4 ? Math.round(v / 1e3).toLocaleString('tr-TR') + ' B' : v.toLocaleString('tr-TR'));
const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('tr-TR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
const val = (v: Video, k: SortKey): number => (k === 'postedAt' ? (v.postedAt ? Date.parse(v.postedAt) || -1 : -1) : v[k] ?? -1);

function toCsv(rows: Video[]): string {
  const head = ['Sıra', 'Hesap', 'Hesap adı', 'Hashtag', 'Tür', 'İzlenme', 'Beğeni', 'Yorum', 'Paylaşım', 'Etkileşim', 'Etkileşim oranı (%)', 'Süre (sn)', 'Tarih', 'Açıklama', 'Bağlantı'];
  const esc = (v: unknown) => { const s = v == null ? '' : String(v); return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const out = rows.map((r, i) => [i + 1, r.owner, r.ownerName, r.hashtag, r.kind, r.plays, r.likes, r.comments, r.shares, r.engagement, r.rate == null ? '' : String(r.rate).replace('.', ','), r.duration == null ? '' : Math.round(r.duration), r.postedAt ? r.postedAt.slice(0, 10) : '', r.caption, r.url].map(esc).join(';'));
  return '﻿' + [head.join(';'), ...out].join('\r\n');
}

/** Viral videolar akışının sonuç tablosu: sütun başlığına tıklayınca o ölçüye göre sıralar. */
export default function VideoTable({ videos, busy }: { videos: Video[]; busy: boolean }) {
  const [sort, setSort] = useState<SortKey>('plays');
  const [desc, setDesc] = useState(true);
  const [onlyVideo, setOnlyVideo] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const hasVideo = videos.some((v) => v.isVideo);
  const sorted = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('tr');
    const list = videos.filter((v) => (!onlyVideo || !hasVideo || v.isVideo) && (!q || [v.owner, v.ownerName, v.caption, v.hashtag].join(' ').toLocaleLowerCase('tr').includes(q)));
    return list.sort((a, b) => (desc ? val(b, sort) - val(a, sort) : val(a, sort) - val(b, sort)));
  }, [videos, sort, desc, onlyVideo, hasVideo, search]);
  const pages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const rows = sorted.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  function sortBy(k: SortKey) { if (k === sort) setDesc(!desc); else { setSort(k); setDesc(true); } setPage(1); }
  function exportCsv() {
    if (!sorted.length) return;
    const url = URL.createObjectURL(new Blob([toCsv(sorted)], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = `viral-videolar-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="card dataCard" id="videos">
      <div className="dataHead"><div><h2><Flame size={18} /> Viral videolar</h2><p>{videos.length ? `Taranan ${videos.length.toLocaleString('tr-TR')} gönderi arasında sıralama · sütun başlığına tıklayarak ölçüyü değiştir` : 'Hashtag ver ve akışı çalıştır; en çok etkileşim alan videolar burada sıralanır'}</p></div>
        <div className="dataTools">
          <div className="search"><Search size={15} /><input placeholder="Hesap veya açıklamada ara..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} /></div>
          <label className="check"><input type="checkbox" checked={onlyVideo} onChange={(e) => { setOnlyVideo(e.target.checked); setPage(1); }} /> Yalnızca videolar</label>
          <button className="button secondary compact" onClick={exportCsv} disabled={!sorted.length}><ArrowDownToLine size={15} /> Excel’e aktar (CSV)</button>
        </div>
      </div>
      <div className="tableWrap"><table>
        <thead><tr><th>#</th><th>HESAP</th><th>AÇIKLAMA</th><th>HASHTAG</th><th>TÜR</th>
          {COLS.map((c) => <th key={c.key} aria-sort={sort === c.key ? (desc ? 'descending' : 'ascending') : 'none'}><button className={`sortBtn ${sort === c.key ? 'on' : ''}`} onClick={() => sortBy(c.key)}>{c.label}{sort === c.key && (desc ? <ArrowDown size={11} /> : <ArrowUp size={11} />)}</button></th>)}
          <th>AÇ</th></tr></thead>
        <tbody>
          {rows.map((r, i) => <tr key={r.id}>
            <td className="rank">{(current - 1) * PAGE_SIZE + i + 1}</td>
            <td><div className="clip"><b>{r.owner ? <a href={`https://www.instagram.com/${r.owner}/`} target="_blank" rel="noreferrer">@{r.owner}</a> : '—'}</b>{r.ownerName && <small className="sub">{r.ownerName}</small>}</div></td>
            <td><div className="clip wideClip" title={r.caption}>{r.caption || '—'}</div></td>
            <td><span className="interest">{r.hashtag ? '#' + r.hashtag : '—'}</span></td>
            <td>{r.kind}{r.duration != null ? ` · ${Math.round(r.duration)} sn` : ''}</td>
            <td><b>{fmt(r.plays)}</b></td><td>{fmt(r.likes)}</td><td>{fmt(r.comments)}</td><td>{fmt(r.shares)}</td><td>{fmt(r.engagement)}</td>
            <td>{r.rate == null ? '—' : '%' + r.rate.toLocaleString('tr-TR')}</td>
            <td>{fmtDate(r.postedAt)}</td>
            <td><a className="textLink" href={r.url} target="_blank" rel="noreferrer" aria-label="Instagram’da aç"><ExternalLink size={13} /></a></td>
          </tr>)}
          {!rows.length && <tr><td colSpan={13} className="empty">{busy ? 'Hashtag taranıyor — bitince videolar burada sıralanır.' : videos.length ? 'Aramana uyan video yok.' : 'Henüz video yok.'}</td></tr>}
        </tbody>
      </table></div>
      <div className="tableFoot"><span><b>{sorted.length.toLocaleString('tr-TR')}</b> gönderi · etkileşim = beğeni + yorum + paylaşım, oran = etkileşim ÷ izlenme</span>
        <div className="pagination"><button disabled={current <= 1} onClick={() => setPage(current - 1)} aria-label="Önceki sayfa">‹</button><span>{current} / {pages}</span><button disabled={current >= pages} onClick={() => setPage(current + 1)} aria-label="Sonraki sayfa">›</button></div></div>
    </div>
  );
}
