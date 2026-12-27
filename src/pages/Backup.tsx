import { useRef, useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Download,
  Upload,
  Lock,
  ShieldCheck,
  ShieldAlert,
  Trash2,
  Clock,
  KeyRound,
  Unlock,
} from 'lucide-react';
import { db, deleteSetting, getSetting, logActivity, setSetting } from '../db/database';
import {
  downloadEncryptedBackup,
  downloadPlainBackup,
  LAST_BACKUP_KEY,
  restoreFromJsonString,
} from '../utils/backup';
import { hashPin, isEncryptedEnvelope } from '../utils/crypto';
import { daysSince, formatDateTime } from '../utils/format';
import { loadCalibration } from '../utils/calibration';
import { useToast } from '../components/Toast';

export const PIN_HASH_KEY = 'appPinHash';

interface BackupProps {
  onPinChanged: () => void;
}

export function Backup({ onPinChanged }: BackupProps) {
  const { showToast } = useToast();
  const restoreInputRef = useRef<HTMLInputElement>(null);

  const lastBackup = useLiveQuery(() => getSetting(LAST_BACKUP_KEY), []);
  const pinHash = useLiveQuery(() => getSetting(PIN_HASH_KEY), []);
  const docsCount = useLiveQuery(() => db.documents.count(), []) ?? 0;
  const recordsCount = useLiveQuery(() => db.records.count(), []) ?? 0;
  const billsCount = useLiveQuery(() => db.bills.count(), []) ?? 0;
  const custCount = useLiveQuery(() => db.customers.count(), []) ?? 0;
  const historyCount = useLiveQuery(() => db.activityLog.count(), []) ?? 0;

  const [encPassword, setEncPassword] = useState('');
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [pendingEncryptedText, setPendingEncryptedText] = useState<string | null>(null);
  const [decryptPassword, setDecryptPassword] = useState('');
  const [busy, setBusy] = useState(false);

  // PIN management
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');

  const backupDays = daysSince(lastBackup);
  const calibration = loadCalibration();

  const handlePlainBackup = async () => {
    setBusy(true);
    try {
      const file = await downloadPlainBackup();
      showToast(`Backup download ho gaya: ${file}`);
    } finally {
      setBusy(false);
    }
  };

  const handleEncryptedBackup = async (e: FormEvent) => {
    e.preventDefault();
    if (encPassword.length < 4) {
      showToast('Password kam se kam 4 akshar ka rakhein', 'error');
      return;
    }
    setBusy(true);
    try {
      const file = await downloadEncryptedBackup(encPassword);
      setEncPassword('');
      showToast(`Encrypted backup download ho gaya: ${file}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Backup error', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    try {
      const parsed = JSON.parse(text);
      if (isEncryptedEnvelope(parsed)) {
        setPendingEncryptedText(text);
        setDecryptPassword('');
        showToast('Yeh encrypted backup hai. Kripya password daalein.', 'info');
        return;
      }
      const summary = await restoreFromJsonString(text, { mode: restoreMode });
      showToast(
        `Restore ho gaya (${summary.format})! Docs: ${summary.documents}, Records: ${summary.records}, Bills: ${summary.bills}`,
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Restore fail hua', 'error');
    } finally {
      if (restoreInputRef.current) restoreInputRef.current.value = '';
    }
  };

  const handleDecryptRestore = async (e: FormEvent) => {
    e.preventDefault();
    if (!pendingEncryptedText) return;
    setBusy(true);
    try {
      const summary = await restoreFromJsonString(pendingEncryptedText, {
        password: decryptPassword,
        mode: restoreMode,
      });
      setPendingEncryptedText(null);
      setDecryptPassword('');
      showToast(
        `Encrypted backup restore ho gaya! Docs: ${summary.documents}, Records: ${summary.records}, Bills: ${summary.bills}`,
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Galat password', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSetPin = async (e: FormEvent) => {
    e.preventDefault();
    if (newPin.length < 4) {
      showToast('PIN kam se kam 4 ank ka rakhein', 'error');
      return;
    }
    if (newPin !== confirmPin) {
      showToast('Dono PIN match nahi kar rahe', 'error');
      return;
    }
    const h = await hashPin(newPin);
    await setSetting(PIN_HASH_KEY, h);
    await logActivity({
      kind: 'security',
      action: pinHash ? 'App PIN Lock badla gaya' : 'App PIN Lock enable hua',
      detail: 'Screen lock active (not encryption)',
      page: 'backup',
    });
    setNewPin('');
    setConfirmPin('');
    onPinChanged();
    showToast('PIN Lock set ho gaya!');
  };

  const handleRemovePin = async () => {
    if (!confirm('PIN Lock hata dein?')) return;
    await deleteSetting(PIN_HASH_KEY);
    await logActivity({
      kind: 'security',
      action: 'App PIN Lock hataya gaya',
      page: 'backup',
    });
    onPinChanged();
    showToast('PIN Lock hata diya gaya', 'info');
  };

  const handleWipeAll = async () => {
    if (!confirm('Kya aap SACH MEIN saara data delete karna chahte hain? Pehle backup download karein!')) return;
    if (!confirm('Aakhri warning: Vault, Records, Bills, Customers sab mit jayega. Continue?')) return;
    await Promise.all([
      db.documents.clear(),
      db.records.clear(),
      db.printQueue.clear(),
      db.customers.clear(),
      db.bills.clear(),
    ]);
    showToast('Data saaf ho gaya', 'info');
  };

  return (
    <div className="space-y-5">
      {/* Status Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="glass-card rounded-2xl p-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Clock className="w-4 h-4 text-cyan-300" /> Aakhri Backup
          </div>
          <div className="text-base font-bold text-white mt-1">
            {lastBackup ? formatDateTime(lastBackup) : 'Abhi tak nahi liya'}
          </div>
          <div className={`text-xs mt-1 ${backupDays === null || backupDays >= 7 ? 'text-amber-300' : 'text-emerald-300'}`}>
            {backupDays === null
              ? 'Turant ek backup download karein'
              : backupDays >= 7
                ? `${backupDays} din ho gaye — backup due hai!`
                : `Surakshit (${backupDays} din pehle)`}
          </div>
        </div>

        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-slate-400">Local Data Summary</div>
          <div className="text-sm text-slate-200 mt-1.5 leading-relaxed">
            <strong>{docsCount}</strong> Docs · <strong>{recordsCount}</strong> Records ·{' '}
            <strong>{billsCount}</strong> Bills · <strong>{custCount}</strong> Customers ·{' '}
            <strong>{historyCount}</strong> History
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Sab IndexedDB mein sirf is browser mein hai</div>
        </div>

        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-slate-400">Print Calibration</div>
          <div className="text-sm text-cyan-300 font-mono mt-1.5">
            X: {calibration.scaleX}× · Y: {calibration.scaleY}×
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Photo Studio → Calibration se badlein</div>
        </div>
      </div>

      {/* Backup Export & Restore */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="glass-panel rounded-2xl p-5 space-y-5">
          <div>
            <h3 className="font-bold text-white font-display flex items-center gap-2">
              <Download className="w-5 h-5 text-cyan-300" /> Backup Download Karein
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Browser data saaf hone par sab mit sakta hai. Har hafte ek backup file apne computer ya pendrive mein rakhein.
            </p>
          </div>

          <button onClick={handlePlainBackup} disabled={busy} className="btn-secondary w-full">
            <Download className="w-4 h-4 text-cyan-300" /> Normal JSON Backup Download Karein
          </button>

          <form onSubmit={handleEncryptedBackup} className="p-4 rounded-xl bg-slate-900/70 border border-emerald-500/25 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
              <ShieldCheck className="w-4 h-4" /> Password-Encrypted Backup (Recommended)
            </div>
            <p className="text-[11px] text-slate-400">
              AES-GCM encryption se file band hogi. <strong>Dhyan dein:</strong> Password bhool gaye to file kabhi nahi khulegi!
            </p>
            <input
              type="password"
              className="input-field"
              placeholder="Backup Password (min 4 akshar)"
              value={encPassword}
              onChange={(e) => setEncPassword(e.target.value)}
            />
            <button type="submit" disabled={busy || encPassword.length < 4} className="btn-primary w-full text-sm">
              <KeyRound className="w-4 h-4" /> Encrypted Backup Download
            </button>
          </form>
        </div>

        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <div>
            <h3 className="font-bold text-white font-display flex items-center gap-2">
              <Upload className="w-5 h-5 text-violet-300" /> Backup Wapas Laayein (Restore)
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Naya JSON backup, Encrypted backup (<code>.lphbak.json</code>), ya purani HTML file ka backup — teeno chalenge!
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <button
              onClick={() => setRestoreMode('merge')}
              className={`py-2.5 rounded-xl border cursor-pointer ${
                restoreMode === 'merge' ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200' : 'bg-slate-900 border-slate-700 text-slate-300'
              }`}
            >
              Merge (Purana data rakhein)
            </button>
            <button
              onClick={() => setRestoreMode('replace')}
              className={`py-2.5 rounded-xl border cursor-pointer ${
                restoreMode === 'replace' ? 'bg-amber-500/20 border-amber-400 text-amber-200' : 'bg-slate-900 border-slate-700 text-slate-300'
              }`}
            >
              Replace (Sab badal dein)
            </button>
          </div>

          <input
            ref={restoreInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => handleRestoreFile(e.target.files?.[0])}
          />
          <button onClick={() => restoreInputRef.current?.click()} disabled={busy} className="btn-primary w-full">
            <Upload className="w-4 h-4" /> Backup File Chunein
          </button>

          {pendingEncryptedText && (
            <form onSubmit={handleDecryptRestore} className="p-4 rounded-xl bg-slate-900/90 border border-cyan-500/40 space-y-3">
              <p className="text-xs text-cyan-200 font-medium">Encrypted backup unlock karne ke liye password daalein:</p>
              <input
                type="password"
                className="input-field"
                value={decryptPassword}
                onChange={(e) => setDecryptPassword(e.target.value)}
                placeholder="Password"
                autoFocus
              />
              <div className="flex gap-2">
                <button type="button" onClick={() => setPendingEncryptedText(null)} className="btn-secondary flex-1 text-xs">
                  Cancel
                </button>
                <button type="submit" disabled={busy || !decryptPassword} className="btn-primary flex-1 text-xs">
                  <Unlock className="w-3.5 h-3.5" /> Decrypt & Restore
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* PIN Lock & Danger Zone */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-white font-display flex items-center gap-2">
              <Lock className="w-5 h-5 text-cyan-300" /> App PIN Lock
            </h3>
            <span className={`text-xs px-2.5 py-0.5 rounded-full border ${pinHash ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300' : 'bg-slate-800 border-slate-700 text-slate-400'}`}>
              {pinHash ? 'Enabled' : 'Disabled'}
            </span>
          </div>

          <div className="flex items-start gap-2 text-xs text-amber-200/85 bg-amber-500/10 border border-amber-500/25 p-3 rounded-xl">
            <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>
              <strong>Zaroori jaankari:</strong> PIN lock sirf screen band rakhta hai; yeh encryption nahi hai. Computer par apna Windows/Mac login password zaroor rakhein.
            </span>
          </div>

          <form onSubmit={handleSetPin} className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <input
                type="password"
                inputMode="numeric"
                className="input-field"
                placeholder="Naya PIN (4+ ank)"
                value={newPin}
                onChange={(e) => setNewPin(e.target.value)}
              />
              <input
                type="password"
                inputMode="numeric"
                className="input-field"
                placeholder="PIN Confirm karein"
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value)}
              />
            </div>
            <div className="flex gap-2">
              <button type="submit" className="btn-primary flex-1 text-sm">
                {pinHash ? 'PIN Badlein' : 'PIN Set Karein'}
              </button>
              {pinHash && (
                <button type="button" onClick={handleRemovePin} className="btn-secondary text-sm text-rose-300">
                  PIN Hatayein
                </button>
              )}
            </div>
          </form>
        </div>

        <div className="glass-panel rounded-2xl p-5 space-y-4 border border-rose-500/20 flex flex-col justify-between">
          <div>
            <h3 className="font-bold text-rose-300 font-display flex items-center gap-2">
              <Trash2 className="w-5 h-5" /> Danger Zone
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Agar naye computer par shift kar rahe hain ya sab test data hatana hai, toh pehle backup download karein aur phir data saaf karein.
            </p>
          </div>
          <button onClick={handleWipeAll} className="btn-danger w-full text-sm">
            <Trash2 className="w-4 h-4" /> Saara Data Clear Karein
          </button>
        </div>
      </div>
    </div>
  );
}
