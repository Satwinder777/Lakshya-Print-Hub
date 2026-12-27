import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Download, Plus, Search, Trash2, Edit3 } from 'lucide-react';
import { db, logActivity } from '../db/database';
import { RECORD_STATUSES, type RecordEntry, type RecordStatus } from '../types';
import { recordsToCsv } from '../utils/csv';
import { downloadBlob, formatDate, formatINR, monthKey } from '../utils/format';
import { RecordEntryModal } from '../components/RecordEntryModal';
import { useToast } from '../components/Toast';

export function Records() {
  const { showToast } = useToast();
  const records = useLiveQuery(() => db.records.orderBy('date').reverse().toArray(), []) ?? [];

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [sourceFilter, setSourceFilter] = useState<string>('ALL');
  const [selectedMonth, setSelectedMonth] = useState<string>('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RecordEntry | null>(null);

  const months = useMemo(() => {
    const set = new Set<string>();
    for (const r of records) {
      const m = monthKey(r.date);
      if (m) set.add(m);
    }
    return Array.from(set).sort().reverse();
  }, [records]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return records.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (sourceFilter !== 'ALL' && r.source !== sourceFilter) return false;
      if (selectedMonth !== 'ALL' && monthKey(r.date) !== selectedMonth) return false;
      if (q) {
        const hay = `${r.jobNumber} ${r.name} ${r.task} ${r.note ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [records, query, statusFilter, sourceFilter, selectedMonth]);

  const totalAmount = filtered.reduce((s, r) => s + (r.amount ?? 0), 0);
  const totalCopies = filtered.reduce((s, r) => s + (r.copies ?? 0), 0);

  const updateStatus = async (id: string, status: RecordStatus) => {
    const rec = await db.records.get(id);
    await db.records.update(id, { status, updatedAt: new Date().toISOString() });
    await logActivity({
      kind: 'record',
      action: `${rec?.jobNumber ?? 'Job'} status → ${status}`,
      detail: rec ? `${rec.name} · ${rec.task}` : undefined,
      page: 'records',
    });
    showToast(`Status "${status}" update ho gaya`);
  };

  const handleDelete = async (entry: RecordEntry) => {
    if (!confirm(`${entry.jobNumber} (${entry.name}) delete karein?`)) return;
    await db.records.delete(entry.id);
    await logActivity({
      kind: 'record',
      action: `${entry.jobNumber} delete hua`,
      detail: `${entry.name} · ${entry.task}`,
      page: 'records',
    });
    showToast(`${entry.jobNumber} delete ho gaya`, 'info');
  };

  const handleExportCsv = () => {
    const csv = recordsToCsv(filtered);
    const label = selectedMonth === 'ALL' ? 'all' : selectedMonth;
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), `lakshya-records-${label}.csv`);
    showToast(`CSV download ho gaya (${filtered.length} entries)`);
  };

  return (
    <div className="space-y-5">
      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="glass-card rounded-2xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-slate-400">Entries</div>
          <div className="text-2xl font-bold text-white font-display mt-1">{filtered.length}</div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-slate-400">Total Copies</div>
          <div className="text-2xl font-bold text-cyan-300 font-display mt-1">{totalCopies}</div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-slate-400">Total Amount</div>
          <div className="text-2xl font-bold text-emerald-300 font-display mt-1">{formatINR(totalAmount)}</div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-slate-400">Open Jobs</div>
          <div className="text-2xl font-bold text-amber-300 font-display mt-1">
            {filtered.filter((r) => r.status === 'Pending' || r.status === 'Taiyaar').length}
          </div>
        </div>
      </div>

      {/* Filters & Actions */}
      <div className="glass-panel rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-400">
            Panel ke kaam apne aap darj hote hain. Claude chat ke kaam <strong className="text-white">Add Entry</strong> se jodein.
          </p>
          <div className="flex flex-wrap gap-2">
            <button onClick={handleExportCsv} className="btn-secondary text-sm" disabled={filtered.length === 0}>
              <Download className="w-4 h-4 text-emerald-300" />
              CSV Download
            </button>
            <button
              onClick={() => {
                setEditing(null);
                setModalOpen(true);
              }}
              className="btn-primary text-sm"
            >
              <Plus className="w-4 h-4" />
              Add Entry
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              className="input-field !pl-10"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="JOB number, naam, task..."
            />
          </div>
          <select className="input-field" value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)}>
            <option value="ALL">Sab Mahine (All Months)</option>
            {months.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
          <select className="input-field" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="ALL">Sab Status</option>
            {RECORD_STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <select className="input-field" value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)}>
            <option value="ALL">Panel + Claude</option>
            <option value="Panel">Sirf Panel</option>
            <option value="Claude">Sirf Claude</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-400">
            Koi record nahi mila. Naya kaam karein ya Add Entry dabayein.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[760px]">
              <thead className="bg-slate-900/80 text-[11px] uppercase tracking-wider text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-3 px-4 text-left">Job #</th>
                  <th className="py-3 px-3 text-left">Tareekh</th>
                  <th className="py-3 px-3 text-left">Naam</th>
                  <th className="py-3 px-3 text-left">Task</th>
                  <th className="py-3 px-3 text-center">Copies</th>
                  <th className="py-3 px-3 text-left">Kahan Bana</th>
                  <th className="py-3 px-3 text-left">Status</th>
                  <th className="py-3 px-3 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-800/35">
                    <td className="py-3 px-4 font-mono text-xs text-cyan-300 font-semibold">{r.jobNumber}</td>
                    <td className="py-3 px-3 text-slate-300 whitespace-nowrap">{formatDate(r.date)}</td>
                    <td className="py-3 px-3 text-white font-medium">{r.name}</td>
                    <td className="py-3 px-3 text-slate-200">
                      <div>{r.task}</div>
                      {r.note && <div className="text-[11px] text-slate-500">{r.note}</div>}
                    </td>
                    <td className="py-3 px-3 text-center text-slate-200">{r.copies}</td>
                    <td className="py-3 px-3">
                      <span
                        className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${
                          r.source === 'Claude'
                            ? 'bg-violet-500/15 border-violet-500/35 text-violet-300'
                            : 'bg-cyan-500/15 border-cyan-500/35 text-cyan-300'
                        }`}
                      >
                        {r.source}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <select
                        value={r.status}
                        onChange={(e) => updateStatus(r.id, e.target.value as RecordStatus)}
                        className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 focus:border-cyan-400 outline-none"
                      >
                        {RECORD_STATUSES.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-3 text-right font-medium text-emerald-300 whitespace-nowrap">
                      {formatINR(r.amount)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        onClick={() => {
                          setEditing(r);
                          setModalOpen(true);
                        }}
                        className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-300 cursor-pointer mr-1"
                        title="Edit"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(r)}
                        className="p-1.5 rounded-lg hover:bg-rose-500/20 text-rose-400 cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <RecordEntryModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        editing={editing}
        defaultSource="Claude"
      />
    </div>
  );
}
