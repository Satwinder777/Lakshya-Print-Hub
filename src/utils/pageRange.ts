/**
 * Parses a human-friendly 1-indexed page range string such as "1-3, 5, 7-8"
 * into sorted unique 0-based indices clamped to [0, totalPages - 1].
 */
export function parsePageRange(input: string, totalPages: number): number[] {
  if (!input.trim() || totalPages <= 0) return [];
  const result = new Set<number>();
  const parts = input.split(/[,;\s]+/).filter(Boolean);

  for (const part of parts) {
    const rangeMatch = part.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rangeMatch) {
      let start = parseInt(rangeMatch[1], 10);
      let end = parseInt(rangeMatch[2], 10);
      if (start > end) [start, end] = [end, start];
      for (let p = Math.max(1, start); p <= Math.min(totalPages, end); p++) {
        result.add(p - 1);
      }
    } else if (/^\d+$/.test(part)) {
      const p = parseInt(part, 10);
      if (p >= 1 && p <= totalPages) result.add(p - 1);
    }
  }

  return Array.from(result).sort((a, b) => a - b);
}
