import { db, ensureSeedData, logActivity, setSetting } from '../db/database';
import type { BackupPayload, DocumentItem, RecordEntry } from '../types';
import { decryptBackupJson, encryptBackupJson, isEncryptedEnvelope } from './crypto';
import { downloadBlob, nextJobNumberFromExisting, uid } from './format';

export const BACKUP_SCHEMA_VERSION = 2;
export const LAST_BACKUP_KEY = 'lastBackupAt';

export async function exportDatabasePayload(): Promise<BackupPayload> {
  await ensureSeedData();
  const [categories, labels, documents, records, printQueue, customers, rates, bills, settings, activityLog] =
    await Promise.all([
      db.categories.toArray(),
      db.labels.toArray(),
      db.documents.toArray(),
      db.records.toArray(),
      db.printQueue.toArray(),
      db.customers.toArray(),
      db.rates.toArray(),
      db.bills.toArray(),
      db.settings.toArray(),
      db.activityLog.toArray(),
    ]);

  return {
    app: 'lakshya-print-hub',
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    categories,
    labels,
    documents,
    records,
    printQueue,
    customers,
    rates,
    bills,
    settings,
    activityLog,
  };
}

export async function downloadPlainBackup(): Promise<string> {
  const payload = await exportDatabasePayload();
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `lakshya-print-hub-backup-${dateStamp}.json`;
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  downloadBlob(blob, filename);
  await setSetting(LAST_BACKUP_KEY, payload.exportedAt);
  await logActivity({
    kind: 'backup',
    action: 'JSON Backup download hua',
    detail: `${payload.documents.length} docs · ${payload.records.length} records`,
    page: 'backup',
  });
  return filename;
}

export async function downloadEncryptedBackup(password: string): Promise<string> {
  const payload = await exportDatabasePayload();
  const envelope = await encryptBackupJson(JSON.stringify(payload), password);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `lakshya-print-hub-encrypted-${dateStamp}.lphbak.json`;
  const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json' });
  downloadBlob(blob, filename);
  await setSetting(LAST_BACKUP_KEY, payload.exportedAt);
  await logActivity({
    kind: 'backup',
    action: 'Encrypted Backup download hua',
    detail: `${payload.documents.length} docs · ${payload.records.length} records (AES-GCM)`,
    page: 'backup',
  });
  return filename;
}

export interface RestoreSummary {
  format: 'native' | 'encrypted' | 'legacy';
  categories: number;
  labels: number;
  documents: number;
  records: number;
  customers: number;
  rates: number;
  bills: number;
  activityLog: number;
}

export function normalizeLegacyPayload(raw: Record<string, unknown>): Partial<BackupPayload> {
  const now = new Date().toISOString();
  const docsRaw = Array.isArray(raw.documents)
    ? raw.documents
    : Array.isArray(raw.docs)
      ? raw.docs
      : Array.isArray(raw.files)
        ? raw.files
        : [];

  const documents: DocumentItem[] = docsRaw
    .filter((d): d is Record<string, unknown> => Boolean(d && typeof d === 'object'))
    .map((d) => ({
      id: String(d.id ?? uid('doc')),
      name: String(d.name ?? d.title ?? 'Imported Document'),
      category: String(d.category ?? 'Other'),
      labels: Array.isArray(d.labels)
        ? d.labels.map(String)
        : Array.isArray(d.tags)
          ? d.tags.map(String)
          : [],
      note: String(d.note ?? d.notes ?? ''),
      mimeType: String(d.mimeType ?? d.type ?? 'application/octet-stream'),
      size: Number(d.size ?? 0),
      dataUrl: String(d.dataUrl ?? d.data ?? d.content ?? ''),
      createdAt: String(d.createdAt ?? d.date ?? now),
      updatedAt: String(d.updatedAt ?? d.createdAt ?? now),
    }))
    .filter((d) => d.dataUrl.length > 0);

  const recsRaw = Array.isArray(raw.records)
    ? raw.records
    : Array.isArray(raw.jobs)
      ? raw.jobs
      : Array.isArray(raw.history)
        ? raw.history
        : Array.isArray(raw.entries)
          ? raw.entries
          : [];

  const usedJobNums: string[] = [];
  const records: RecordEntry[] = recsRaw
    .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
    .map((r) => {
      const existingNum = r.jobNumber ?? r.jobNo;
      const jobNumber = existingNum ? String(existingNum) : nextJobNumberFromExisting(usedJobNums);
      usedJobNums.push(jobNumber);
      const src = String(r.source ?? 'Panel').toLowerCase() === 'claude' ? 'Claude' : 'Panel';
      const statusStr = String(r.status ?? 'Taiyaar');
      const status: RecordEntry['status'] =
        statusStr === 'Pending' || statusStr === 'Taiyaar' || statusStr === 'Printed' || statusStr === 'De diya'
          ? statusStr
          : 'Taiyaar';
      return {
        id: String(r.id ?? uid('rec')),
        jobNumber,
        date: String(r.date ?? r.createdAt ?? now),
        name: String(r.name ?? r.customer ?? 'Imported'),
        task: String(r.task ?? r.work ?? 'Imported Task'),
        copies: Math.max(1, Number(r.copies ?? 1)),
        source: src,
        status,
        amount: r.amount !== undefined && r.amount !== '' ? Number(r.amount) : undefined,
        note: r.note ? String(r.note) : undefined,
        createdAt: String(r.createdAt ?? r.date ?? now),
        updatedAt: String(r.updatedAt ?? now),
      };
    });

  return { documents, records };
}

