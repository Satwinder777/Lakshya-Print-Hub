import { describe, expect, it } from 'vitest';
import { parsePageRange } from '../../src/utils/pageRange';

describe('parsePageRange', () => {
  it('parses single pages, ranges, and reversed ranges', () => {
    expect(parsePageRange('1-3, 5', 8)).toEqual([0, 1, 2, 4]);
    expect(parsePageRange('4-2, 1', 5)).toEqual([0, 1, 2, 3]);
  });

  it('clamps out-of-bounds pages and deduplicates', () => {
    expect(parsePageRange('0, 1, 1, 2-99', 4)).toEqual([0, 1, 2, 3]);
    expect(parsePageRange('', 5)).toEqual([]);
    expect(parsePageRange('abc', 5)).toEqual([]);
  });
});
