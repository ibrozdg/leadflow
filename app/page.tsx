'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Activity, ArrowDownToLine, ArrowRight, Check, ChevronDown, CircleAlert, Clock3, Database, ExternalLink, Filter, Flame, KeyRound, LayoutDashboard, LogOut, Play, RefreshCw, Search, ShieldCheck, Square, Users, Workflow, X, Zap } from 'lucide-react';
import { FLOWS, FlowId, IG_HASHTAG_USD_PER_RESULT, LIMITS, MAX_HASHTAGS, PLATFORMS, SOURCES, cleanHashtag, sourceName } from '@/lib/flows';
import type { Lead } from '@/lib/normalize';
import type { Video } from '@/lib/videos';
import VideoTable from './VideoTable';

type Run = { id: string; status: string; actorId: string; actorName?: string; startedAt: string | null; finishedAt: string | null; datasetId: string | null; costUsd: number | null; statusMessage?: string | null };
type Job = { id: string; label: string; run: Run; done: boolean; count: number; error?: string; kind?: 'viral' };
type Status = { connected: boolean; username?: string | null; plan?: string | null; reason?: string };

const ACTIVE = ['READY', 'RUNNING', 'ABORTING', 'TIMING-OUT'];
const PAGE_SIZE = 25;
const STEPS = [
  { title: 'Kaynaklar hazırlanıyor', sub: 'Actor’lar ve arama parametreleri', icon: Workflow },
  { title: 'Actor’lar çalışıyor', sub: 'Apify run’ları sürüyor', icon: Zap },
  { title: 'Dataset’ler okunuyor', sub: 'Sonuç kayıtları alınıyor', icon: Database },
  { title: 'Panel verisi hazır', sub: 'Kayıtlar tabloya dönüştürüldü', icon: Check },
];

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: init?.body ? { 'Content-Type': 'application/json' } : undefined });
  if (res.status === 401) { window.location.href = '/login'; throw new Error('Oturum süresi doldu.'); }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `İstek başarısız (${res.status})`);
  return json as T;
}

