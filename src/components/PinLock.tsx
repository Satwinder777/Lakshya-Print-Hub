import { useState, type FormEvent } from 'react';
import { Lock, ShieldAlert } from 'lucide-react';
import { hashPin } from '../utils/crypto';

interface PinLockProps {
  expectedHash: string;
  onUnlock: () => void;
}

export function PinLock({ expectedHash, onUnlock }: PinLockProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const h = await hashPin(pin);
      if (h === expectedHash) {
        onUnlock();
      } else {
        setError('Galat PIN. Dobara koshish karein.');
        setPin('');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#070b14]">
      <div className="w-full max-w-sm glass-panel rounded-2xl p-6 border border-cyan-500/30 text-center">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-cyan-500/20 to-violet-500/20 border border-cyan-400/40 flex items-center justify-center mb-4">
          <Lock className="w-7 h-7 text-cyan-300" />
        </div>
        <h2 className="text-xl font-bold text-white font-display">Lakshya Print Hub Locked</h2>
        <p className="text-sm text-slate-400 mt-1">Panel kholne ke liye apna PIN daalein</p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3">
          <input
            type="password"
            inputMode="numeric"
            autoFocus
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="••••"
            className="input-field text-center text-2xl tracking-[0.45em]"
          />
          {error && <p className="text-xs text-rose-400">{error}</p>}
          <button type="submit" disabled={busy || pin.length < 4} className="btn-primary w-full">
            Unlock Panel
          </button>
        </form>

        <div className="mt-5 flex items-start gap-2 text-left text-[11px] text-amber-200/80 bg-amber-500/10 border border-amber-500/25 rounded-xl p-3">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
          <span>
            PIN lock sirf screen band rakhta hai — yeh file encryption nahi hai. Suraksha ke liye Backup tab mein
            <strong> Encrypted Backup</strong> aur computer password use karein.
          </span>
        </div>
      </div>
    </div>
  );
}
