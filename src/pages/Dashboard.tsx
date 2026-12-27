import { useLiveQuery } from 'dexie-react-hooks';
import {
  Camera,
  CreditCard,
  FileText,
  FolderLock,
  Mail,
  Maximize2,
  ReceiptIndianRupee,
  Printer,
  ClipboardList,
  Plus,
  ShieldCheck,
  Clock,
  CheckCircle2,
  IndianRupee,
  Briefcase,
  Palette,
  History,
  ArrowRight,
} from 'lucide-react';
import { db } from '../db/database';
import { StatCard } from '../components/StatCard';
import { ACTIVITY_META } from './History';
import type { PageId } from '../types';
import { formatDate, formatDateTime, formatINR, isToday, monthKey } from '../utils/format';

interface DashboardProps {
  onNavigate: (page: PageId) => void;
  onAddEntry: () => void;
}

const QUICK_TASKS: Array<{
  page: PageId;
  title: string;
  desc: string;
  icon: React.ReactNode;
  accent: string;
}> = [
  {
    page: 'photo-studio',
    title: 'Passport Photo',
    desc: '35×45 mm, 3–30 copies, 4×6 / A4',
    icon: <Camera className="w-6 h-6" />,
    accent: 'from-cyan-500/20 to-blue-600/10 border-cyan-400/35 text-cyan-200',
  },
  {
    page: 'id-copy',
    title: 'ID Copy (Aage-Peeche)',
    desc: 'Aadhaar, PAN, Voter ID ek A4 page par',
    icon: <CreditCard className="w-6 h-6" />,
    accent: 'from-violet-500/20 to-purple-600/10 border-violet-400/35 text-violet-200',
  },
  {
    page: 'pdf-tools',
    title: 'PDF Tools',
    desc: 'Photo→PDF, merge, split, compress',
    icon: <FileText className="w-6 h-6" />,
    accent: 'from-emerald-500/20 to-teal-600/10 border-emerald-400/35 text-emerald-200',
  },
  {
    page: 'form-tools',
    title: 'Form Photo / Sign',
    desc: 'Exact pixel & KB size resize',
    icon: <Maximize2 className="w-6 h-6" />,
    accent: 'from-amber-500/20 to-orange-600/10 border-amber-400/35 text-amber-200',
  },
  {
    page: 'letters',
    title: 'Letters & Affidavit',
    desc: 'Hindi / English ready templates',
    icon: <Mail className="w-6 h-6" />,
    accent: 'from-sky-500/20 to-indigo-600/10 border-sky-400/35 text-sky-200',
  },
  {
    page: 'business',
    title: 'Bill & Receipt',
    desc: 'Auto number, rate list, kamai',
    icon: <ReceiptIndianRupee className="w-6 h-6" />,
    accent: 'from-rose-500/20 to-pink-600/10 border-rose-400/35 text-rose-200',
  },
  {
    page: 'resume',
    title: 'Resume & Cover',
    desc: 'Job resume & project cover page',
    icon: <Briefcase className="w-6 h-6" />,
    accent: 'from-blue-500/20 to-cyan-600/10 border-blue-400/35 text-blue-200',
  },
  {
    page: 'design',
    title: 'Poster & Card',
    desc: 'Notice, invitation, ID, certificate',
    icon: <Palette className="w-6 h-6" />,
    accent: 'from-fuchsia-500/20 to-violet-600/10 border-fuchsia-400/35 text-fuchsia-200',
  },
];

