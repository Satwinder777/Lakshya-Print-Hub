import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Search, ArrowRight, FileText, ClipboardList, Plus, X } from 'lucide-react';
import { db } from '../db/database';
import type { PageId } from '../types';
import { NAV_ITEMS } from './Layout';
import { formatDate } from '../utils/format';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (page: PageId) => void;
  onAddEntry: () => void;
}

export function CommandPalette({ open, onClose, onNavigate, onAddEntry }: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const docs = useLiveQuery(() => db.documents.orderBy('createdAt').reverse().limit(100).toArray(), []) ?? [];
  const records = useLiveQuery(() => db.records.orderBy('createdAt').reverse().limit(100).toArray(), []) ?? [];

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  const q = query.trim().toLowerCase();

  const matchedPages = useMemo(
    () =>
      NAV_ITEMS.filter((n) => !q || `${n.label} ${n.sub}`.toLowerCase().includes(q)).slice(0, q ? 8 : 6),
    [q],
  );

  const matchedDocs = useMemo(
    () =>
      q
        ? docs
            .filter((d) => `${d.name} ${d.category} ${d.labels.join(' ')}`.toLowerCase().includes(q))
            .slice(0, 5)
        : [],
    [docs, q],
  );

  const matchedRecords = useMemo(
    () =>
      q
        ? records
            .filter((r) => `${r.jobNumber} ${r.name} ${r.task}`.toLowerCase().includes(q))
            .slice(0, 5)
        : [],
    [records, q],
  );

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[95] flex items-start justify-center pt-[10vh] px-4 no-print">
      <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={onClose} />
      <div
        className="relative w-full max-w-xl glass-panel rounded-2xl border border-cyan-400/35 overflow-hidden shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-label="Quick Search"
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-700/70">
          <Search className="w-5 h-5 text-cyan-300 shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Feature, document, ya JOB number dhoondhein..."
            className="flex-1 bg-transparent text-white placeholder:text-slate-500 outline-none text-sm"
          />
          <button onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer" aria-label="Close search">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-3 space-y-4">
          {/* Quick Action */}
          <button
            onClick={() => {
              onClose();
              onAddEntry();
            }}
            className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-cyan-500/12 border border-cyan-400/30 text-cyan-200 hover:bg-cyan-500/20 text-sm font-medium cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <Plus className="w-4 h-4" /> Nayi Entry Jodein (Claude / Panel)
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>

          {/* Screens */}
          {matchedPages.length > 0 && (
            <div className="space-y-1">
              <div className="px-2 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                Screens / Tools
              </div>
              {matchedPages.map((n) => (
                <button
                  key={n.id}
                  onClick={() => {
                    onNavigate(n.id);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-slate-800/80 text-left text-slate-200 cursor-pointer"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span className="text-cyan-300">{n.icon}</span>
                    <span className="truncate">
                      <span className="font-medium text-sm text-white">{n.label}</span>
                      <span className="text-xs text-slate-400 ml-2">{n.sub}</span>
                    </span>
                  </span>
                  <ArrowRight className="w-4 h-4 text-slate-500 shrink-0" />
                </button>
              ))}
            </div>
          )}

          {/* Documents */}
          {matchedDocs.length > 0 && (
            <div className="space-y-1">
              <div className="px-2 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                Vault Documents
              </div>
              {matchedDocs.map((d) => (
                <button
                  key={d.id}
                  onClick={() => {
                    onNavigate('vault');
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-slate-800/80 text-left text-sm cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <FileText className="w-4 h-4 text-violet-300 shrink-0" />
                    <span className="truncate text-white">{d.name}</span>
                  </span>
                  <span className="text-[11px] text-slate-400 shrink-0">{d.category}</span>
                </button>
              ))}
            </div>
          )}

          {/* Records */}
          {matchedRecords.length > 0 && (
            <div className="space-y-1">
              <div className="px-2 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                Record Register
              </div>
              {matchedRecords.map((r) => (
                <button
                  key={r.id}
                  onClick={() => {
                    onNavigate('records');
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-slate-800/80 text-left text-sm cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <ClipboardList className="w-4 h-4 text-emerald-300 shrink-0" />
                    <span className="font-mono text-xs text-cyan-300">{r.jobNumber}</span>
                    <span className="truncate text-white">{r.task}</span>
                  </span>
                  <span className="text-[11px] text-slate-400 shrink-0">{formatDate(r.date)}</span>
                </button>
              ))}
            </div>
          )}

          {q && matchedPages.length === 0 && matchedDocs.length === 0 && matchedRecords.length === 0 && (
            <div className="py-6 text-center text-sm text-slate-400">&quot;{query}&quot; ke liye kuch nahi mila.</div>
          )}
        </div>
        <div className="px-4 py-2 border-t border-slate-800 text-[11px] text-slate-500 flex items-center justify-between">
          <span>Shortcut: Ctrl+K / ⌘K</span>
          <span>Esc band karne ke liye</span>
        </div>
      </div>
    </div>
  );
}
