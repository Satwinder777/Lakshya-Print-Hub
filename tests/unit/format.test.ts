import { describe, expect, it } from 'vitest';
import { formatBytes, formatINR, mmToPt, mmToPx, nextJobNumberFromExisting } from '../../src/utils/format';
import { computeScaleCorrection } from '../../src/utils/calibration';

describe('format helpers', () => {
  it('formats bytes cleanly', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(15 * 1024)).toBe('15 KB');
    expect(formatBytes(2 * 1024 * 1024)).toBe('2.0 MB');
  });

  it('formats INR currency', () => {
    expect(formatINR(undefined)).toBe('—');
    expect(formatINR(150)).toBe('₹150');
    expect(formatINR(1250.5)).toBe('₹1,250.5');
  });

  it('converts mm to px and pt accurately', () => {
    expect(mmToPx(25.4, 300)).toBe(300);
    expect(mmToPx(35, 300)).toBe(413);
    expect(mmToPx(45, 300)).toBe(531);
    expect(Math.round(mmToPt(25.4))).toBe(72);
  });

  it('generates sequential JOB numbers', () => {
    expect(nextJobNumberFromExisting([])).toBe('JOB-0001');
    expect(nextJobNumberFromExisting(['JOB-0001', 'JOB-0009'])).toBe('JOB-0010');
    expect(nextJobNumberFromExisting(['JOB-0042', 'JOB-0003'])).toBe('JOB-0043');
  });

  it('computes safe print calibration scale correction', () => {
    expect(computeScaleCorrection(100, 100)).toBe(1);
    expect(computeScaleCorrection(100, 95)).toBeCloseTo(1.0526, 4);
    expect(computeScaleCorrection(100, 0)).toBe(1);
    expect(computeScaleCorrection(100, 10)).toBe(1.15); // clamped
  });
});
