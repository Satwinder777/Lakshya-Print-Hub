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
  Flame,
  Server,
} from 'lucide-react';
import { onAuthStateChanged } from 'firebase/auth';
import { firebaseAuth, firebaseConfig } from '../firebase/config';
import {
  firebaseGoogleSignIn,
  firebaseSignIn,
  firebaseSignOut,
  firebaseSignUp,
  listCloudVersions,
  loadCloudConfig,
  pullCloudSync,
  pushCloudSync,
  saveCloudConfig,
  testCloudConnection,
  type CloudProvider,
  type CloudSyncConfig,
  type CloudVersionItem,
} from '../utils/cloudSync';
import {
  clearStoredPassphrase,
  getStoredPassphrase,
  runPushNow,
  setStoredPassphrase,
  subscribeAutoSync,
  type AutoSyncSnapshot,
} from '../utils/autoSync';
import { formatBytes, formatDateTime } from '../utils/format';
import { useToast } from '../components/Toast';

export function CloudSyncPage() {
  const { showToast } = useToast();
  const [cfg, setCfg] = useState<CloudSyncConfig>(() => loadCloudConfig());
  const [passphrase, setPassphrase] = useState(() => getStoredPassphrase() || '');
  const [fbPassword, setFbPassword] = useState('');
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [versions, setVersions] = useState<CloudVersionItem[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [autoSyncSnap, setAutoSyncSnap] = useState<AutoSyncSnapshot>({ state: 'offline' });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    return subscribeAutoSync(setAutoSyncSnap);
  }, []);

  useEffect(() => {
    saveCloudConfig(cfg);
  }, [cfg]);

  // Keep Firebase Auth SDK session synced automatically (Google + Email)
  useEffect(() => {
    const unsub = onAuthStateChanged(firebaseAuth, async (user) => {
      if (user && cfg.firebase.projectId === firebaseConfig.projectId) {
        const idToken = await user.getIdToken();
        setCfg((prev) => ({
          ...prev,
          firebase: {
            ...prev.firebase,
            idToken,
            refreshToken: user.refreshToken,
            userId: user.uid,
            email: user.email || prev.firebase.email,
            displayName: user.displayName || undefined,
            authProvider: user.providerData.some((p) => p.providerId === 'google.com') ? 'google' : 'email',
            expiresAt: Date.now() + 55 * 60 * 1000,
          },
        }));
      }
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
      setStoredPassphrase(passphrase, true);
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
      setStoredPassphrase(passphrase, true);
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

  const handleGoogleLogin = async () => {
    setBusy(true);
    try {
      const res = await firebaseGoogleSignIn();
      const next: CloudSyncConfig = {
        ...cfg,
        provider: 'firebase',
        firebase: {
          ...cfg.firebase,
          apiKey: firebaseConfig.apiKey,
          projectId: firebaseConfig.projectId,
          email: res.email,
          displayName: res.displayName,
          authProvider: res.authProvider,
          idToken: res.idToken,
          refreshToken: res.refreshToken,
          userId: res.userId,
          expiresAt: res.expiresAt,
        },
      };
      setCfg(next);
      showToast(`Google login successful! (${res.email})`);
      await refreshVersions(next);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Google Sign-In fail hua', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleFirebaseLogout = async () => {
    await firebaseSignOut();
    clearStoredPassphrase();
    setCfg((p) => ({
      ...p,
      firebase: {
        ...p.firebase,
        idToken: undefined,
        refreshToken: undefined,
        userId: undefined,
        displayName: undefined,
        authProvider: undefined,
        expiresAt: undefined,
      },
    }));
    setVersions([]);
    showToast('Logout ho gaya', 'info');
  };

  const handleFirebaseAuth = async (mode: 'signin' | 'signup', e: FormEvent) => {
    e.preventDefault();
    if (!cfg.firebase.apiKey || !cfg.firebase.projectId || !cfg.firebase.email || !fbPassword) {
      showToast('API Key, Project ID, Email aur Password sab bharein', 'error');
      return;
    }
    setBusy(true);
    try {
      const res =
        mode === 'signup'
          ? await firebaseSignUp(cfg.firebase.apiKey, cfg.firebase.email, fbPassword)
          : await firebaseSignIn(cfg.firebase.apiKey, cfg.firebase.email, fbPassword);
      const next: CloudSyncConfig = {
        ...cfg,
        firebase: {
          ...cfg.firebase,
          email: res.email || cfg.firebase.email,
          displayName: res.displayName,
          authProvider: res.authProvider,
          idToken: res.idToken,
          refreshToken: res.refreshToken,
          userId: res.userId,
          expiresAt: res.expiresAt,
        },
      };
      setCfg(next);
      setFbPassword('');
      showToast(mode === 'signup' ? 'Firebase account ban gaya aur login ho gaya!' : 'Firebase login successful!');
      await refreshVersions(next);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Firebase Auth fail hua', 'error');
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
              Ready
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Kabhi 7 din mein pause nahi hota. D1 database <code className="text-cyan-300">lakshya-print-hub-db</code> already create ho chuka hai!
          </p>
        </button>

        <button
          onClick={() => setProvider('firebase')}
          className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
            cfg.provider === 'firebase'
              ? 'bg-amber-500/15 border-amber-400 shadow-[0_0_22px_rgba(245,158,11,0.14)]'
              : 'glass-card'
          }`}
        >
          <div className="flex items-center justify-between mb-1">
            <span className="font-bold text-white flex items-center gap-2">
              <Flame className="w-5 h-5 text-amber-400" /> Firebase (Auth + Firestore)
            </span>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-200 border border-amber-500/30">
              Free Spark
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Email/password login + strict per-user Firestore Security Rules. Large vaults automatically 700 KB chunks mein save hote hain.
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
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-white font-display flex items-center gap-2">
                  <Flame className="w-5 h-5 text-amber-400" /> Firebase Auth & Firestore Settings
                </h3>
                {cfg.firebase.idToken && (
                  <button
                    onClick={handleFirebaseLogout}
                    className="text-xs text-rose-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Logout
                  </button>
                )}
              </div>

              {/* Continue with Google Button */}
              {!cfg.firebase.idToken ? (
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={handleGoogleLogin}
                    disabled={busy}
                    className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-semibold text-sm flex items-center justify-center gap-2.5 shadow-md transition cursor-pointer disabled:opacity-60"
                  >
                    <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
                      <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                      <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-5.01Z" />
                    </svg>
                    Continue with Google
                  </button>
                  <div className="flex items-center gap-3 text-[11px] text-slate-500">
                    <span className="h-px flex-1 bg-slate-800" />
                    <span>ya Email / Password se</span>
                    <span className="h-px flex-1 bg-slate-800" />
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-emerald-500/12 border border-emerald-500/35 text-xs text-emerald-100 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>
                    Signed in as <strong>{cfg.firebase.displayName || cfg.firebase.email}</strong>{' '}
                    ({cfg.firebase.authProvider === 'google' ? 'Google' : 'Email'})
                  </span>
                </div>
              )}

              <div className="space-y-3">
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Firebase Project ID</label>
                  <input
                    className="input-field font-mono text-xs"
                    value={cfg.firebase.projectId}
                    onChange={(e) => setCfg((p) => ({ ...p, firebase: { ...p.firebase, projectId: e.target.value } }))}
                    placeholder="e.g. lakshya-print-hub"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Firebase Web API Key</label>
                  <input
                    type="password"
                    className="input-field font-mono text-xs"
                    value={cfg.firebase.apiKey}
                    onChange={(e) => setCfg((p) => ({ ...p, firebase: { ...p.firebase, apiKey: e.target.value } }))}
                    placeholder="AIzaSy..."
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="email"
                    className="input-field text-sm"
                    value={cfg.firebase.email}
                    onChange={(e) => setCfg((p) => ({ ...p, firebase: { ...p.firebase, email: e.target.value } }))}
                    placeholder="Email"
                  />
                  <input
                    type="password"
                    className="input-field text-sm"
                    value={fbPassword}
                    onChange={(e) => setFbPassword(e.target.value)}
                    placeholder="Password (min 6)"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <button onClick={(e) => handleFirebaseAuth('signin', e)} disabled={busy} className="btn-primary text-xs flex-1">
                    Login
                  </button>
                  <button onClick={(e) => handleFirebaseAuth('signup', e)} disabled={busy} className="btn-secondary text-xs flex-1">
                    Naya Account Banayein
                  </button>
                </div>
                {cfg.firebase.idToken && (
                  <div className="text-xs text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> Logged in as {cfg.firebase.email}
                  </div>
                )}
              </div>

              <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 text-[11px] text-slate-400 space-y-1">
                <div>1. Google Sign-In ke liye: Firebase Console → <strong>Authentication → Settings → Authorized domains</strong> mein <code>lakshya-print-hub.pages.dev</code> add karein.</div>
                <div>2. <strong>Firestore Database</strong> banayein aur repo ki <code>cloud/firebase/firestore.rules</code> Publish karein.</div>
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

          {autoSyncSnap.state === 'error' && autoSyncSnap.lastError && (
            <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-500/35 text-xs text-rose-100 space-y-2">
              <div><strong>Last Auto-Sync Error:</strong> {autoSyncSnap.lastError}</div>
              <button
                onClick={() => void runPushNow('Retry Sync')}
                className="btn-secondary !min-h-[32px] !py-1 text-xs"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Retry Sync Now
              </button>
            </div>
          )}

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
