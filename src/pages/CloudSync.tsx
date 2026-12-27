import { useEffect, useState, type FormEvent } from 'react';
import {
  Cloud,
  CloudUpload,
  CloudDownload,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  LogOut,
  RefreshCw,
  Copy,
  Database,
  Server,
} from 'lucide-react';
import {
  listCloudVersions,
  loadCloudConfig,
  pullCloudSync,
  pushCloudSync,
  saveCloudConfig,
  supabaseSignIn,
  supabaseSignUp,
  testCloudConnection,
  type CloudProvider,
  type CloudSyncConfig,
  type CloudVersionItem,
} from '../utils/cloudSync';
import { formatBytes, formatDateTime } from '../utils/format';
import { useToast } from '../components/Toast';

export function CloudSyncPage() {
  const { showToast } = useToast();
  const [cfg, setCfg] = useState<CloudSyncConfig>(() => loadCloudConfig());
  const [passphrase, setPassphrase] = useState('');
  const [supaPassword, setSupaPassword] = useState('');
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [versions, setVersions] = useState<CloudVersionItem[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    saveCloudConfig(cfg);
  }, [cfg]);

  const setProvider = (provider: CloudProvider) => {
    setCfg((prev) => ({ ...prev, provider }));
    setStatusMsg(null);
    setVersions([]);
  };

  const refreshVersions = async (targetCfg = cfg) => {
    try {
      const list = await listCloudVersions(targetCfg);
      setVersions(list);
    } catch {
      // silent if not configured yet
    }
  };

  const handleTest = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await testCloudConnection(cfg);
      setStatusMsg(res.message);
      showToast(res.message);
      await refreshVersions();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Connection failed';
      setStatusMsg(`Error: ${msg}`);
      showToast(msg, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handlePush = async () => {
    setBusy(true);
    try {
      const res = await pushCloudSync(cfg, passphrase);
      const next = { ...cfg, lastSyncedAt: res.syncedAt };
      setCfg(next);
      showToast(`Cloud par encrypt hokar upload ho gaya! (${formatBytes(res.byteSize)})`);
      await refreshVersions(next);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload fail hua', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handlePull = async (versionId?: string) => {
    setBusy(true);
    try {
      const { summary, syncedAt } = await pullCloudSync(cfg, passphrase, { mode: restoreMode, versionId });
      const next = { ...cfg, lastSyncedAt: syncedAt };
      setCfg(next);
      showToast(`Sync restore ho gaya! Docs: ${summary.documents}, Records: ${summary.records}, Bills: ${summary.bills}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Download fail hua', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSupaAuth = async (mode: 'signin' | 'signup', e: FormEvent) => {
    e.preventDefault();
    if (!cfg.supabase.projectUrl || !cfg.supabase.anonKey || !cfg.supabase.email || !supaPassword) {
      showToast('URL, Anon Key, Email aur Password sab bharein', 'error');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'signup') {
        const res = await supabaseSignUp(cfg.supabase.projectUrl, cfg.supabase.anonKey, cfg.supabase.email, supaPassword);
        if (res.needsConfirmation) {
          showToast('Account ban gaya! Email confirm karke Login karein.', 'info');
        } else {
          const next = {
            ...cfg,
            supabase: { ...cfg.supabase, accessToken: res.accessToken, userId: res.userId },
          };
          setCfg(next);
          showToast('Supabase account ban gaya aur login ho gaya!');
          await refreshVersions(next);
        }
      } else {
        const res = await supabaseSignIn(cfg.supabase.projectUrl, cfg.supabase.anonKey, cfg.supabase.email, supaPassword);
        const next = {
          ...cfg,
          supabase: { ...cfg.supabase, accessToken: res.accessToken, userId: res.userId },
        };
        setCfg(next);
        showToast('Supabase login successful!');
        await refreshVersions(next);
      }
      setSupaPassword('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Auth fail hua', 'error');
    } finally {
      setBusy(false);
    }
  };

  const copyText = async (txt: string, label: string) => {
    await navigator.clipboard.writeText(txt);
    showToast(`${label} copy ho gaya`);
  };

  return (
    <div className="space-y-5 max-w-5xl">
      {/* Zero-Knowledge Security Banner */}
      <section className="glass-panel rounded-2xl p-5 border border-emerald-500/30 space-y-2">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-emerald-300" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white font-display">Phase 6: Zero-Knowledge Cloud Sync (Dual Provider)</h2>
            <p className="text-xs text-slate-300 leading-relaxed mt-1">
              Har device (phone, laptop, naya browser) par <strong>same data</strong> laane ke liye. Aadhaar, PAN, documents, bills aur records
              cloud par bhejne se <strong>pehle aapke browser mein AES-GCM 256-bit encrypt</strong> hote hain. Server sirf unreadable ciphertext dekhta hai.
            </p>
            <p className="text-[11px] text-amber-200/90 mt-1.5 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <strong>Encryption Passphrase</strong> yaad rakhein — bhool gaye to cloud data kabhi decrypt nahi ho payega!
            </p>
          </div>
        </div>
      </section>

      {/* Provider Switcher */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          onClick={() => setProvider('cloudflare')}
          className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
            cfg.provider === 'cloudflare'
              ? 'bg-cyan-500/15 border-cyan-400 shadow-[0_0_22px_rgba(34,211,238,0.14)]'
              : 'glass-card'
          }`}
        >
          <div className="flex items-center justify-between mb-1">
            <span className="font-bold text-white flex items-center gap-2">
              <Server className="w-5 h-5 text-cyan-300" /> Cloudflare D1 + Optional R2
            </span>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/35">
              Recommended
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Kabhi 7 din mein pause nahi hota. D1 database <code className="text-cyan-300">lakshya-print-hub-db</code> already create ho chuka hai!
          </p>
        </button>

        <button
          onClick={() => setProvider('supabase')}
          className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
            cfg.provider === 'supabase'
              ? 'bg-violet-500/15 border-violet-400 shadow-[0_0_22px_rgba(139,92,246,0.14)]'
              : 'glass-card'
          }`}
        >
          <div className="flex items-center justify-between mb-1">
            <span className="font-bold text-white flex items-center gap-2">
              <Database className="w-5 h-5 text-violet-300" /> Supabase (Auth + Postgres)
            </span>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-200 border border-amber-500/30">
              PRD Option
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Email/password login + strict Row-Level Security. Note: free plan 7 din inactivity par pause ho sakta hai.
          </p>
        </button>
      </div>

      {/* Main Sync Config + Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 glass-panel rounded-2xl p-5 space-y-4">
          {cfg.provider === 'cloudflare' ? (
            <>
              <h3 className="font-bold text-white font-display flex items-center gap-2">
                <Server className="w-5 h-5 text-cyan-300" /> Cloudflare Sync Worker Settings
              </h3>
              <div className="space-y-3">
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Worker Endpoint URL</label>
                  <input
                    className="input-field font-mono text-xs"
                    value={cfg.cloudflare.endpointUrl}
                    onChange={(e) => setCfg((p) => ({ ...p, cloudflare: { ...p.cloudflare, endpointUrl: e.target.value } }))}
                    placeholder="https://lakshya-print-hub-sync.<subdomain>.workers.dev"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">SYNC_TOKEN (Worker Secret)</label>
                  <input
                    type="password"
                    className="input-field font-mono text-xs"
                    value={cfg.cloudflare.apiToken}
                    onChange={(e) => setCfg((p) => ({ ...p, cloudflare: { ...p.cloudflare, apiToken: e.target.value } }))}
                    placeholder="Jo token aapne wrangler secret put SYNC_TOKEN mein diya"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Device Label</label>
                  <input
                    className="input-field text-sm"
                    value={cfg.deviceLabel}
                    onChange={(e) => setCfg((p) => ({ ...p, deviceLabel: e.target.value }))}
                    placeholder="Shop PC / My Phone"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2 text-xs text-slate-300">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-cyan-300">Worker Deploy Command (1 baar):</span>
                  <button
                    onClick={() =>
                      copyText(
                        'cd "cloud/cloudflare-worker" && npx wrangler login && npx wrangler secret put SYNC_TOKEN && npx wrangler deploy',
                        'Command',
                      )
                    }
                    className="text-cyan-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" /> Copy
                  </button>
                </div>
                <pre className="text-[11px] text-slate-300 overflow-x-auto whitespace-pre-wrap font-mono">
{`cd "cloud/cloudflare-worker"
npx wrangler login
npx wrangler secret put SYNC_TOKEN
npx wrangler deploy`}
                </pre>
                <p className="text-[11px] text-slate-500">
                  D1 database <code>lakshya-print-hub-db</code> already ready hai! R2 enable karne ke baad optional <code>r2_buckets</code> uncomment kar sakte hain.
                </p>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-white font-display flex items-center gap-2">
                  <Database className="w-5 h-5 text-violet-300" /> Supabase Settings & Login
                </h3>
                {cfg.supabase.accessToken && (
                  <button
                    onClick={() =>
                      setCfg((p) => ({
                        ...p,
                        supabase: { ...p.supabase, accessToken: undefined, userId: undefined },
                      }))
                    }
                    className="text-xs text-rose-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Logout
                  </button>
                )}
              </div>

              <div className="space-y-3">
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Supabase Project URL</label>
                  <input
                    className="input-field font-mono text-xs"
                    value={cfg.supabase.projectUrl}
                    onChange={(e) => setCfg((p) => ({ ...p, supabase: { ...p.supabase, projectUrl: e.target.value } }))}
                    placeholder="https://xxxx.supabase.co"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Supabase Anon (Public) Key</label>
                  <input
                    type="password"
                    className="input-field font-mono text-xs"
                    value={cfg.supabase.anonKey}
                    onChange={(e) => setCfg((p) => ({ ...p, supabase: { ...p.supabase, anonKey: e.target.value } }))}
                    placeholder="eyJhbGci..."
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="email"
                    className="input-field text-sm"
                    value={cfg.supabase.email}
                    onChange={(e) => setCfg((p) => ({ ...p, supabase: { ...p.supabase, email: e.target.value } }))}
                    placeholder="Email"
                  />
                  <input
                    type="password"
                    className="input-field text-sm"
                    value={supaPassword}
                    onChange={(e) => setSupaPassword(e.target.value)}
                    placeholder="Account Password"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <button onClick={(e) => handleSupaAuth('signin', e)} disabled={busy} className="btn-primary text-xs flex-1">
                    Login
                  </button>
                  <button onClick={(e) => handleSupaAuth('signup', e)} disabled={busy} className="btn-secondary text-xs flex-1">
                    Naya Account Banayein
                  </button>
                </div>
                {cfg.supabase.accessToken && (
                  <div className="text-xs text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> Logged in as {cfg.supabase.email}
                  </div>
                )}
              </div>

              <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 text-[11px] text-slate-400">
                Setup: Supabase Dashboard → SQL Editor mein repo ki <code>cloud/supabase/schema.sql</code> file ek baar run karein.
              </div>
            </>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800">
            <button onClick={handleTest} disabled={busy} className="btn-secondary text-xs">
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} /> Test Connection
            </button>
            {statusMsg && (
              <span className={`text-xs ${statusMsg.startsWith('Error:') ? 'text-rose-300' : 'text-emerald-300'}`}>
                {statusMsg}
              </span>
            )}
          </div>
        </div>

        {/* Sync Actions Column */}
        <div className="lg:col-span-5 glass-panel rounded-2xl p-5 space-y-4">
          <h3 className="font-bold text-white font-display flex items-center gap-2">
            <Cloud className="w-5 h-5 text-cyan-300" /> Sync Actions
          </h3>

          <div>
            <label className="text-xs text-slate-400 block mb-1">Encryption Passphrase (End-to-End)</label>
            <input
              type="password"
              className="input-field"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              placeholder="Apna strong sync password daalein"
            />
            <p className="text-[11px] text-slate-500 mt-1">Yeh password kahin save nahi hota — har sync mein browser locally encrypt/decrypt karta hai.</p>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <button
              onClick={() => setRestoreMode('merge')}
              className={`py-2 rounded-xl border cursor-pointer ${restoreMode === 'merge' ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200' : 'bg-slate-900 border-slate-700 text-slate-300'}`}
            >
              Merge Mode
            </button>
            <button
              onClick={() => setRestoreMode('replace')}
              className={`py-2 rounded-xl border cursor-pointer ${restoreMode === 'replace' ? 'bg-amber-500/20 border-amber-400 text-amber-200' : 'bg-slate-900 border-slate-700 text-slate-300'}`}
            >
              Replace Mode
            </button>
          </div>

          <div className="space-y-2.5">
            <button onClick={handlePush} disabled={busy || passphrase.length < 4} className="btn-primary w-full">
              <CloudUpload className="w-4 h-4" /> Push to Cloud (Encrypt & Upload)
            </button>
            <button onClick={() => handlePull()} disabled={busy || passphrase.length < 4} className="btn-secondary w-full">
              <CloudDownload className="w-4 h-4 text-emerald-300" /> Pull Latest (Download & Decrypt)
            </button>
          </div>

          {cfg.lastSyncedAt && (
            <div className="text-xs text-slate-400 pt-2 border-t border-slate-800">
              Last Sync: <strong className="text-cyan-300">{formatDateTime(cfg.lastSyncedAt)}</strong>
            </div>
          )}

          {versions.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-800">
              <div className="text-xs font-semibold text-slate-300">Cloud Version History (Latest 10)</div>
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {versions.map((v) => (
                  <div key={v.id} className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-900/75 border border-slate-800 text-[11px]">
                    <div className="min-w-0">
                      <div className="text-white truncate">{formatDateTime(v.created_at)}</div>
                      <div className="text-slate-400">{v.device_label || 'Browser'} · {formatBytes(v.byte_size)}</div>
                    </div>
                    <button
                      onClick={() => handlePull(v.id)}
                      disabled={busy || passphrase.length < 4}
                      className="text-cyan-300 hover:underline shrink-0 cursor-pointer disabled:opacity-40"
                    >
                      Restore
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
