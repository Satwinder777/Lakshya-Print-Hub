import Dexie, { type Table } from 'dexie';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_LABELS,
  type ActivityKind,
  type ActivityLogItem,
  type AppSetting,
  type BillItem,
  type BillType,
  type CategoryItem,
  type CustomerItem,
  type DocumentItem,
  type LabelItem,
  type PageId,
  type PrintQueueItem,
  type RateItem,
  type RecordEntry,
  type RecordSource,
  type RecordStatus,
} from '../types';
import { DEFAULT_RATES } from '../data/templates';
import { nextJobNumberFromExisting, uid } from '../utils/format';
import { scheduleAutoCloudSync } from '../utils/autoSync';

export class PrintHubDB extends Dexie {
  categories!: Table<CategoryItem, string>;
  labels!: Table<LabelItem, string>;
  documents!: Table<DocumentItem, string>;
  records!: Table<RecordEntry, string>;
  printQueue!: Table<PrintQueueItem, string>;
  customers!: Table<CustomerItem, string>;
  rates!: Table<RateItem, string>;
  bills!: Table<BillItem, string>;
  settings!: Table<AppSetting, string>;
  activityLog!: Table<ActivityLogItem, string>;

  constructor() {
    super('LakshyaPrintHubDB');
    this.version(1).stores({
      categories: 'id, name, createdAt',
      labels: 'id, name, createdAt',
      documents: 'id, name, category, createdAt, updatedAt',
      records: 'id, jobNumber, date, name, status, source, customerId, createdAt',
      printQueue: 'id, status, createdAt',
      customers: 'id, name, phone, createdAt',
      rates: 'id, task, category',
      bills: 'id, billNumber, type, date, customerId, createdAt',
      settings: 'key',
    });
    this.version(2).stores({
      categories: 'id, name, createdAt',
      labels: 'id, name, createdAt',
      documents: 'id, name, category, createdAt, updatedAt',
      records: 'id, jobNumber, date, name, status, source, customerId, createdAt',
      printQueue: 'id, status, createdAt',
      customers: 'id, name, phone, createdAt',
      rates: 'id, task, category',
      bills: 'id, billNumber, type, date, customerId, createdAt',
      settings: 'key',
      activityLog: 'id, kind, page, timestamp',
    });
  }
}

export const db = new PrintHubDB();

let seededPromise: Promise<void> | null = null;

export async function ensureSeedData(): Promise<void> {
  if (seededPromise) return seededPromise;
  seededPromise = (async () => {
    const now = new Date().toISOString();
    const catCount = await db.categories.count();
    if (catCount === 0) {
      await db.categories.bulkPut(
        DEFAULT_CATEGORIES.map((c, idx) => ({
          id: `cat_def_${idx + 1}`,
          name: c.name,
          color: c.color,
          isDefault: true,
          createdAt: now,
        })),
      );
    }

    const labelCount = await db.labels.count();
    if (labelCount === 0) {
      await db.labels.bulkPut(
        DEFAULT_LABELS.map((l, idx) => ({
          id: `lbl_def_${idx + 1}`,
          name: l.name,
          color: l.color,
          isDefault: true,
          createdAt: now,
        })),
      );
    }

    const rateCount = await db.rates.count();
    if (rateCount === 0) {
      await db.rates.bulkPut(
        DEFAULT_RATES.map((r, idx) => ({
          id: `rate_def_${idx + 1}`,
          ...r,
        })),
      );
    }
  })();
  return seededPromise;
}

export async function getSetting(key: string): Promise<string | null> {
  const row = await db.settings.get(key);
  return row ? row.value : null;
}

export async function setSetting(key: string, value: string): Promise<void> {
  await db.settings.put({ key, value });
}

export async function deleteSetting(key: string): Promise<void> {
  await db.settings.delete(key);
}

export async function logActivity(input: {
  kind: ActivityKind;
  action: string;
  detail?: string;
  page?: PageId;
}): Promise<ActivityLogItem> {
  const item: ActivityLogItem = {
    id: uid('act'),
    kind: input.kind,
    action: input.action,
    detail: input.detail?.trim() || undefined,
    page: input.page,
    timestamp: new Date().toISOString(),
  };
  await db.activityLog.put(item);
  // Keep latest 500 entries so IndexedDB stays fast and compact
  const count = await db.activityLog.count();
  if (count > 500) {
    const oldest = await db.activityLog.orderBy('timestamp').limit(count - 500).primaryKeys();
    await db.activityLog.bulkDelete(oldest);
  }
  // Automatically sync every event to encrypted cloud storage (avoid loop on cloud logs)
  if (input.kind !== 'cloud') {
    scheduleAutoCloudSync(input.action);
  }
  return item;
}

export async function createRecord(input: {
  name: string;
  task: string;
  copies?: number;
  source?: RecordSource;
  status?: RecordStatus;
  amount?: number;
  customerId?: string;
  note?: string;
  date?: string;
  activityKind?: ActivityKind;
  activityPage?: PageId;
  skipActivity?: boolean;
}): Promise<RecordEntry> {
  const all = await db.records.toArray();
  const jobNumber = nextJobNumberFromExisting(all.map((r) => r.jobNumber));
  const now = new Date().toISOString();
  const entry: RecordEntry = {
    id: uid('rec'),
    jobNumber,
    date: input.date || now,
    name: input.name.trim() || 'Walk-in',
    task: input.task.trim(),
    copies: Math.max(1, Number(input.copies) || 1),
    source: input.source ?? 'Panel',
    status: input.status ?? 'Taiyaar',
    amount: input.amount !== undefined && !Number.isNaN(input.amount) ? Number(input.amount) : undefined,
    customerId: input.customerId,
    note: input.note?.trim() || undefined,
    createdAt: now,
    updatedAt: now,
  };
  await db.records.put(entry);

  if (!input.skipActivity) {
    await logActivity({
      kind: input.activityKind ?? 'record',
      action: `${entry.jobNumber}: ${entry.task}`,
      detail: `${entry.name} · ${entry.copies} cop${entry.copies === 1 ? 'y' : 'ies'} · ${entry.status}${entry.source === 'Claude' ? ' (Claude)' : ''}`,
      page: input.activityPage ?? 'records',
    });
  }

  return entry;
}

export async function addToPrintQueue(item: Omit<PrintQueueItem, 'id' | 'status' | 'createdAt'>): Promise<PrintQueueItem> {
  const entry: PrintQueueItem = {
    ...item,
    id: uid('pq'),
    status: 'Queued',
    createdAt: new Date().toISOString(),
  };
  await db.printQueue.put(entry);
  await logActivity({
    kind: 'print',
    action: `Print Queue mein add: ${item.title}`,
    detail: `${item.paperSize} · ${item.copies} cop${item.copies === 1 ? 'y' : 'ies'}`,
    page: 'print-queue',
  });
  return entry;
}

export async function nextBillNumber(type: BillType): Promise<string> {
  const prefix = type === 'Bill' ? 'INV' : type === 'Receipt' ? 'RCP' : 'QTN';
  const existing = await db.bills.where('type').equals(type).toArray();
  let max = 0;
  for (const b of existing) {
    const m = b.billNumber.match(/(\d+)$/);
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  return `${prefix}-${String(max + 1).padStart(4, '0')}`;
}
