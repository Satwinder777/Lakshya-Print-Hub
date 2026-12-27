import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from './Modal';
import { createRecord, db } from '../db/database';
import { RECORD_STATUSES, type RecordEntry, type RecordSource, type RecordStatus } from '../types';
import { todayInputDate } from '../utils/format';
import { useToast } from './Toast';

interface RecordEntryModalProps {
  open: boolean;
  onClose: () => void;
  editing?: RecordEntry | null;
  defaultSource?: RecordSource;
}

export function RecordEntryModal({ open, onClose, editing, defaultSource = 'Claude' }: RecordEntryModalProps) {
  const { showToast } = useToast();
  const [name, setName] = useState('');
  const [task, setTask] = useState('');
  const [copies, setCopies] = useState('1');
  const [source, setSource] = useState<RecordSource>(defaultSource);
  const [status, setStatus] = useState<RecordStatus>('Pending');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayInputDate());
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setName(editing.name);
      setTask(editing.task);
      setCopies(String(editing.copies));
      setSource(editing.source);
      setStatus(editing.status);
      setAmount(editing.amount !== undefined ? String(editing.amount) : '');
      setDate(editing.date.slice(0, 10));
      setNote(editing.note ?? '');
    } else {
      setName('');
      setTask('');
      setCopies('1');
      setSource(defaultSource);
      setStatus('Pending');
      setAmount('');
      setDate(todayInputDate());
      setNote('');
    }
  }, [open, editing, defaultSource]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!task.trim()) return;
    setSaving(true);
    try {
      const isoDate = new Date(`${date}T12:00:00`).toISOString();
      if (editing) {
        await db.records.update(editing.id, {
          name: name.trim() || 'Walk-in',
          task: task.trim(),
          copies: Math.max(1, Number(copies) || 1),
          source,
          status,
          amount: amount.trim() !== '' ? Number(amount) : undefined,
          date: isoDate,
          note: note.trim() || undefined,
          updatedAt: new Date().toISOString(),
        });
        showToast(`${editing.jobNumber} update ho gaya`);
      } else {
        const entry = await createRecord({
          name: name.trim() || 'Walk-in',
          task: task.trim(),
          copies: Math.max(1, Number(copies) || 1),
          source,
          status,
          amount: amount.trim() !== '' ? Number(amount) : undefined,
          date: isoDate,
          note: note.trim() || undefined,
        });
        showToast(`Nayi entry ban gayi: ${entry.jobNumber}`);
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? `Edit Entry (${editing.jobNumber})` : 'Nayi Record Entry Jodein'}
      subtitle="Panel ya Claude chat mein bana koi bhi kaam yahan darj karein"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs text-slate-400 block mb-1">Naam / Customer</label>
            <input
              className="input-field"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Ramesh Kumar"
              required
            />
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Tareekh (Date)</label>
            <input type="date" className="input-field" value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>
        </div>

        <div>
          <label className="text-xs text-slate-400 block mb-1">Task / Kaam *</label>
          <input
            className="input-field"
            value={task}
            onChange={(e) => setTask(e.target.value)}
            placeholder="e.g. Passport photo, Leave letter, Aadhaar copy"
            required
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="text-xs text-slate-400 block mb-1">Copies</label>
            <input
              type="number"
              min={1}
              className="input-field"
              value={copies}
              onChange={(e) => setCopies(e.target.value)}
            />
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Kahan Bana</label>
            <select
              className="input-field"
              value={source}
              onChange={(e) => setSource(e.target.value as RecordSource)}
            >
              <option value="Panel">Panel</option>
              <option value="Claude">Claude</option>
            </select>
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Status</label>
            <select
              className="input-field"
              value={status}
              onChange={(e) => setStatus(e.target.value as RecordStatus)}
            >
              {RECORD_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Amount (₹)</label>
            <input
              type="number"
              min={0}
              step="0.01"
              className="input-field"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Optional"
            />
          </div>
        </div>

        <div>
          <label className="text-xs text-slate-400 block mb-1">Note (Optional)</label>
          <input
            className="input-field"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Paper size, extra instruction..."
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="btn-primary">
            {editing ? 'Update Karein' : 'Save Entry'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