export function Dashboard({ onNavigate, onAddEntry }: DashboardProps) {
  const records = useLiveQuery(() => db.records.orderBy('createdAt').reverse().toArray(), []) ?? [];
  const activity = useLiveQuery(() => db.activityLog.orderBy('timestamp').reverse().limit(8).toArray(), []) ?? [];
  const docsCount = useLiveQuery(() => db.documents.count(), []) ?? 0;
  const queuedCount = useLiveQuery(() => db.printQueue.where('status').equals('Queued').count(), []) ?? 0;
  const bills = useLiveQuery(() => db.bills.toArray(), []) ?? [];

  const todayRecords = records.filter((r) => isToday(r.date));
  const pendingRecords = records.filter((r) => r.status === 'Pending' || r.status === 'Taiyaar');
  const currentMonth = monthKey(new Date().toISOString());
  const monthlyIncomeFromBills = bills
    .filter((b) => b.type !== 'Quotation' && monthKey(b.date) === currentMonth)
    .reduce((sum, b) => sum + b.total, 0);
  const monthlyIncomeFromRecords = records
    .filter((r) => monthKey(r.date) === currentMonth && !bills.some((b) => b.recordId === r.id))
    .reduce((sum, r) => sum + (r.amount ?? 0), 0);
  const monthlyTotal = monthlyIncomeFromBills + monthlyIncomeFromRecords;

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="glass-panel rounded-3xl p-5 sm:p-7 border border-cyan-500/25 relative overflow-hidden">
        <div className="absolute -right-12 -top-12 w-60 h-60 rounded-full bg-cyan-500/14 blur-3xl pointer-events-none" />
        <div className="absolute right-24 -bottom-16 w-52 h-52 rounded-full bg-violet-500/16 blur-3xl pointer-events-none" />
        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-cyan-300 bg-cyan-500/10 border border-cyan-400/25 rounded-full px-3 py-1">
              <ShieldCheck className="w-3.5 h-3.5" /> 100% Browser Private · HP Smart Tank 670 Ready
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-white mt-3 font-display tracking-tight">
              Namaste! Aaj ka kaam shuru karein
            </h1>
            <p className="text-sm text-slate-300 mt-1 max-w-2xl">
              Documents aapke computer ke browser mein hi surakshit save hote hain. File taiyaar hote hi Print button dabakar seedha HP printer se print karein.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <button onClick={() => onNavigate('vault')} className="btn-secondary">
              <FolderLock className="w-4 h-4 text-cyan-300" />
              Doc Upload Karein
            </button>
            <button onClick={onAddEntry} className="btn-primary">
              <Plus className="w-4 h-4" />
              Claude / Naya Entry
            </button>
          </div>
        </div>
      </section>

      {/* Stats Grid */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatCard
          label="Aaj ke Kaam"
          value={todayRecords.length}
          sublabel="Today's entries"
          icon={<Clock className="w-5 h-5 text-cyan-300" />}
          accent="cyan"
          onClick={() => onNavigate('records')}
        />
        <StatCard
          label="Pending Print"
          value={queuedCount + pendingRecords.length}
          sublabel={`${queuedCount} queue · ${pendingRecords.length} open jobs`}
          icon={<Printer className="w-5 h-5 text-amber-300" />}
          accent="amber"
          onClick={() => onNavigate('print-queue')}
        />
        <StatCard
          label="Vault Documents"
          value={docsCount}
          sublabel="Saved locally"
          icon={<FolderLock className="w-5 h-5 text-violet-300" />}
          accent="violet"
          onClick={() => onNavigate('vault')}
        />
        <StatCard
          label="Mahine ki Kamai"
          value={formatINR(monthlyTotal)}
          sublabel="Current month total"
          icon={<IndianRupee className="w-5 h-5 text-emerald-300" />}
          accent="emerald"
          onClick={() => onNavigate('business')}
        />
      </section>

      {/* Big "Naya Kaam" Buttons */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-base sm:text-lg font-bold text-white font-display">
            Naya Kaam (Quick Start)
          </h3>
          <span className="text-xs text-slate-400">Tip: <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300">Ctrl+K</kbd> se kuch bhi dhoondhein</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {QUICK_TASKS.map((t) => (
            <button
              key={t.page}
              onClick={() => onNavigate(t.page)}
              className={`group text-left p-4 rounded-2xl bg-gradient-to-br border transition hover:-translate-y-0.5 hover:shadow-xl cursor-pointer ${t.accent}`}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="w-11 h-11 rounded-xl bg-slate-950/55 border border-white/10 flex items-center justify-center group-hover:scale-105 transition">
                  {t.icon}
                </div>
                <ArrowRight className="w-4 h-4 opacity-0 -translate-x-1 group-hover:opacity-80 group-hover:translate-x-0 transition" />
              </div>
              <div className="font-semibold text-white text-base leading-tight">{t.title}</div>
              <div className="text-xs text-slate-300/85 mt-1 leading-snug">{t.desc}</div>
            </button>
          ))}
        </div>
      </section>

      {/* Recent History Activity + Recent Jobs */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Recent History Timeline */}
        <div className="lg:col-span-5 glass-panel rounded-2xl p-4 sm:p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-bold text-white font-display flex items-center gap-2">
              <History className="w-5 h-5 text-violet-300" />
              Recent History (Jo Perform Hua)
            </h3>
            <button onClick={() => onNavigate('history')} className="text-xs text-cyan-300 hover:underline cursor-pointer">
              Poori History →
            </button>
          </div>

          {activity.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400 flex-1 flex items-center justify-center">
              Jo bhi kaam panel mein perform hoga — upload, photo print, PDF, bill ya backup — uski timeline yahan dikhegi.
            </div>
          ) : (
            <div className="space-y-2.5">
              {activity.map((a) => {
                const meta = ACTIVITY_META[a.kind] ?? ACTIVITY_META.record;
                return (
                  <button
                    key={a.id}
                    onClick={() => a.page && onNavigate(a.page)}
                    className="w-full text-left flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-900/55 hover:bg-slate-800/70 border border-slate-800/80 transition cursor-pointer"
                  >
                    <div className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${meta.bg} ${meta.color}`}>
                      {meta.icon}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-white truncate">{a.action}</div>
                      {a.detail && <div className="text-[11px] text-slate-400 truncate">{a.detail}</div>}
                      <div className="text-[10px] text-slate-500 mt-0.5">{formatDateTime(a.timestamp)}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent Register Table */}
        <div className="lg:col-span-7 glass-panel rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-white font-display flex items-center gap-2">
                <ClipboardList className="w-5 h-5 text-cyan-300" />
                Haal ke Kaam (Record Register)
              </h3>
              <button onClick={() => onNavigate('records')} className="text-xs text-cyan-300 hover:underline cursor-pointer">
                Sab dekhein →
              </button>
            </div>

            {records.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-400">
                Abhi koi entry nahi hai. Photo Studio ya ID Copy chalane par yahan apne aap entry ban jayegi!
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-[11px] uppercase tracking-wider text-slate-400 border-b border-slate-800">
                      <th className="py-2 pr-3">Job</th>
                      <th className="py-2 pr-3">Naam</th>
                      <th className="py-2 pr-3">Task</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {records.slice(0, 6).map((r) => (
                      <tr key={r.id} className="hover:bg-slate-800/30">
                        <td className="py-2.5 pr-3 font-mono text-xs text-cyan-300">{r.jobNumber}</td>
                        <td className="py-2.5 pr-3 text-white font-medium">{r.name}</td>
                        <td className="py-2.5 pr-3 text-slate-300">{r.task}</td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                              r.status === 'De diya'
                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                : r.status === 'Printed'
                                  ? 'bg-blue-500/15 text-blue-300 border-blue-500/30'
                                  : r.status === 'Taiyaar'
                                    ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                                    : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                            }`}
                          >
                            {r.status}
                          </span>
                        </td>
                        <td className="py-2.5 text-right text-slate-200">{formatINR(r.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-slate-300">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>HP 670 Tip: <strong>Scale 100%</strong> rakhein, 4×6 glossy par <strong>35×45 mm</strong> naap lein.</span>
            </div>
            <button onClick={() => onNavigate('guide')} className="text-cyan-300 hover:underline cursor-pointer">
              Guide ({formatDate(new Date().toISOString())}) →
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
