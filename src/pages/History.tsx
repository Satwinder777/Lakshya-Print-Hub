import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  History,
  Search,
  Trash2,
  FolderLock,
  Camera,
  CreditCard,
  FileText,
  Maximize2,
  Mail,
  Briefcase,
  ReceiptIndianRupee,
  Palette,
  ClipboardList,
  Printer,
  ShieldCheck,
  Cloud,
  Lock,
  ArrowRight,
} from 'lucide-react';
import { db } from '../db/database';
import type { ActivityKind, PageId } from '../types';
import { formatDateTime } from '../utils/format';
import { useToast } from '../components/Toast';

export const ACTIVITY_META: Record<
  ActivityKind,
  { label: string; color: string; bg: string; icon: React.ReactNode }
> = {
  vault: { label: 'Vault', color: 'text-violet-300', bg: 'bg-violet-500/15 border-violet-500/30', icon: <FolderLock className="w-4 h-4" /> },
  photo: { label: 'Photo', color: 'text-cyan-300', bg: 'bg-cyan-500/15 border-cyan-500/30', icon: <Camera className="w-4 h-4" /> },
  'id-copy': { label: 'ID Copy', color: 'text-indigo-300', bg: 'bg-indigo-500/15 border-indigo-500/30', icon: <CreditCard className="w-4 h-4" /> },
  pdf: { label: 'PDF', color: 'text-emerald-300', bg: 'bg-emerald-500/15 border-emerald-500/30', icon: <FileText className="w-4 h-4" /> },
  form: { label: 'Form', color: 'text-amber-300', bg: 'bg-amber-500/15 border-amber-500/30', icon: <Maximize2 className="w-4 h-4" /> },
  letter: { label: 'Letter', color: 'text-sky-300', bg: 'bg-sky-500/15 border-sky-500/30', icon: <Mail className="w-4 h-4" /> },
  resume: { label: 'Resume', color: 'text-blue-300', bg: 'bg-blue-500/15 border-blue-500/30', icon: <Briefcase className="w-4 h-4" /> },
  business: { label: 'Business', color: 'text-rose-300', bg: 'bg-rose-500/15 border-rose-500/30', icon: <ReceiptIndianRupee className="w-4 h-4" /> },
  design: { label: 'Design', color: 'text-fuchsia-300', bg: 'bg-fuchsia-500/15 border-fuchsia-500/30', icon: <Palette className="w-4 h-4" /> },
  record: { label: 'Record', color: 'text-teal-300', bg: 'bg-teal-500/15 border-teal-500/30', icon: <ClipboardList className="w-4 h-4" /> },
  print: { label: 'Print', color: 'text-amber-200', bg: 'bg-amber-500/15 border-amber-500/30', icon: <Printer className="w-4 h-4" /> },
  backup: { label: 'Backup', color: 'text-emerald-200', bg: 'bg-emerald-500/15 border-emerald-500/30', icon: <ShieldCheck className="w-4 h-4" /> },
  cloud: { label: 'Cloud Sync', color: 'text-sky-200', bg: 'bg-sky-500/15 border-sky-500/30', icon: <Cloud className="w-4 h-4" /> },
  security: { label: 'Security', color: 'text-cyan-200', bg: 'bg-cyan-500/15 border-cyan-500/30', icon: <Lock className="w-4 h-4" /> },
};

interface HistoryPageProps {
  onNavigate: (page: PageId) => void;
}

export function HistoryPage({ onNavigate }: HistoryPageProps) {
  const { showToast } = useToast();
  const logs = useLiveQuery(() => db.activityLog.orderBy('timestamp').reverse().toArray(), []) ?? [];
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<string>('ALL');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs.filter((item) => {
      if (kindFilter !== 'ALL' && item.kind !== kindFilter) return false;
      if (q) {
        const hay = `${item.action} ${item.detail ?? ''} ${item.kind}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [logs, query, kindFilter]);

  const clearHistory = async () => {
    if (!confirm('Poori Recent History saaf karein? (Documents aur Record Register safe rahenge)')) return;
    await db.activityLog.clear();
    showToast('Recent History clear ho gayi', 'info');
  };

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm text-slate-200">
              <strong className="text-cyan-300">{logs.length}</strong> actions logged · Jo bhi kaam panel mein hua, yahan dikhta hai.
            </p>
            <p className="text-[11px] text-slate-500">Latest 500 activities automatically saved locally.</p>
          </div>
          {logs.length > 0 && (
            <button onClick={clearHistory} className="btn-secondary text-xs text-rose-300">
              <Trash2 className="w-3.5 h-3.5" /> Clear Log
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-8 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              className="input-field !pl-10"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Activity dhoondhein (e.g. Passport, Backup, Aadhaar, INV-0001)..."
            />
          </div>
          <select className="input-field md:col-span-4" value={kindFilter} onChange={(e) => setKindFilter(e.target.value)}>
            <option value="ALL">Sab Categories ({logs.length})</option>
            {Object.entries(ACTIVITY_META).map(([k, meta]) => (
              <option key={k} value={k}>{meta.label}</option>
            ))}
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="glass-panel rounded-2xl p-12 text-center">
          <History className="w-12 h-12 text-slate-600 mx-auto mb-3" />
          <p className="text-slate-300 font-medium">Abhi koi activity nahi mili</p>
          <p className="text-xs text-slate-500 mt-1">
            Photo Studio, Vault, PDF Tools, Letters, Billing ya Backup use karte hi yahan timeline ban jayegi.
          </p>
        </div>
      ) : (
        <div className="glass-panel rounded-2xl divide-y divide-slate-800/75 overflow-hidden">
          {filtered.map((item) => {
            const meta = ACTIVITY_META[item.kind] ?? ACTIVITY_META.record;
            return (
              <div key={item.id} className="px-4 py-3.5 flex items-start justify-between gap-3 hover:bg-slate-800/30 transition">
                <div className="flex items-start gap-3 min-w-0">
                  <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${meta.bg} ${meta.color}`}>
                    {meta.icon}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-white leading-snug">{item.action}</div>
                    {item.detail && <div className="text-xs text-slate-400 mt-0.5">{item.detail}</div>}
                    <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-2">
                      <span className={`font-medium ${meta.color}`}>{meta.label}</span>
                      <span>·</span>
                      <span>{formatDateTime(item.timestamp)}</span>
                    </div>
                  </div>
                </div>
                {item.page && (
                  <button
                    onClick={() => onNavigate(item.page!)}
                    className="btn-secondary !min-h-[32px] !py-1 !px-2.5 text-[11px] shrink-0"
                  >
                    Open <ArrowRight className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
