export type PageId =
  | 'dashboard'
  | 'vault'
  | 'photo-studio'
  | 'id-copy'
  | 'pdf-tools'
  | 'print-queue'
  | 'form-tools'
  | 'letters'
  | 'resume'
  | 'business'
  | 'design'
  | 'records'
  | 'history'
  | 'cloud-sync'
  | 'backup'
  | 'guide';

export type RecordStatus = 'Pending' | 'Taiyaar' | 'Printed' | 'De diya';
export type RecordSource = 'Panel' | 'Claude';

export type ActivityKind =
  | 'vault'
  | 'photo'
  | 'id-copy'
  | 'pdf'
  | 'form'
  | 'letter'
  | 'resume'
  | 'business'
  | 'design'
  | 'record'
  | 'print'
  | 'backup'
  | 'cloud'
  | 'security';

export interface ActivityLogItem {
  id: string;
  kind: ActivityKind;
  action: string; // Short bold title e.g. "Passport Sheet Printed"
  detail?: string; // Extra info e.g. "Ramesh · 6 copies · 4×6"
  page?: PageId;
  timestamp: string; // ISO
}

export interface CategoryItem {
  id: string;
  name: string;
  color: string;
  isDefault: boolean;
  createdAt: string;
}

export interface LabelItem {
  id: string;
  name: string;
  color: string;
  isDefault: boolean;
  createdAt: string;
}

export interface DocumentItem {
  id: string;
  name: string;
  category: string;
  labels: string[];
  note: string;
  mimeType: string;
  size: number;
  dataUrl: string; // base64 data URL stored locally in IndexedDB
  thumbnailUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RecordEntry {
  id: string;
  jobNumber: string; // JOB-0001
  date: string; // ISO string
  name: string;
  task: string;
  copies: number;
  source: RecordSource;
  status: RecordStatus;
  amount?: number;
  customerId?: string;
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PrintQueueItem {
  id: string;
  title: string;
  paperSize: '4x6' | 'A4' | 'Custom';
  copies: number;
  dataUrl: string;
  mimeType: string;
  widthMm?: number;
  heightMm?: number;
  status: 'Queued' | 'Printed';
  recordId?: string;
  createdAt: string;
}

export interface CustomerItem {
  id: string;
  name: string;
  phone: string;
  note?: string;
  createdAt: string;
}

export interface RateItem {
  id: string;
  task: string;
  unit: string;
  price: number;
  category: string;
}

export type BillType = 'Bill' | 'Receipt' | 'Quotation';

export interface BillLineItem {
  description: string;
  qty: number;
  rate: number;
  amount: number;
}

export interface BillItem {
  id: string;
  billNumber: string;
  type: BillType;
  date: string;
  customerId?: string;
  customerName: string;
  customerPhone?: string;
  items: BillLineItem[];
  subtotal: number;
  discount: number;
  total: number;
  paid: number;
  note?: string;
  recordId?: string;
  createdAt: string;
}

export interface AppSetting {
  key: string;
  value: string;
}

export interface PrintCalibration {
  scaleX: number; // multiplier around 1.0
  scaleY: number; // multiplier around 1.0
  offsetXMm: number;
  offsetYMm: number;
  updatedAt?: string;
}

export interface BackupPayload {
  app: 'lakshya-print-hub';
  schemaVersion: number;
  exportedAt: string;
  categories: CategoryItem[];
  labels: LabelItem[];
  documents: DocumentItem[];
  records: RecordEntry[];
  printQueue: PrintQueueItem[];
  customers: CustomerItem[];
  rates: RateItem[];
  bills: BillItem[];
  settings: AppSetting[];
  activityLog?: ActivityLogItem[];
}

export interface EncryptedBackupEnvelope {
  app: 'lakshya-print-hub-encrypted';
  version: 1;
  salt: string; // base64
  iv: string; // base64
  iterations: number;
  ciphertext: string; // base64
  exportedAt: string;
}

export const DEFAULT_CATEGORIES: Array<{ name: string; color: string }> = [
  { name: 'ID Proof', color: '#22d3ee' },
  { name: 'Education', color: '#60a5fa' },
  { name: 'Bank aur Finance', color: '#10b981' },
  { name: 'Property', color: '#f59e0b' },
  { name: 'Medical', color: '#f43f5e' },
  { name: 'Job', color: '#a78bfa' },
  { name: 'Bills', color: '#fb923c' },
  { name: 'Customer Work', color: '#38bdf8' },
  { name: 'Other', color: '#94a3b8' },
];

export const DEFAULT_LABELS: Array<{ name: string; color: string }> = [
  { name: 'Urgent', color: '#f43f5e' },
  { name: 'Print Pending', color: '#f59e0b' },
  { name: 'Original', color: '#10b981' },
  { name: 'Copy', color: '#38bdf8' },
  { name: 'Family', color: '#a78bfa' },
  { name: 'Customer', color: '#22d3ee' },
];

export const RECORD_STATUSES: RecordStatus[] = ['Pending', 'Taiyaar', 'Printed', 'De diya'];