const fmtTime = (iso: string | null) => (iso ? new Date(iso).toLocaleString('tr-TR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
const fmtNum = (n: number) => (n >= 1e6 ? (n / 1e6).toLocaleString('tr-TR', { maximumFractionDigits: 1 }) + ' Mn' : n >= 1e4 ? Math.round(n / 1e3).toLocaleString('tr-TR') + ' B' : n.toLocaleString('tr-TR'));
const host = (u: string) => { try { return new URL(u.startsWith('http') ? u : 'https://' + u).hostname.replace(/^www\./, ''); } catch { return u; } };
const href = (u: string) => (u.startsWith('http') ? u : 'https://' + u);
const lines = (v: string) => v.split(/[\n,\s]+/).map((x) => x.trim()).filter(Boolean);
const statusTr: Record<string, string> = { READY: 'Sırada', RUNNING: 'Çalışıyor', SUCCEEDED: 'Tamamlandı', FAILED: 'Başarısız', ABORTED: 'Durduruldu', ABORTING: 'Durduruluyor', 'TIMED-OUT': 'Zaman aşımı', 'TIMING-OUT': 'Zaman aşımı' };

function toCsv(rows: Lead[]): string {
  const head = ['Kaynak', 'Ad', 'Hesap', 'Kategori', 'Metin', 'Telefon', 'E-posta', 'Web sitesi', 'Konum', 'Takipçi', 'Etkileşim', 'Puan', 'Yorum sayısı', 'Veri skoru', 'Bağlantı'];
  const esc = (v: unknown) => { const s = v == null ? '' : String(v); return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const out = rows.map((r) => [r.source, r.name, r.handle, r.category, r.text, r.phone, r.email, r.website, r.location, r.followers, r.engagement, r.rating, r.reviews, r.score, r.url].map(esc).join(';'));
  return '﻿' + [head.join(';'), ...out].join('\r\n');
}

export default function Home() {
  const [status, setStatus] = useState<Status | null>(null);
  const [flowId, setFlowId] = useState<FlowId>('coklu');
  const [picked, setPicked] = useState<Set<string>>(new Set(['maps']));
  const [query, setQuery] = useState('butik otel');
  const [hashtag, setHashtag] = useState('');
  const [hashtagEdited, setHashtagEdited] = useState(false);
  const [region, setRegion] = useState('Antalya, Türkiye');
  const [groupUrls, setGroupUrls] = useState('');
  const [pageUrls, setPageUrls] = useState('');
  const [limit, setLimit] = useState(25);
  const [enrich, setEnrich] = useState(false);
  const [actorId, setActorId] = useState('');
  const [inputJson, setInputJson] = useState('{\n  \n}');
  const [datasetIdInput, setDatasetIdInput] = useState('');
  const [viralTags, setViralTags] = useState('');
  const [viralType, setViralType] = useState<'reels' | 'posts'>('reels');
  const [viralLimit, setViralLimit] = useState(100);
  const [videos, setVideos] = useState<Video[]>([]);

  const [jobs, setJobs] = useState<Job[]>([]);
  const jobsRef = useRef<Job[]>([]);
  const ticking = useRef(false);
  const [starting, setStarting] = useState(false);
  const [loadingItems, setLoadingItems] = useState(false);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [datasetNote, setDatasetNote] = useState('');
  const [history, setHistory] = useState<Run[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [errors, setErrors] = useState<string[]>([]);

  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({ phone: false, website: false, email: false });
  const [sourceFilter, setSourceFilter] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const flow = FLOWS.find((f) => f.id === flowId)!;
  const chosen = SOURCES.filter((s) => picked.has(s.id));
  const needs = { keyword: chosen.some((s) => s.kind === 'keyword'), hashtag: chosen.some((s) => s.kind === 'hashtag'), region: chosen.some((s) => s.usesRegion), groups: picked.has('fb_group_posts'), pages: picked.has('fb_pages') };
  const tag = hashtagEdited ? hashtag : cleanHashtag(query);
  // Instagram hashtag'leri büyük/küçük harf ayırmaz; önce düz küçültme "Istanbul"un "ıstanbul" olmasını önler.
  const viralList = Array.from(new Set(lines(viralTags).map((t) => cleanHashtag(t.toLowerCase())).filter(Boolean)));
  const running = jobs.some((j) => !j.done);
  const addError = (m: string) => setErrors((e) => (e.includes(m) ? e : [...e, m]));

  const setJobList = useCallback((next: Job[]) => {
    jobsRef.current = next; setJobs(next);
    try { const open = next.filter((j) => !j.done).map((j) => ({ id: j.id, label: j.label, kind: j.kind })); open.length ? localStorage.setItem('lf_jobs', JSON.stringify(open)) : localStorage.removeItem('lf_jobs'); } catch { /* yoksay */ }
  }, []);
  const patchJob = useCallback((id: string, patch: Partial<Job>) => setJobList(jobsRef.current.map((j) => (j.id === id ? { ...j, ...patch } : j))), [setJobList]);

  const loadHistory = useCallback(async () => {
    try { const j = await api<{ runs: Run[]; total: number }>('/api/runs'); setHistory(j.runs); setHistoryTotal(j.total); } catch { /* bağlantı kartı zaten durumu gösterir */ }
  }, []);

  const fetchLeads = useCallback(async (datasetId: string, source: string) => {
    const j = await api<{ total: number; loaded: number; leads: Lead[] }>(`/api/items?datasetId=${encodeURIComponent(datasetId)}`);
    return { ...j, leads: j.leads.map((l) => ({ ...l, source, id: `${datasetId}:${l.id}` })) };
  }, []);

  // Süren run'ları tek döngüde izler; biten run'ın kayıtlarını tabloya ekler.
  const tick = useCallback(async () => {
    if (ticking.current) return;
    ticking.current = true;
    for (const job of jobsRef.current.filter((j) => !j.done)) {
      try {
        const { run } = await api<{ run: Run }>(`/api/runs/${job.id}`);
        if (ACTIVE.includes(run.status)) { patchJob(job.id, { run }); continue; }
        let count = 0;
        if (run.datasetId && job.kind === 'viral') {
          const res = await api<{ videos: Video[] }>(`/api/videos?datasetId=${encodeURIComponent(run.datasetId)}`);
          count = res.videos.length;
          setVideos(res.videos);
        } else if (run.datasetId) {
          const res = await fetchLeads(run.datasetId, job.label);
          count = res.leads.length;
          setLeads((prev) => [...prev.filter((l) => !l.id.startsWith(run.datasetId + ':')), ...res.leads]);
        }
        patchJob(job.id, { run, done: true, count });
        if (run.status !== 'SUCCEEDED') addError(`${job.label}: ${statusTr[run.status] || run.status}${run.statusMessage ? ' — ' + run.statusMessage : ''}`);
        loadHistory();
      } catch (e: any) { patchJob(job.id, { done: true, error: e.message }); addError(`${job.label}: ${e.message}`); }
    }
    ticking.current = false;
  }, [fetchLeads, loadHistory, patchJob]);

  useEffect(() => {
    api<Status>('/api/status').then((s) => { setStatus(s); if (s.connected) loadHistory(); }).catch(() => setStatus({ connected: false, reason: 'Durum alınamadı.' }));
    try { // sayfa yenilense de süren run'lar takip edilir
      const saved = JSON.parse(localStorage.getItem('lf_jobs') || '[]') as { id: string; label: string; kind?: 'viral' }[];
      if (saved.length) setJobList(saved.map((s) => ({ id: s.id, label: s.label, kind: s.kind, done: false, count: 0, run: { id: s.id, status: 'RUNNING', actorId: '', startedAt: null, finishedAt: null, datasetId: null, costUsd: null } })));
    } catch { /* yoksay */ }
    tick();
    const timer = setInterval(tick, 3000);
    return () => clearInterval(timer);
  }, [loadHistory, setJobList, tick]);

  function reset() { setErrors([]); setLeads([]); setVideos([]); setDatasetNote(''); setPage(1); setSelected(new Set()); setSourceFilter(''); }
  function togglePick(id: string) { setPicked((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; }); }

  async function start() {
    setErrors([]);
    if (flowId === 'dataset') {
      const id = datasetIdInput.trim();
      if (!id) { addError('Dataset ID gir.'); return; }
      reset(); setJobList([]); setLoadingItems(true);
      try { const r = await fetchLeads(id, 'Dataset'); setLeads(r.leads); setDatasetNote(r.total > r.loaded ? `Dataset’in ilk ${r.loaded.toLocaleString('tr-TR')} kaydı yüklendi (toplam ${r.total.toLocaleString('tr-TR')})` : `Dataset ${id}`); } catch (e: any) { addError(e.message); }
      setLoadingItems(false); return;
    }
    let bodies: Record<string, unknown>[];
    if (flowId === 'viral') {
      if (!viralList.length) { addError('En az bir hashtag gir.'); return; }
      if (viralList.length > MAX_HASHTAGS) { addError(`Tek seferde en fazla ${MAX_HASHTAGS} hashtag taranabilir.`); return; }
      bodies = [{ source: 'ig_hashtag', hashtags: viralList, contentType: viralType, limit: viralLimit }];
    } else if (flowId === 'ozel') {
      let input: unknown;
      try { input = JSON.parse(inputJson || '{}'); } catch { addError('Actor girdisi geçerli bir JSON değil.'); return; }
      bodies = [{ actorId, input }];
    } else {
      if (!chosen.length) { addError('En az bir kaynak seç.'); return; }
      bodies = chosen.map((s) => ({ source: s.id, query, hashtag: tag, region, limit, enrichContacts: enrich, urls: lines(s.id === 'fb_group_posts' ? groupUrls : s.id === 'fb_pages' ? pageUrls : '') }));
    }
    setStarting(true); reset();
    const results = await Promise.allSettled(bodies.map((b) => api<{ run: Run; label: string }>('/api/runs', { method: 'POST', body: JSON.stringify(b) })));
    const started: Job[] = [];
    results.forEach((r) => { if (r.status === 'fulfilled') started.push({ id: r.value.run.id, label: r.value.label, run: r.value.run, done: false, count: 0, kind: flowId === 'viral' ? 'viral' : undefined }); else addError(r.reason?.message || 'Başlatılamadı.'); });
    setJobList(started); setStarting(false);
  }

  async function abort() {
    await Promise.allSettled(jobsRef.current.filter((j) => !j.done).map((j) => api(`/api/runs/${j.id}`, { method: 'DELETE' })));
    tick();
  }

  function openRun(r: Run) {
    // Viral videolar akışı açıkken seçilen Instagram hashtag run'ı video tablosuna yüklenir.
    const viral = flowId === 'viral' && /instagram-hashtag/.test(r.actorName || '');
    reset(); setJobList([{ id: r.id, label: r.actorName || r.actorId, run: r, done: false, count: 0, kind: viral ? 'viral' : undefined }]); tick();
    document.getElementById(viral ? 'videos' : 'data')?.scrollIntoView({ behavior: 'smooth' });
  }

  async function logout() { await fetch('/api/logout', { method: 'POST' }); window.location.href = '/login'; }

  const sourcesInData = useMemo(() => Array.from(new Set(leads.map((l) => l.source))), [leads]);
  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('tr');
    return leads.filter((l) => (!sourceFilter || l.source === sourceFilter) && (!filters.phone || l.phone) && (!filters.website || l.website) && (!filters.email || l.email) && (!q || [l.name, l.handle, l.category, l.text, l.phone, l.email, l.website, l.location, l.source].join(' ').toLocaleLowerCase('tr').includes(q)));
  }, [leads, search, filters, sourceFilter]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const rows = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const activeFilters = Object.values(filters).filter(Boolean).length + (sourceFilter ? 1 : 0);
  const allOnPage = rows.length > 0 && rows.every((r) => selected.has(r.id));

  function toggle(id: string) { setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; }); }
  function toggleAll() { setSelected((s) => { const n = new Set(s); rows.forEach((r) => (allOnPage ? n.delete(r.id) : n.add(r.id))); return n; }); }

  function exportCsv() {
    const out = selected.size ? filtered.filter((l) => selected.has(l.id)) : filtered;
    if (!out.length) return;
    const url = URL.createObjectURL(new Blob([toCsv(out)], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = `leadflow-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    URL.revokeObjectURL(url);
  }

  // Toplam akış adımı: 0 hazırlık, 1 çalışıyor, 2 dataset okunuyor, 3 bitti
  const anyActive = jobs.some((j) => !j.done && ACTIVE.includes(j.run.status));
  const stepIndex = starting ? 0 : anyActive ? 1 : running || loadingItems ? 2 : jobs.length || leads.length || videos.length ? 3 : -1;
  const failed = jobs.length > 0 && !running && jobs.every((j) => j.error || j.run.status !== 'SUCCEEDED');
  const badge = running || starting ? ['activeRun', 'RUNNING'] : failed ? ['failRun', 'FAILED'] : stepIndex === 3 ? ['doneRun', 'COMPLETED'] : ['', 'IDLE'];
  const lastRun = history[0];
  const today = new Date().toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).toLocaleUpperCase('tr');
  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  const openViral = () => { setFlowId('viral'); setErrors([]); scrollTo('flow'); };
  const runLabel = flowId === 'dataset' ? null : flowId === 'viral' ? 'En iyi videoları bul' : flowId === 'ozel' ? 'Akışı çalıştır' : chosen.length > 1 ? `${chosen.length} kaynağı çalıştır` : 'Akışı çalıştır';

  return (
    <main className="shell">
      <aside className="sidebar">
        <div className="brand"><div className="brandIcon"><Workflow size={21} /></div><div><b>leadflow<span>.</span></b><small>APIFY WORKSPACE</small></div></div>
        <div className="workspace"><div className="workspaceAvatar">LF</div><div><b>{status?.username || 'Workspace'}</b><small>{status?.connected ? `Apify · ${status.plan || 'bağlı'}` : 'Apify bağlı değil'}</small></div></div>
        <div className="navLabel">WORKSPACE</div>
        <nav>
          <a className="navItem active" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}><LayoutDashboard size={17} /> Genel bakış</a>
          <a className="navItem" onClick={() => scrollTo('flow')}><Workflow size={17} /> Kaynaklar <span className="count">{SOURCES.length}</span></a>
          <a className="navItem" onClick={openViral}><Flame size={17} /> Viral videolar</a>
          <a className="navItem" onClick={() => scrollTo('data')}><Database size={17} /> Kayıtlar</a>
          <a className="navItem" onClick={() => scrollTo('history')}><Activity size={17} /> Çalıştırma geçmişi</a>
        </nav>
        <div className="navLabel second">YAPILANDIRMA</div>
        <nav><a className="navItem" onClick={() => scrollTo('connection')}><KeyRound size={17} /> Apify bağlantısı</a></nav>
        <div className="sidebarBottom"><a className="navItem" onClick={logout}><LogOut size={17} /> Çıkış yap</a></div>
      </aside>

      <section className="main">
        <header className="topbar">
          <div className="crumb">Workspace <span>/</span> <b>Genel bakış</b></div>
          <div className="topActions">
            <span className={`env ${status?.connected ? 'live' : ''}`}><i /> {status === null ? 'KONTROL EDİLİYOR' : status.connected ? 'CANLI' : 'BAĞLI DEĞİL'}</span>
            <button className="iconBtn" onClick={logout} title="Çıkış yap" aria-label="Çıkış yap"><LogOut size={17} /></button>
          </div>
        </header>

        <div className="content">
          <div className="heading"><div><div className="eyebrow">{today}</div><h1>Lead flow overview <span>✦</span></h1><p>Kaynakları seç, akışı çalıştır ve sonuç kayıtlarını tek panelde görüntüle.</p></div></div>

          {status && !status.connected && <div className="alert error"><CircleAlert size={15} /> Apify bağlı değil: {status.reason} Aşağıdaki “Apify bağlantısı” kartındaki adımları izle.</div>}

          <div className="stats">
            <div className="stat"><div className="statTop"><span>Yüklü kayıt</span><div className="statIcon purple"><Users size={17} /></div></div><strong>{(leads.length + videos.length).toLocaleString('tr-TR')}</strong><small>{videos.length ? `${videos.length.toLocaleString('tr-TR')} video` : sourcesInData.length ? `${sourcesInData.length} kaynaktan` : 'Henüz kayıt yüklenmedi'}</small></div>
            <div className="stat"><div className="statTop"><span>Toplam çalıştırma</span><div className="statIcon blue"><Workflow size={17} /></div></div><strong>{historyTotal.toLocaleString('tr-TR')}</strong><small>Apify hesabındaki tüm run’lar</small></div>
            <div className="stat"><div className="statTop"><span>Son çalıştırma</span><div className="statIcon orange"><Clock3 size={17} /></div></div><strong className="statSmall">{lastRun ? fmtTime(lastRun.startedAt) : '—'}</strong><small>{lastRun ? statusTr[lastRun.status] || lastRun.status : 'Kayıt yok'}</small></div>
            <div className="stat"><div className="statTop"><span>Apify durumu</span><div className="statIcon greenIcon"><Zap size={17} /></div></div><strong className="statSmall">{status === null ? '…' : status.connected ? 'Bağlı' : 'Bağlı değil'}</strong><small>{status?.connected ? status.username : 'APIFY_TOKEN bekleniyor'}</small></div>
          </div>

          <div className="grid">
            <div className="card flowCard" id="flow">
              <div className="cardHead"><div><h2><Workflow size={18} /> Lead flow</h2><p>Çalıştırmak istediğin akışı seç</p></div></div>
              <div className="flowSelect"><div className="flowGlyph"><Users size={20} /></div><div className="flowName"><b>{flow.title}</b><small>{flow.hint}</small></div>
                <select aria-label="Akış seç" value={flowId} onChange={(e) => { setFlowId(e.target.value as FlowId); setErrors([]); }}>{FLOWS.map((f) => <option key={f.id} value={f.id}>{f.label} — {f.title}</option>)}</select><ChevronDown size={16} /></div>

              {flowId === 'coklu' && <>
                <div className="sourceHead"><span>KAYNAKLAR · {chosen.length}/{SOURCES.length} seçili</span>
                  <span><button className="linkBtn" onClick={() => setPicked(new Set(SOURCES.map((s) => s.id)))}>Tümünü seç</button><button className="linkBtn" onClick={() => setPicked(new Set())}>Temizle</button></span></div>
                <div className="sources">{PLATFORMS.map((p) => <div className="sourceRow" key={p}><b>{p}</b><div>{SOURCES.filter((s) => s.platform === p).map((s) =>
                  <label key={s.id} className={`chip ${picked.has(s.id) ? 'on' : ''}`} title={`${s.actor} · ${s.returns}`}><input type="checkbox" checked={picked.has(s.id)} onChange={() => togglePick(s.id)} /> {s.label}{s.kind === 'url' ? ' (adres ister)' : s.kind === 'hashtag' ? ' #' : ''}</label>)}</div></div>)}</div>
                <div className="formGrid">
                  {needs.keyword && <label>Anahtar kelime<input value={query} placeholder="örn. butik otel" onChange={(e) => setQuery(e.target.value)} /></label>}
                  {needs.hashtag && <label>Hashtag<input value={tag ? '#' + tag : ''} placeholder="#butikotel" onChange={(e) => { setHashtagEdited(true); setHashtag(cleanHashtag(e.target.value)); }} /></label>}
                  {needs.region && <label>Bölge (Google Haritalar)<input value={region} placeholder="örn. Antalya, Türkiye" onChange={(e) => setRegion(e.target.value)} /></label>}
                  <label>Kaynak başına max. kayıt<select value={limit} onChange={(e) => setLimit(Number(e.target.value))}>{LIMITS.map((l) => <option key={l}>{l}</option>)}</select></label>
                  {needs.groups && <label className="wide">Facebook grup adresleri (her satıra bir adres, yalnızca herkese açık gruplar)<textarea rows={2} spellCheck={false} placeholder="https://www.facebook.com/groups/…" value={groupUrls} onChange={(e) => setGroupUrls(e.target.value)} /></label>}
                  {needs.pages && <label className="wide">Facebook sayfa adresleri (her satıra bir adres)<textarea rows={2} spellCheck={false} placeholder="https://www.facebook.com/sayfa-adi" value={pageUrls} onChange={(e) => setPageUrls(e.target.value)} /></label>}
                  {picked.has('maps') && <label className="check wide"><input type="checkbox" checked={enrich} onChange={(e) => setEnrich(e.target.checked)} /> Google Haritalar: web sitesinden e-posta ve sosyal medya hesaplarını da topla (kayıt başına ek ücret)</label>}
                </div>
              </>}

              {flowId === 'viral' && <div className="formGrid">
                <label className="wide">Hashtag’ler (boşluk, virgül veya satırla ayır · en fazla {MAX_HASHTAGS})<textarea rows={2} spellCheck={false} placeholder="#haartransplantatie #greffedecheveux" value={viralTags} onChange={(e) => setViralTags(e.target.value)} /></label>
                <label>İçerik türü<select value={viralType} onChange={(e) => setViralType(e.target.value as 'reels' | 'posts')}><option value="reels">Reels (videolar)</option><option value="posts">Gönderiler (video + görsel)</option></select></label>
                <label>Hashtag başına taranacak gönderi<select value={viralLimit} onChange={(e) => setViralLimit(Number(e.target.value))}>{LIMITS.map((l) => <option key={l}>{l}</option>)}</select></label>
                {viralList.length > 0 && <div className="wide tagPreview">{viralList.map((t) => <span className="chip on" key={t}>#{t}</span>)}</div>}
              </div>}

              {flowId === 'ozel' && <div className="formGrid">
                <label className="wide">Actor ID<input value={actorId} placeholder="kullanici/actor-adi" onChange={(e) => setActorId(e.target.value)} /></label>
                <label className="wide">Actor girdisi (JSON)<textarea rows={7} spellCheck={false} value={inputJson} onChange={(e) => setInputJson(e.target.value)} /></label>
              </div>}

              {flowId === 'dataset' && <div className="formGrid"><label className="wide">Dataset ID<input value={datasetIdInput} placeholder="örn. aBcD1234efGh5678" onChange={(e) => setDatasetIdInput(e.target.value)} /></label></div>}

              <div className="runBottom">
                <div className="runHint"><ShieldCheck size={15} /><span>{flowId === 'dataset' ? 'Yeni çalıştırma yapılmaz, ücret doğmaz' : flowId === 'viral' ? `Gerçek çalıştırma · ${viralList.length || 1} hashtag × en fazla ${viralLimit} gönderi · yaklaşık en fazla $${((viralList.length || 1) * viralLimit * IG_HASHTAG_USD_PER_RESULT).toFixed(2)}` : flowId === 'coklu' ? `Gerçek çalıştırma · ${chosen.length} kaynak × en fazla ${limit} kayıt Apify hesabından ücretlendirilir` : 'Gerçek çalıştırma · ücret Actor’ın fiyatlandırmasına göre'}</span></div>
                {running ? <button className="button secondary" onClick={abort}><Square size={13} fill="currentColor" /> Durdur</button>
                  : <button className="button primary" onClick={start} disabled={starting || loadingItems || !status?.connected || (flowId === 'coklu' && !chosen.length) || (flowId === 'viral' && !viralList.length)}>{starting ? <><span className="spinner" /> Başlatılıyor…</> : runLabel === null ? <><ArrowDownToLine size={15} /> Dataset’i yükle</> : <><Play size={15} fill="currentColor" /> {runLabel} <ArrowRight size={15} /></>}</button>}
              </div>
              {errors.length > 0 && <div className="alert error"><CircleAlert size={15} /> <span>{errors.map((e) => <span className="errLine" key={e}>{e}</span>)}</span><button className="alertClose" onClick={() => setErrors([])} aria-label="Kapat"><X size={13} /></button></div>}
            </div>

            <div className="card pipeline">
              <div className="cardHead"><div><h2><Activity size={18} /> Akış durumu</h2><p>Adım adım çalışma görünümü</p></div><span className={`runBadge ${badge[0]}`}>{badge[1]}</span></div>
              <div className="steps">{STEPS.map((s, i) => {
                const Icon = s.icon;
                const state = stepIndex === 3 && !failed ? 'complete' : i < stepIndex ? 'complete' : i === stepIndex ? (failed ? 'failed' : 'current') : 'waiting';
                return <div className={`step ${state}`} key={s.title}><div className="stepLine"><div className="stepIcon">{state === 'complete' ? <Check size={15} /> : <Icon size={15} />}</div>{i < STEPS.length - 1 && <div className="line" />}</div><div className="stepText"><b>{s.title}</b><small>{s.sub}</small></div><span className="stepState">{state === 'complete' ? 'Tamam' : state === 'current' ? 'İşleniyor' : state === 'failed' ? 'Durdu' : 'Bekliyor'}</span></div>;
              })}</div>
              <div className="jobList">
                {jobs.map((j) => { const ok = j.done && !j.error && j.run.status === 'SUCCEEDED'; return <div className="jobRow" key={j.id}>
                  <span className={`pulseDot ${!j.done ? 'on' : ok ? 'ok' : 'bad'}`} /><b>{j.label}</b>
                  <span>{j.error ? 'Hata' : !j.done ? statusTr[j.run.status] || j.run.status : `${statusTr[j.run.status] || j.run.status} · ${j.count.toLocaleString('tr-TR')} kayıt${j.run.costUsd != null ? ` · $${j.run.costUsd.toFixed(3)}` : ''}`}</span>
                  <a className="textLink" href={`https://console.apify.com/actors/runs/${j.id}`} target="_blank" rel="noreferrer" aria-label="Apify’da aç"><ExternalLink size={11} /></a></div>; })}
                {!jobs.length && <div className="pipelineFoot"><span><span className="pulseDot" /> Bir akış başlatıldığında çalışan kaynaklar burada listelenir</span></div>}
              </div>
            </div>
          </div>

          {(flowId === 'viral' || videos.length > 0) && <VideoTable videos={videos} busy={running && jobs.some((j) => j.kind === 'viral' && !j.done)} />}

          <div className="card dataCard" id="data">
            <div className="dataHead"><div><h2><Database size={18} /> Kayıtlar</h2><p>{datasetNote || (leads.length ? `${sourcesInData.length} kaynaktan birleştirilmiş kayıtlar` : 'Bir akış çalıştır veya geçmişten bir run seç')}</p></div>
              <div className="dataTools">
                <div className="search"><Search size={15} /><input placeholder="Kayıtlarda ara..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} /></div>
                <button className="button secondary compact" onClick={exportCsv} disabled={!filtered.length}><ArrowDownToLine size={15} /> {selected.size ? `Seçilenleri dışa aktar (${selected.size})` : 'CSV dışa aktar'}</button>
                <button className={`button secondary compact ${activeFilters ? 'on' : ''}`} onClick={() => setShowFilters(!showFilters)}><Filter size={15} /> Filtre{activeFilters ? ` (${activeFilters})` : ''}</button>
              </div>
            </div>
            {showFilters && <div className="filterBar">
              <label className="check">Kaynak <select value={sourceFilter} onChange={(e) => { setSourceFilter(e.target.value); setPage(1); }}><option value="">Tümü</option>{sourcesInData.map((s) => <option key={s}>{s}</option>)}</select></label>
              {([['phone', 'Telefonu olan'], ['website', 'Web sitesi olan'], ['email', 'E-postası olan']] as const).map(([k, label]) => <label key={k} className="check"><input type="checkbox" checked={filters[k]} onChange={(e) => { setFilters({ ...filters, [k]: e.target.checked }); setPage(1); }} /> {label}</label>)}
            </div>}
            <div className="tableWrap"><table>
              <thead><tr><th><input type="checkbox" aria-label="Sayfadakileri seç" checked={allOnPage} onChange={toggleAll} /></th><th>AD / HESAP</th><th>KAYNAK</th><th>KATEGORİ / İÇERİK</th><th>TELEFON</th><th>E-POSTA</th><th>WEB SİTESİ</th><th>KONUM</th><th>TAKİPÇİ / PUAN</th><th>VERİ SKORU</th></tr></thead>
              <tbody>
                {rows.map((r, i) => <tr key={r.id}>
                  <td><input type="checkbox" aria-label={r.name} checked={selected.has(r.id)} onChange={() => toggle(r.id)} /></td>
                  <td><div className="leadCell"><div className={`leadAvatar a${i % 4}`}>{r.name.slice(0, 2).toLocaleUpperCase('tr')}</div><div className="clip"><b>{r.url ? <a href={href(r.url)} target="_blank" rel="noreferrer">{r.name}</a> : r.name}</b>{r.handle && <small>@{r.handle}</small>}</div></div></td>
                  <td><span className="interest">{r.source}</span></td>
                  <td><div className="clip wideClip" title={r.text}>{r.category || r.text || '—'}</div></td>
                  <td>{r.phone ? <a href={`tel:${r.phone.replace(/[^\d+]/g, '')}`}>{r.phone}</a> : '—'}</td>
                  <td>{r.email ? <a href={`mailto:${r.email}`}>{r.email}</a> : '—'}</td>
                  <td>{r.website ? <a href={href(r.website)} target="_blank" rel="noreferrer">{host(r.website)}</a> : '—'}</td>
                  <td><div className="clip">{r.location || '—'}</div></td>
                  <td>{r.followers != null ? fmtNum(r.followers) : r.rating != null ? `★ ${r.rating.toLocaleString('tr-TR')}${r.reviews != null ? ` (${fmtNum(r.reviews)})` : ''}` : r.engagement != null ? `♥ ${fmtNum(r.engagement)}` : '—'}</td>
                  <td><div className="score"><b>{r.score}</b><div><i style={{ width: r.score + '%' }} /></div></div></td>
                </tr>)}
                {!rows.length && <tr><td colSpan={10} className="empty">{loadingItems ? 'Kayıtlar yükleniyor…' : running ? 'Run’lar sürüyor — biten her kaynağın kayıtları buraya eklenir.' : leads.length ? 'Aramana veya filtrene uyan kayıt yok.' : 'Henüz kayıt yok.'}</td></tr>}
              </tbody>
            </table></div>
            <div className="tableFoot"><span><b>{filtered.length.toLocaleString('tr-TR')}</b> kayıt gösteriliyor{filtered.length !== leads.length ? ` (toplam ${leads.length.toLocaleString('tr-TR')})` : ''}</span>
              <div className="pagination"><button disabled={current <= 1} onClick={() => setPage(current - 1)} aria-label="Önceki sayfa">‹</button><span>{current} / {pages}</span><button disabled={current >= pages} onClick={() => setPage(current + 1)} aria-label="Sonraki sayfa">›</button></div></div>
            <div className="demoDisclaimer"><ShieldCheck size={14} /> Kayıtlar herkese açık kaynaklardan gelir. Sosyal medya kayıtları gerçek kişilere ait olabilir: toplu mesaj veya pazarlama için kullanmadan önce KVKK, İYS (ticari ileti izni) ve ilgili platformun kullanım koşullarını kontrol et.</div>
          </div>

          <div className="bottomGrid">
            <div className="card connection" id="connection">
              <div className="cardHead"><div><h2><KeyRound size={18} /> Apify bağlantısı</h2><p>Token sunucuda durur, tarayıcıya hiç gönderilmez</p></div><span className={`runBadge ${status?.connected ? 'doneRun' : ''}`}>{status?.connected ? 'CONNECTED' : 'NOT CONNECTED'}</span></div>
              {status?.connected ? <div className="connectionNote"><ShieldCheck size={15} /> <span><b>{status.username}</b> hesabına bağlı{status.plan ? ` (${status.plan} planı)` : ''}. Token’ı değiştirmek için Vercel’deki <code>APIFY_TOKEN</code> değerini güncelleyip yeniden deploy et.</span></div>
                : <ol className="setup"><li>Apify Console → Settings → API &amp; Integrations bölümünden bir API token oluştur.</li><li>Vercel → Project → Settings → Environment Variables bölümüne <code>APIFY_TOKEN</code> adıyla ekle.</li><li>Projeyi yeniden deploy et ve bu sayfayı yenile.</li></ol>}
              <button className="button secondary" onClick={() => api<Status>('/api/status').then((s) => { setStatus(s); if (s.connected) loadHistory(); })}><RefreshCw size={15} /> Bağlantıyı test et</button>
            </div>

            <div className="card activity" id="history">
              <div className="cardHead"><div><h2><Clock3 size={18} /> Çalıştırma geçmişi</h2><p>Apify hesabındaki son run’lar · tıklayınca kayıtları yüklenir</p></div><button className="dots" onClick={loadHistory} title="Yenile" aria-label="Geçmişi yenile"><RefreshCw size={14} /></button></div>
              {history.map((h) => <div className="historyRow click" key={h.id} onClick={() => openRun(h)}>
                <div className={`historyIcon ${h.status === 'SUCCEEDED' ? '' : 'muted'}`}>{h.status === 'SUCCEEDED' ? <Check size={15} /> : ACTIVE.includes(h.status) ? <Activity size={15} /> : <CircleAlert size={15} />}</div>
                <div><b>{h.actorName || h.actorId}</b><small>{statusTr[h.status] || h.status}{h.costUsd != null ? ` · $${h.costUsd.toFixed(3)}` : ''}</small></div>
                <span className="historyTime">{fmtTime(h.startedAt)}</span>
              </div>)}
              {!history.length && <p className="emptyNote">{status?.connected ? 'Henüz çalıştırma yok.' : 'Apify bağlandığında burada görünür.'}</p>}
            </div>
          </div>
          <footer>LEADFLOW <span>·</span> APIFY WORKSPACE</footer>
        </div>
      </section>
    </main>
  );
}
