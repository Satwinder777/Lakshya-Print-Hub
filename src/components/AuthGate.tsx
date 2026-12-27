import { useState, type FormEvent } from 'react';
import { ShieldCheck, KeyRound, Lock, Cloud, ArrowRight } from 'lucide-react';
import { firebaseConfig } from '../firebase/config';
import {
  firebaseGoogleSignIn,
  firebaseSignIn,
  firebaseSignUp,
  loadCloudConfig,
  saveCloudConfig,
  type CloudSyncConfig,
} from '../utils/cloudSync';
import { setStoredPassphrase, syncOnSignIn } from '../utils/autoSync';
import { useToast } from './Toast';

interface AuthGateProps {
  /** 'login' when user is not signed in; 'passphrase' when signed in but auto-sync passphrase isn't unlocked yet */
  step: 'login' | 'passphrase';
  userEmail?: string;
  onAuthenticated: () => void;
  onPassphraseReady: () => void;
  onContinueOffline: () => void;
}

export function AuthGate({
  step,
  userEmail,
  onAuthenticated,
  onPassphraseReady,
  onContinueOffline,
}: AuthGateProps) {
  const { showToast } = useToast();
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const persistFirebaseUser = (res: {
    idToken: string;
    refreshToken: string;
    userId: string;
    email: string;
    displayName?: string;
    authProvider: 'email' | 'google';
    expiresAt: number;
  }) => {
    const prev = loadCloudConfig();
    const next: CloudSyncConfig = {
      ...prev,
      provider: 'firebase',
      firebase: {
        ...prev.firebase,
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
    saveCloudConfig(next);
  };

  const handleGoogle = async () => {
    setError('');
    setBusy(true);
    try {
      const res = await firebaseGoogleSignIn();
      persistFirebaseUser(res);
      showToast(`Welcome, ${res.displayName || res.email}!`);
      onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In fail hua');
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res =
        authMode === 'signup'
          ? await firebaseSignUp(firebaseConfig.apiKey, email, password)
          : await firebaseSignIn(firebaseConfig.apiKey, email, password);
      persistFirebaseUser(res);
      showToast(authMode === 'signup' ? 'Account ban gaya!' : 'Login successful!');
      onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login fail hua');
    } finally {
      setBusy(false);
    }
  };

  const handlePassphraseSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (passphrase.length < 4) {
      setError('Kam se kam 4 akshar ka passphrase rakhein.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      setStoredPassphrase(passphrase, remember);
      const outcome = await syncOnSignIn(passphrase);
      if (outcome === 'error') {
        setError('Cloud passphrase galat hai ya network error aaya. Dobara check karein.');
        return;
      }
      if (outcome === 'pulled') {
        showToast('Cloud se aapka purana data sync ho gaya! Auto-sync ON hai.');
      } else if (outcome === 'pushed') {
        showToast('Aapka local data encrypt hokar cloud par save ho gaya! Auto-sync ON hai.');
      } else {
        showToast('Auto-sync ON hai! Ab har event apne aap cloud par save hoga.');
      }
      onPassphraseReady();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Passphrase verify nahi hua');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[#050912]">
      <div className="w-full max-w-md glass-panel rounded-3xl p-6 sm:p-8 border border-cyan-500/30 relative overflow-hidden">
        <div className="absolute -top-16 -right-16 w-48 h-48 rounded-full bg-cyan-500/15 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-16 -left-16 w-48 h-48 rounded-full bg-violet-500/15 blur-3xl pointer-events-none" />

        <div className="relative space-y-5">
          {/* Header */}
          <div className="text-center space-y-2">
            <img
              src="/icons/icon.svg"
              alt="Lakshya Print Hub"
              className="w-14 h-14 mx-auto rounded-2xl shadow-[0_0_24px_rgba(34,211,238,0.28)]"
            />
            <h1 className="text-2xl font-bold text-white font-display">Lakshya Print Hub</h1>
            <p className="text-xs text-slate-400">
              {step === 'login'
                ? 'Har device par same data & auto-save ke liye pehle login karein'
                : `Logged in: ${userEmail || 'Account'} · Ab Encryption Passphrase set/daalein`}
            </p>
          </div>

          {step === 'login' ? (
            <div className="space-y-4">
              <button
                type="button"
                onClick={handleGoogle}
                disabled={busy}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-semibold text-sm flex items-center justify-center gap-2.5 shadow-lg transition cursor-pointer disabled:opacity-60"
              >
                <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
                  <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                  <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                  <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-5.01Z" />
                </svg>
                {busy ? 'Please wait...' : 'Continue with Google'}
              </button>

              <div className="flex items-center gap-3 text-[11px] text-slate-500">
                <span className="h-px flex-1 bg-slate-800" />
                <span>ya Email / Password</span>
                <span className="h-px flex-1 bg-slate-800" />
              </div>

              <form onSubmit={handleEmailSubmit} className="space-y-3">
                <input
                  type="email"
                  required
                  className="input-field"
                  placeholder="Email address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  className="input-field"
                  placeholder="Password (min 6)"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                {error && <p className="text-xs text-rose-400">{error}</p>}
                <button type="submit" disabled={busy} className="btn-primary w-full">
                  {authMode === 'signin' ? 'Login Karein' : 'Naya Account Banayein'}
                </button>
              </form>

              <div className="text-center text-xs text-slate-400">
                {authMode === 'signin' ? (
                  <button type="button" onClick={() => setAuthMode('signup')} className="text-cyan-300 hover:underline cursor-pointer">
                    Naya account banana hai? Sign up
                  </button>
                ) : (
                  <button type="button" onClick={() => setAuthMode('signin')} className="text-cyan-300 hover:underline cursor-pointer">
                    Pehle se account hai? Login
                  </button>
                )}
              </div>

              <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2 text-[11px]">
                <span className="flex items-center gap-1 text-emerald-300/90">
                  <ShieldCheck className="w-3.5 h-3.5" /> Zero-Knowledge Sync
                </span>
                <button
                  type="button"
                  onClick={onContinueOffline}
                  className="text-slate-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                >
                  Offline / Local Mode <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handlePassphraseSubmit} className="space-y-4">
              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-100 flex items-start gap-2.5">
                <Lock className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  Aapka har event (PDF save, photo print, Vault upload, bill, record) <strong>apne aap encrypted hokar Firebase par save</strong> hoga.
                  Wahi passphrase har device par daalein!
                </span>
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1 flex items-center gap-1">
                  <KeyRound className="w-3.5 h-3.5 text-cyan-300" /> Cloud Encryption Passphrase
                </label>
                <input
                  type="password"
                  autoFocus
                  required
                  minLength={4}
                  className="input-field"
                  placeholder="Apna strong sync passphrase"
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  className="accent-cyan-400 w-4 h-4"
                />
                Is device par yaad rakhein (auto-sync turant start ho)
              </label>

              {error && <p className="text-xs text-rose-400">{error}</p>}

              <button type="submit" disabled={busy || passphrase.length < 4} className="btn-primary w-full">
                <Cloud className="w-4 h-4" />
                {busy ? 'Syncing...' : 'Enable Auto-Sync & Open Panel'}
              </button>

              <button
                type="button"
                onClick={onContinueOffline}
                className="w-full text-center text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Abhi skip karein (sirf local save hoga)
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