export async function restoreFromJsonString(
  rawText: string,
  options: { password?: string; mode?: 'merge' | 'replace' } = {},
): Promise<RestoreSummary> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Yeh valid JSON backup file nahi hai.');
  }

  let format: RestoreSummary['format'] = 'native';
  let data: Partial<BackupPayload>;

  if (isEncryptedEnvelope(parsed)) {
    if (!options.password) {
      throw new Error('PASSWORD_REQUIRED');
    }
    const decrypted = await decryptBackupJson(parsed, options.password);
    data = JSON.parse(decrypted) as Partial<BackupPayload>;
    format = 'encrypted';
  } else if (
    parsed &&
    typeof parsed === 'object' &&
    (parsed as Partial<BackupPayload>).app === 'lakshya-print-hub'
  ) {
    data = parsed as BackupPayload;
    format = 'native';
  } else if (parsed && typeof parsed === 'object') {
    data = normalizeLegacyPayload(parsed as Record<string, unknown>);
    format = 'legacy';
  } else {
    throw new Error('Backup format samajh nahi aaya.');
  }

  const mode = options.mode ?? 'merge';

  await db.transaction(
    'rw',
    [
      db.categories,
      db.labels,
      db.documents,
      db.records,
      db.printQueue,
      db.customers,
      db.rates,
      db.bills,
      db.settings,
      db.activityLog,
    ],
    async () => {
      if (mode === 'replace') {
        await Promise.all([
          db.categories.clear(),
          db.labels.clear(),
          db.documents.clear(),
          db.records.clear(),
          db.printQueue.clear(),
          db.customers.clear(),
          db.rates.clear(),
          db.bills.clear(),
          db.activityLog.clear(),
        ]);
      }

      if (Array.isArray(data.categories) && data.categories.length) await db.categories.bulkPut(data.categories);
      if (Array.isArray(data.labels) && data.labels.length) await db.labels.bulkPut(data.labels);
      if (Array.isArray(data.documents) && data.documents.length) await db.documents.bulkPut(data.documents);
      if (Array.isArray(data.records) && data.records.length) await db.records.bulkPut(data.records);
      if (Array.isArray(data.printQueue) && data.printQueue.length) await db.printQueue.bulkPut(data.printQueue);
      if (Array.isArray(data.customers) && data.customers.length) await db.customers.bulkPut(data.customers);
      if (Array.isArray(data.rates) && data.rates.length) await db.rates.bulkPut(data.rates);
      if (Array.isArray(data.bills) && data.bills.length) await db.bills.bulkPut(data.bills);
      if (Array.isArray(data.activityLog) && data.activityLog.length) await db.activityLog.bulkPut(data.activityLog);
      if (Array.isArray(data.settings) && data.settings.length && mode === 'replace') {
        await db.settings.bulkPut(data.settings);
      }
    },
  );

  await ensureSeedData();
  await logActivity({
    kind: 'backup',
    action: `Backup restore hua (${format})`,
    detail: `Mode: ${mode} · ${data.documents?.length ?? 0} docs · ${data.records?.length ?? 0} records`,
    page: 'backup',
  });

  return {
    format,
    categories: data.categories?.length ?? 0,
    labels: data.labels?.length ?? 0,
    documents: data.documents?.length ?? 0,
    records: data.records?.length ?? 0,
    customers: data.customers?.length ?? 0,
    rates: data.rates?.length ?? 0,
    bills: data.bills?.length ?? 0,
    activityLog: data.activityLog?.length ?? 0,
  };
}
