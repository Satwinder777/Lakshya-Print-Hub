import type { RecordEntry, BillItem } from '../types';
import { formatDate } from './format';

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function recordsToCsv(records: RecordEntry[]): string {
  const headers = ['Job Number', 'Date', 'Name', 'Task', 'Copies', 'Source', 'Status', 'Amount (INR)', 'Note'];
  const rows = records.map((r) => [
    r.jobNumber,
    formatDate(r.date),
    r.name,
    r.task,
    r.copies,
    r.source,
    r.status,
    r.amount ?? '',
    r.note ?? '',
  ]);
  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}

export function billsToCsv(bills: BillItem[]): string {
  const headers = ['Number', 'Type', 'Date', 'Customer', 'Phone', 'Subtotal', 'Discount', 'Total', 'Paid', 'Due'];
  const rows = bills.map((b) => [
    b.billNumber,
    b.type,
    formatDate(b.date),
    b.customerName,
    b.customerPhone ?? '',
    b.subtotal,
    b.discount,
    b.total,
    b.paid,
    Math.max(0, b.total - b.paid),
  ]);
  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}
