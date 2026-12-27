import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Printer, Trash2, CheckCircle2, FileText, Download } from 'lucide-react';
import { db, logActivity } from '../db/database';
import type { PrintQueueItem } from '../types';
import { downloadDataUrl, formatDateTime } from '../utils/format';
import { useToast } from '../components/Toast';

export function PrintQueue() {
  const { showToast } = useToast();
  const items = useLiveQuery(() => db.printQueue.orderBy('createdAt').reverse().toArray(), []) ?? [];
  const [printingItem, setPrintingItem] = useState<PrintQueueItem | null>(null);

  const handlePrint = (item: PrintQueueItem) => {
    setPrintingItem(item);
    setTimeout(() => {
      window.print();
    }, 150);
  };

  const markPrinted = async (item: PrintQueueItem) => {
    await db.printQueue.update(item.id, { status: 'Printed' });
    if (item.recordId) {
      await db.records.update(item.recordId, { status: 'Printed', updatedAt: new Date().toISOString() });
    }
    await logActivity({
      kind: 'print',
      action: `Printed: ${item.title}`,
      detail: `${item.paperSize} · ${item.copies} cop${item.copies === 1 ? 'y' : 'ies'}`,
      page: 'print-queue',
    });
    showToast(`"${item.title}" Printed mark ho gaya`);
  };

  const updateCopies = async (id: string, copies: number) => {
    await db.printQueue.update(id, { copies: Math.max(1, Math.min(50, copies)) });
  };

  const updatePaper = async (id: string, paperSize: PrintQueueItem['paperSize']) => {
    await db.printQueue.update(id, { paperSize });
  };

  const queued = items.filter((i) => i.status === 'Queued');
  const printed = items.filter((i) => i.status === 'Printed');

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <p className="text-sm text-slate-200">
            <strong className="text-amber-300">{queued.length}</strong> pending print ·{' '}
            <strong className="text-emerald-300">{printed.length}</strong> printed
          </p>
          <p className="text-xs text-slate-400">
            Print window mein hamesha <strong>Scale: 100% / Actual size</strong> chunein (Fit to page band rakhein).
          </p>
        </div>
        {printed.length > 0 && (
          <button
            onClick={async () => {
              await db.printQueue.where('status').equals('Printed').delete();
              showToast('Printed history saaf ho gayi', 'info');
            }}
            className="btn-secondary text-xs"
          >
            Printed Saaf Karein
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="glass-panel rounded-2xl p-12 text-center text-sm text-slate-400 no-print">
          Print Queue abhi khali hai. Photo Studio, ID Copy ya Vault se koi bhi file yahan bhej sakte hain.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 no-print">
          {items.map((item) => {
            const isPdf = item.mimeType.includes('pdf');
            return (
              <div key={item.id} className="glass-card rounded-2xl overflow-hidden flex flex-col">
                <div className="h-44 bg-slate-950 flex items-center justify-center relative">
                  {isPdf ? (
                    <div className="flex flex-col items-center gap-2 text-rose-300">
                      <FileText className="w-12 h-12" />
                      <span className="text-xs">PDF File</span>
                    </div>
                  ) : (
                    <img src={item.dataUrl} alt={item.title} className="w-full h-full object-contain bg-white/95" />
                  )}
                  <span
                    className={`absolute top-2.5 right-2.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                      item.status === 'Printed'
                        ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                        : 'bg-amber-500/20 border-amber-400/40 text-amber-300'
                    }`}
                  >
                    {item.status}
                  </span>
                </div>

                <div className="p-4 flex-1 flex flex-col gap-3">
                  <div>
                    <h4 className="font-semibold text-white text-sm truncate">{item.title}</h4>
                    <p className="text-[11px] text-slate-400">{formatDateTime(item.createdAt)}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">Paper Size</label>
                      <select
                        value={item.paperSize}
                        onChange={(e) => updatePaper(item.id, e.target.value as PrintQueueItem['paperSize'])}
                        className="input-field !min-h-[36px] !py-1 text-xs"
                      >
                        <option value="4x6">4×6 Glossy</option>
                        <option value="A4">A4 Sheet</option>
                        <option value="Custom">Custom</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">Copies</label>
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={item.copies}
                        onChange={(e) => updateCopies(item.id, Number(e.target.value))}
                        className="input-field !min-h-[36px] !py-1 text-xs"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 mt-auto pt-2 border-t border-slate-800/70">
                    {!isPdf ? (
                      <button onClick={() => handlePrint(item)} className="btn-primary flex-1 !min-h-[38px] text-xs">
                        <Printer className="w-4 h-4" /> Print
                      </button>
                    ) : (
                      <button
                        onClick={() => downloadDataUrl(item.dataUrl, `${item.title}.pdf`)}
                        className="btn-primary flex-1 !min-h-[38px] text-xs"
                      >
                        <Download className="w-4 h-4" /> Download PDF
                      </button>
                    )}
                    {item.status === 'Queued' && (
                      <button
                        onClick={() => markPrinted(item)}
                        className="btn-secondary !min-h-[38px] !px-2.5 text-emerald-300"
                        title="Mark Printed"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      onClick={() => db.printQueue.delete(item.id)}
                      className="btn-secondary !min-h-[38px] !px-2.5 text-rose-400"
                      title="Remove"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Hidden Print Surface */}
      {printingItem && !printingItem.mimeType.includes('pdf') && (
        <div className="hidden print:block print-surface">
          <img
            src={printingItem.dataUrl}
            alt={printingItem.title}
            style={{
              width: printingItem.paperSize === '4x6' ? '101.6mm' : '210mm',
              height: 'auto',
              display: 'block',
            }}
          />
        </div>
      )}
    </div>
  );
}
