import type { PrintCalibration } from '../types';

const CALIBRATION_KEY = 'lph_print_calibration_v1';

export const DEFAULT_CALIBRATION: PrintCalibration = {
  scaleX: 1,
  scaleY: 1,
  offsetXMm: 0,
  offsetYMm: 0,
};

export function loadCalibration(): PrintCalibration {
  try {
    const raw = localStorage.getItem(CALIBRATION_KEY);
    if (!raw) return DEFAULT_CALIBRATION;
    const parsed = JSON.parse(raw) as Partial<PrintCalibration>;
    return {
      scaleX: typeof parsed.scaleX === 'number' && parsed.scaleX > 0.8 && parsed.scaleX < 1.2 ? parsed.scaleX : 1,
      scaleY: typeof parsed.scaleY === 'number' && parsed.scaleY > 0.8 && parsed.scaleY < 1.2 ? parsed.scaleY : 1,
      offsetXMm: typeof parsed.offsetXMm === 'number' ? parsed.offsetXMm : 0,
      offsetYMm: typeof parsed.offsetYMm === 'number' ? parsed.offsetYMm : 0,
      updatedAt: parsed.updatedAt,
    };
  } catch {
    return DEFAULT_CALIBRATION;
  }
}

export function saveCalibration(cal: PrintCalibration): void {
  const next: PrintCalibration = { ...cal, updatedAt: new Date().toISOString() };
  localStorage.setItem(CALIBRATION_KEY, JSON.stringify(next));
}

export function computeScaleCorrection(expectedMm: number, measuredMm: number): number {
  if (!Number.isFinite(expectedMm) || !Number.isFinite(measuredMm) || measuredMm <= 0 || expectedMm <= 0) {
    return 1;
  }
  const factor = expectedMm / measuredMm;
  return Math.min(1.15, Math.max(0.85, Number(factor.toFixed(4))));
}
