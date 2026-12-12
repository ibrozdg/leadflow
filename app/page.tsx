'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Activity, ArrowDownToLine, ArrowRight, Check, ChevronDown, CircleAlert, Clock3, Database, ExternalLink, Filter, KeyRound, LayoutDashboard, LogOut, Play, RefreshCw, Search, ShieldCheck, Square, Users, Workflow, X, Zap } from 'lucide-react';
import { FLOWS, FlowId, LIMITS, SECTORS } from '@/lib/flows';
import type { Lead } from '@/lib/normalize';

type Run = { id: string; status: string; actorId: string; actorName?: string; startedAt: string | null; finishedAt: string | null; datasetId: string | null; costUsd: number | null; statusMessage?: string | null };
type Status = { connected: boolean; username?: string | null; plan?: string | null; reason?: string };

const ACTIVE = ['READY', 'RUNNING', 'ABORTING', 'TIMING-OUT'];
const PAGE_SIZE = 25;
const STEPS = [
  { title: 'Kaynak hazırlanıyor', sub: 'Actor ve arama parametreleri', icon: Workflow },
  { title: 'Actor çalıştırılıyor', sub: 'Apify run sürüyor', icon: Zap },
  { title: 'Dataset okunuyor', sub: 'Sonuç kayıtları alınıyor', icon: Database },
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
const host = (u: string) => { try { return new URL(u.startsWith('http') ? u : 'https://' + u).hostname.replace(/^www\./, ''); } catch { return u; } };
const href = (u: string) => (u.startsWith('http') ? u : 'https://' + u);
const statusTr: Record<string, string> = { READY: 'Sırada', RUNNING: 'Çalışıyor', SUCCEEDED: 'Tamamlandı', FAILED: 'Başarısız', ABORTED: 'Durduruldu', ABORTING: 'Durduruluyor', 'TIMED-OUT': 'Zaman aşımı', 'TIMING-OUT': 'Zaman aşımı' };

function toCsv(rows: Lead[]): string {
  const head = ['Ad', 'Kategori', 'Telefon', 'E-posta', 'Web sitesi', 'Konum', 'Puan', 'Yorum sayısı', 'Veri skoru', 'Bağlantı'];
  const esc = (v: unknown) => { const s = v == null ? '' : String(v); return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const lines = rows.map((r) => [r.name, r.category, r.phone, r.email, r.website, r.location, r.rating, r.reviews, r.score, r.url].map(esc).join(';'));
  return '﻿' + [head.join(';'), ...lines].join('\r\n');
}

export default function Home() {
  const [status, setStatus] = useState<Status | null>(null);
  const [flowId, setFlowId] = useState<FlowId>('sirket');
  const [query, setQuery] = useState('yazılım şirketi');
  const [region, setRegion] = useState('Antalya, Türkiye');
  const [limit, setLimit] = useState(25);
  const [enrich, setEnrich] = useState(false);
  const [actorId, setActorId] = useState('');
  const [inputJson, setInputJson] = useState('{\n  \n}');
  const [datasetIdInput, setDatasetIdInput] = useState('');

  const [run, setRun] = useState<Run | null>(null);
  const [starting, setStarting] = useState(false);
  const [loadingItems, setLoadingItems] = useState(false);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [dataset, setDataset] = useState<{ id: string; total: number; loaded: number } | null>(null);
  const [history, setHistory] = useState<Run[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({ phone: false, website: false, email: false });
  const [showFilters, setShowFilters] = useState(false);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const poll = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flow = FLOWS.find((f) => f.id === flowId)!;
  const isMaps = flowId === 'bireysel' || flowId === 'sirket' || flowId === 'sektor';
  const running = !!run && ACTIVE.includes(run.status);

  const loadHistory = useCallback(async () => {
    try { const j = await api<{ runs: Run[]; total: number }>('/api/runs'); setHistory(j.runs); setHistoryTotal(j.total); } catch { /* bağlantı kartı zaten durumu gösterir */ }
  }, []);

  const loadItems = useCallback(async (datasetId: string) => {
    setLoadingItems(true); setError('');
    try {
      const j = await api<{ datasetId: string; total: number; loaded: number; leads: Lead[] }>(`/api/items?datasetId=${encodeURIComponent(datasetId)}`);
      setLeads(j.leads); setDataset({ id: j.datasetId, total: j.total, loaded: j.loaded }); setPage(1); setSelected(new Set());
    } catch (e: any) { setError(e.message); }
    setLoadingItems(false);
  }, []);

  const watch = useCallback((id: string) => {
    if (poll.current) clearTimeout(poll.current);
    const tick = async () => {
      try {
        const { run: r } = await api<{ run: Run }>(`/api/runs/${id}`);
        setRun(r);
        if (ACTIVE.includes(r.status)) { poll.current = setTimeout(tick, 3000); return; }
        try { localStorage.removeItem('lf_run'); } catch { /* yoksay */ }
        if (r.datasetId) await loadItems(r.datasetId);
        if (r.status !== 'SUCCEEDED') setError(`Run ${statusTr[r.status] || r.status}${r.statusMessage ? ': ' + r.statusMessage : ''}. O ana kadar toplanan kayıtlar gösteriliyor.`);
        loadHistory();
      } catch (e: any) { setError(e.message); }
    };
    tick();
  }, [loadItems, loadHistory]);

  useEffect(() => {
    api<Status>('/api/status').then((s) => { setStatus(s); if (s.connected) loadHistory(); }).catch(() => setStatus({ connected: false, reason: 'Durum alınamadı.' }));
    let saved: string | null = null;
    try { saved = localStorage.getItem('lf_run'); } catch { /* yoksay */ }
    if (saved) watch(saved); // sayfa yenilense de süren run takip edilir
    return () => { if (poll.current) clearTimeout(poll.current); };
  }, [loadHistory, watch]);

  function pickFlow(id: FlowId) {
    setFlowId(id); setError('');
    const f = FLOWS.find((x) => x.id === id)!;
    if (id === 'bireysel' || id === 'sirket' || id === 'sektor') setQuery(f.defaultQuery);
  }

  async function start() {
    setError('');
    if (flowId === 'dataset') {
      const id = datasetIdInput.trim();
      if (!id) { setError('Dataset ID gir.'); return; }
      setRun(null); await loadItems(id); return;
    }
    let input: unknown;
    if (flowId === 'ozel') {
      try { input = JSON.parse(inputJson || '{}'); } catch { setError('Actor girdisi geçerli bir JSON değil.'); return; }
    }
    setStarting(true); setLeads([]); setDataset(null);
    try {
      const { run: r } = await api<{ run: Run }>('/api/runs', { method: 'POST', body: JSON.stringify({ flow: flowId, query, region, limit, enrichContacts: enrich, actorId, input }) });
      setRun(r);
      try { localStorage.setItem('lf_run', r.id); } catch { /* yoksay */ }
      watch(r.id);
    } catch (e: any) { setError(e.message); }
    setStarting(false);
  }

  async function abort() {
    if (!run) return;
    try { await api(`/api/runs/${run.id}`, { method: 'DELETE' }); } catch (e: any) { setError(e.message); }
  }

  function openRun(r: Run) {
    setError(''); setRun(r);
    if (ACTIVE.includes(r.status)) watch(r.id); else if (r.datasetId) loadItems(r.datasetId);
    document.getElementById('data')?.scrollIntoView({ behavior: 'smooth' });
  }

  async function logout() { await fetch('/api/logout', { method: 'POST' }); window.location.href = '/login'; }

  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('tr');
    return leads.filter((l) => (!filters.phone || l.phone) && (!filters.website || l.website) && (!filters.email || l.email) && (!q || [l.name, l.category, l.phone, l.email, l.website, l.location].join(' ').toLocaleLowerCase('tr').includes(q)));
  }, [leads, search, filters]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const rows = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const activeFilters = Object.values(filters).filter(Boolean).length;
  const allOnPage = rows.length > 0 && rows.every((r) => selected.has(r.id));

  function toggle(id: string) { setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; }); }
  function toggleAll() { setSelected((s) => { const n = new Set(s); rows.forEach((r) => (allOnPage ? n.delete(r.id) : n.add(r.id))); return n; }); }

  function exportCsv() {
    const out = selected.size ? filtered.filter((l) => selected.has(l.id)) : filtered;
    if (!out.length) return;
    const url = URL.createObjectURL(new Blob([toCsv(out)], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = `leadflow-${dataset?.id || 'kayitlar'}.csv`; a.click();
    URL.revokeObjectURL(url);
  }

  // Akış adımı: 0 hazırlık, 1 çalışıyor, 2 dataset okunuyor, 3 bitti
  const stepIndex = starting ? 0 : run ? (run.status === 'READY' ? 0 : ACTIVE.includes(run.status) ? 1 : loadingItems ? 2 : 3) : loadingItems ? 2 : dataset ? 3 : -1;
  const failed = !!run && !ACTIVE.includes(run.status) && run.status !== 'SUCCEEDED';
  const badge = running || starting ? ['activeRun', 'RUNNING'] : failed ? ['failRun', run!.status] : stepIndex === 3 ? ['doneRun', 'COMPLETED'] : ['', 'IDLE'];
  const lastRun = history[0];
  const today = new Date().toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).toLocaleUpperCase('tr');
  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });

  return (
    <main className="shell">
      <aside className="sidebar">
        <div className="brand"><div className="brandIcon"><Workflow size={21} /></div><div><b>leadflow<span>.</span></b><small>APIFY WORKSPACE</small></div></div>
        <div className="workspace"><div className="workspaceAvatar">LF</div><div><b>{status?.username || 'Workspace'}</b><small>{status?.connected ? `Apify · ${status.plan || 'bağlı'}` : 'Apify bağlı değil'}</small></div></div>
        <div className="navLabel">WORKSPACE</div>
        <nav>
          <a className="navItem active" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}><LayoutDashboard size={17} /> Genel bakış</a>
          <a className="navItem" onClick={() => scrollTo('flow')}><Workflow size={17} /> Lead akışları <span className="count">{FLOWS.length}</span></a>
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
          <div className="heading"><div><div className="eyebrow">{today}</div><h1>Lead flow overview <span>✦</span></h1><p>Veri türünü seç, akışı çalıştır ve sonuç kayıtlarını tek panelde görüntüle.</p></div></div>

          {status && !status.connected && <div className="alert error"><CircleAlert size={15} /> Apify bağlı değil: {status.reason} Aşağıdaki “Apify bağlantısı” kartındaki adımları izle.</div>}

          <div className="stats">
            <div className="stat"><div className="statTop"><span>Yüklü kayıt</span><div className="statIcon purple"><Users size={17} /></div></div><strong>{leads.length.toLocaleString('tr-TR')}</strong><small>{dataset ? `Dataset toplamı: ${dataset.total.toLocaleString('tr-TR')}` : 'Henüz dataset yüklenmedi'}</small></div>
            <div className="stat"><div className="statTop"><span>Toplam çalıştırma</span><div className="statIcon blue"><Workflow size={17} /></div></div><strong>{historyTotal.toLocaleString('tr-TR')}</strong><small>Apify hesabındaki tüm run’lar</small></div>
            <div className="stat"><div className="statTop"><span>Son çalıştırma</span><div className="statIcon orange"><Clock3 size={17} /></div></div><strong className="statSmall">{lastRun ? fmtTime(lastRun.startedAt) : '—'}</strong><small>{lastRun ? statusTr[lastRun.status] || lastRun.status : 'Kayıt yok'}</small></div>
            <div className="stat"><div className="statTop"><span>Apify durumu</span><div className="statIcon greenIcon"><Zap size={17} /></div></div><strong className="statSmall">{status === null ? '…' : status.connected ? 'Bağlı' : 'Bağlı değil'}</strong><small>{status?.connected ? status.username : 'APIFY_TOKEN bekleniyor'}</small></div>
          </div>

          <div className="grid">
            <div className="card flowCard" id="flow">
              <div className="cardHead"><div><h2><Workflow size={18} /> Lead flow</h2><p>Çalıştırmak istediğin akışı seç</p></div></div>
              <div className="flowSelect"><div className="flowGlyph"><Users size={20} /></div><div className="flowName"><b>{flow.title}</b><small>{flow.hint}</small></div>
                <select aria-label="Akış seç" value={flowId} onChange={(e) => pickFlow(e.target.value as FlowId)}>{FLOWS.map((f) => <option key={f.id} value={f.id}>{f.label} — {f.title}</option>)}</select><ChevronDown size={16} /></div>

              {isMaps && <div className="formGrid">
                <label>{flow.queryLabel}
                  {flowId === 'sektor' ? <><input list="sectors" value={query} placeholder={flow.queryPlaceholder} onChange={(e) => setQuery(e.target.value)} /><datalist id="sectors">{SECTORS.map((s) => <option key={s} value={s} />)}</datalist></> : <input value={query} placeholder={flow.queryPlaceholder} onChange={(e) => setQuery(e.target.value)} />}
                </label>
                <label>Bölge<input value={region} placeholder="örn. Antalya, Türkiye" onChange={(e) => setRegion(e.target.value)} /></label>
                <label>Max. kayıt<select value={limit} onChange={(e) => setLimit(Number(e.target.value))}>{LIMITS.map((l) => <option key={l}>{l}</option>)}</select></label>
                <label>Kaynak<div className="locked">Google Haritalar <span>APIFY</span></div></label>
                <label className="check wide"><input type="checkbox" checked={enrich} onChange={(e) => setEnrich(e.target.checked)} /> Web sitesinden e-posta ve sosyal medya hesaplarını da topla (kayıt başına ek ücret)</label>
              </div>}

              {flowId === 'ozel' && <div className="formGrid">
                <label className="wide">Actor ID<input value={actorId} placeholder="kullanici/actor-adi" onChange={(e) => setActorId(e.target.value)} /></label>
                <label className="wide">Actor girdisi (JSON)<textarea rows={7} spellCheck={false} value={inputJson} onChange={(e) => setInputJson(e.target.value)} /></label>
              </div>}

              {flowId === 'dataset' && <div className="formGrid"><label className="wide">Dataset ID<input value={datasetIdInput} placeholder={flow.queryPlaceholder} onChange={(e) => setDatasetIdInput(e.target.value)} /></label></div>}

              <div className="runBottom">
                <div className="runHint"><ShieldCheck size={15} /><span>{flowId === 'dataset' ? 'Yeni çalıştırma yapılmaz, ücret doğmaz' : isMaps ? `Gerçek çalıştırma · Apify hesabından en fazla ${limit} kayıt ücretlendirilir` : 'Gerçek çalıştırma · ücret Actor’ın fiyatlandırmasına göre'}</span></div>
                {running ? <button className="button secondary" onClick={abort}><Square size={13} fill="currentColor" /> Durdur</button>
                  : <button className="button primary" onClick={start} disabled={starting || loadingItems || !status?.connected}>{starting ? <><span className="spinner" /> Başlatılıyor…</> : flowId === 'dataset' ? <><ArrowDownToLine size={15} /> Dataset’i yükle</> : <><Play size={15} fill="currentColor" /> Akışı çalıştır <ArrowRight size={15} /></>}</button>}
              </div>
              {error && <div className="alert error"><CircleAlert size={15} /> <span>{error}</span><button className="alertClose" onClick={() => setError('')} aria-label="Kapat"><X size={13} /></button></div>}
            </div>

            <div className="card pipeline">
              <div className="cardHead"><div><h2><Activity size={18} /> Akış durumu</h2><p>Adım adım çalışma görünümü</p></div><span className={`runBadge ${badge[0]}`}>{badge[1]}</span></div>
              <div className="steps">{STEPS.map((s, i) => {
                const Icon = s.icon;
                const state = stepIndex === 3 && !failed ? 'complete' : i < stepIndex ? 'complete' : i === stepIndex ? (failed ? 'failed' : 'current') : 'waiting';
                return <div className={`step ${state}`} key={s.title}><div className="stepLine"><div className="stepIcon">{state === 'complete' ? <Check size={15} /> : <Icon size={15} />}</div>{i < STEPS.length - 1 && <div className="line" />}</div><div className="stepText"><b>{s.title}</b><small>{i === 1 && run?.statusMessage && running ? run.statusMessage : s.sub}</small></div><span className="stepState">{state === 'complete' ? 'Tamam' : state === 'current' ? 'İşleniyor' : state === 'failed' ? 'Durdu' : 'Bekliyor'}</span></div>;
              })}</div>
              <div className="pipelineFoot"><span><span className={`pulseDot ${running ? 'on' : ''}`} /> {run ? <>Run: {run.id}{run.costUsd != null && !running ? ` · $${run.costUsd.toFixed(3)}` : ''}</> : 'Bir akış başlatıldığında burada görünür'}</span>
                {run && <a className="textLink" href={`https://console.apify.com/actors/runs/${run.id}`} target="_blank" rel="noreferrer">Apify’da aç <ExternalLink size={11} /></a>}</div>
            </div>
          </div>

          <div className="card dataCard" id="data">
            <div className="dataHead"><div><h2><Database size={18} /> Kayıtlar</h2><p>{dataset ? `Dataset ${dataset.id}` : 'Bir akış çalıştır veya geçmişten bir run seç'}</p></div>
              <div className="dataTools">
                <div className="search"><Search size={15} /><input placeholder="Kayıtlarda ara..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} /></div>
                <button className="button secondary compact" onClick={exportCsv} disabled={!filtered.length}><ArrowDownToLine size={15} /> {selected.size ? `Seçilenleri dışa aktar (${selected.size})` : 'CSV dışa aktar'}</button>
                <button className={`button secondary compact ${activeFilters ? 'on' : ''}`} onClick={() => setShowFilters(!showFilters)}><Filter size={15} /> Filtre{activeFilters ? ` (${activeFilters})` : ''}</button>
              </div>
            </div>
            {showFilters && <div className="filterBar">
              {([['phone', 'Telefonu olan'], ['website', 'Web sitesi olan'], ['email', 'E-postası olan']] as const).map(([k, label]) => <label key={k} className="check"><input type="checkbox" checked={filters[k]} onChange={(e) => { setFilters({ ...filters, [k]: e.target.checked }); setPage(1); }} /> {label}</label>)}
            </div>}
            <div className="tableWrap"><table>
              <thead><tr><th><input type="checkbox" aria-label="Sayfadakileri seç" checked={allOnPage} onChange={toggleAll} /></th><th>AD</th><th>KATEGORİ</th><th>TELEFON</th><th>E-POSTA</th><th>WEB SİTESİ</th><th>KONUM</th><th>PUAN</th><th>VERİ SKORU</th></tr></thead>
              <tbody>
                {rows.map((r, i) => <tr key={r.id + i}>
                  <td><input type="checkbox" aria-label={r.name} checked={selected.has(r.id)} onChange={() => toggle(r.id)} /></td>
                  <td><div className="leadCell"><div className={`leadAvatar a${i % 4}`}>{r.name.slice(0, 2).toLocaleUpperCase('tr')}</div><div><b>{r.url ? <a href={href(r.url)} target="_blank" rel="noreferrer">{r.name}</a> : r.name}</b></div></div></td>
                  <td>{r.category ? <span className="interest">{r.category}</span> : '—'}</td>
                  <td>{r.phone ? <a href={`tel:${r.phone.replace(/[^\d+]/g, '')}`}>{r.phone}</a> : '—'}</td>
                  <td>{r.email ? <a href={`mailto:${r.email}`}>{r.email}</a> : '—'}</td>
                  <td>{r.website ? <a href={href(r.website)} target="_blank" rel="noreferrer">{host(r.website)}</a> : '—'}</td>
                  <td>{r.location || '—'}</td>
                  <td>{r.rating != null ? `${r.rating.toLocaleString('tr-TR')}${r.reviews != null ? ` (${r.reviews.toLocaleString('tr-TR')})` : ''}` : '—'}</td>
                  <td><div className="score"><b>{r.score}</b><div><i style={{ width: r.score + '%' }} /></div></div></td>
                </tr>)}
                {!rows.length && <tr><td colSpan={9} className="empty">{loadingItems ? 'Kayıtlar yükleniyor…' : running ? 'Run sürüyor — bittiğinde kayıtlar burada görünecek.' : leads.length ? 'Aramana veya filtrene uyan kayıt yok.' : 'Henüz kayıt yok.'}</td></tr>}
              </tbody>
            </table></div>
            <div className="tableFoot"><span><b>{filtered.length.toLocaleString('tr-TR')}</b> kayıt gösteriliyor{dataset && dataset.total > dataset.loaded ? ` · dataset’in ilk ${dataset.loaded.toLocaleString('tr-TR')} kaydı yüklendi (toplam ${dataset.total.toLocaleString('tr-TR')})` : ''}</span>
              <div className="pagination"><button disabled={current <= 1} onClick={() => setPage(current - 1)} aria-label="Önceki sayfa">‹</button><span>{current} / {pages}</span><button disabled={current >= pages} onClick={() => setPage(current + 1)} aria-label="Sonraki sayfa">›</button></div></div>
            <div className="demoDisclaimer"><ShieldCheck size={14} /> Kayıtlar herkese açık işletme bilgileridir. Gerçek kişilere ait iletişim bilgilerini pazarlama için kullanmadan önce KVKK ve İYS (ticari ileti izni) yükümlülüklerini kontrol et.</div>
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
