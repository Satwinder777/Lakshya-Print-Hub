import type { ReactNode } from 'react';

interface StatCardProps {
  label: string;
  value: string | number;
  sublabel?: string;
  icon: ReactNode;
  accent?: 'cyan' | 'blue' | 'violet' | 'emerald' | 'amber' | 'rose';
  onClick?: () => void;
}

const ACCENT_MAP = {
  cyan: 'from-cyan-500/18 to-cyan-500/5 border-cyan-500/25 text-cyan-300',
  blue: 'from-blue-500/18 to-blue-500/5 border-blue-500/25 text-blue-300',
  violet: 'from-violet-500/18 to-violet-500/5 border-violet-500/25 text-violet-300',
  emerald: 'from-emerald-500/18 to-emerald-500/5 border-emerald-500/25 text-emerald-300',
  amber: 'from-amber-500/18 to-amber-500/5 border-amber-500/25 text-amber-300',
  rose: 'from-rose-500/18 to-rose-500/5 border-rose-500/25 text-rose-300',
};

export function StatCard({ label, value, sublabel, icon, accent = 'cyan', onClick }: StatCardProps) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      onClick={onClick}
      className={`text-left w-full rounded-2xl p-4 bg-gradient-to-br border backdrop-blur-md transition ${ACCENT_MAP[accent]} ${
        onClick ? 'cursor-pointer hover:scale-[1.015] active:scale-[0.99]' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">{label}</p>
          <p className="text-2xl sm:text-3xl font-bold text-white mt-1 font-display">{value}</p>
          {sublabel && <p className="text-xs text-slate-400 mt-1">{sublabel}</p>}
        </div>
        <div className="p-2.5 rounded-xl bg-slate-900/60 border border-white/10 shrink-0">{icon}</div>
      </div>
    </Tag>
  );
}
