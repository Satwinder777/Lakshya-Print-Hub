import { describe, expect, it } from 'vitest';
import { billsToCsv, recordsToCsv } from '../../src/utils/csv';
import { normalizeLegacyPayload } from '../../src/utils/backup';

describe('CSV export', () => {
  it('escapes commas and quotes in record register CSV', () => {
    const csv = recordsToCsv([
      {
        id: 'r1',
        jobNumber: 'JOB-0001',
        date: '2026-12-27T10:00:00.000Z',
        name: 'Ramesh, Jr.',
        task: 'Passport "Urgent" Photo',
        copies: 6,
        source: 'Panel',
        status: 'Printed',
        amount: 60,
        createdAt: '2026-12-27T10:00:00.000Z',
        updatedAt: '2026-12-27T10:00:00.000Z',
      },
    ]);
    expect(csv).toContain('Job Number,Date,Name,Task,Copies,Source,Status,Amount (INR),Note');
    expect(csv).toContain('"Ramesh, Jr."');
    expect(csv).toContain('"Passport ""Urgent"" Photo"');
  });

  it('exports bills CSV with calculated due amount', () => {
    const csv = billsToCsv([
      {
        id: 'b1',
        billNumber: 'INV-0001',
        type: 'Bill',
        date: '2026-12-27T10:00:00.000Z',
        customerName: 'Amit',
        items: [],
        subtotal: 100,
        discount: 10,
        total: 90,
        paid: 50,
        createdAt: '2026-12-27T10:00:00.000Z',
      },
    ]);
    expect(csv).toContain('INV-0001,Bill');
    expect(csv).toContain(',100,10,90,50,40');
  });
});

describe('Legacy HTML backup normalization', () => {
  it('normalizes legacy docs/jobs backup fields into current schema', () => {
    const out = normalizeLegacyPayload({
      docs: [
        { title: 'Old Aadhaar', category: 'ID Proof', tags: ['Original'], data: 'data:image/png;base64,AAAA' },
      ],
      jobs: [
        { customer: 'Suresh', work: 'ID Copy', copies: 2, source: 'claude', status: 'Pending', amount: '20' },
      ],
    });
    expect(out.documents?.length).toBe(1);
    expect(out.documents?.[0].name).toBe('Old Aadhaar');
    expect(out.documents?.[0].labels).toEqual(['Original']);
    expect(out.records?.length).toBe(1);
    expect(out.records?.[0].jobNumber).toBe('JOB-0001');
    expect(out.records?.[0].source).toBe('Claude');
    expect(out.records?.[0].amount).toBe(20);
  });
});
