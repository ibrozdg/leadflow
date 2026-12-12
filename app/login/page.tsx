'use client';
import { useState } from 'react';
import { ArrowRight, LockKeyhole, Workflow } from 'lucide-react';

export default function Login() {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const res = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) });
      if (res.ok) { window.location.href = '/'; return; }
      const j = await res.json().catch(() => ({}));
      setError(j.error || 'Giriş yapılamadı.');
    } catch { setError('Sunucuya ulaşılamadı.'); }
    setBusy(false);
  }

  return (
    <main className="loginWrap">
      <form className="card loginCard" onSubmit={submit}>
        <div className="brand"><div className="brandIcon"><Workflow size={21} /></div><div><b>leadflow<span>.</span></b><small>APIFY WORKSPACE</small></div></div>
        <h1>Giriş yap</h1>
        <p>Panel şifreni gir.</p>
        <label className="loginLabel">Şifre
          <div className="tokenInput"><input type="password" autoFocus autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        </label>
        {error && <div className="alert error">{error}</div>}
        <button className="button primary loginBtn" disabled={busy || !password}>{busy ? <><span className="spinner" /> Kontrol ediliyor…</> : <><LockKeyhole size={15} /> Giriş yap <ArrowRight size={15} /></>}</button>
      </form>
    </main>
  );
}
