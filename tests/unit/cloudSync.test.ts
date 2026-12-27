import { describe, expect, it } from 'vitest';
import { defaultCloudConfig, normalizeBaseUrl, splitIntoChunks } from '../../src/utils/cloudSync';

describe('cloudSync helpers', () => {
  it('normalizes trailing slashes from base URLs', () => {
    expect(normalizeBaseUrl('https://example.workers.dev///')).toBe('https://example.workers.dev');
    expect(normalizeBaseUrl('  https://abc.firebaseapp.com/  ')).toBe('https://abc.firebaseapp.com');
  });

  it('splits large encrypted payloads cleanly into chunks for Firestore', () => {
    expect(splitIntoChunks('abcdefghij', 4)).toEqual(['abcd', 'efgh', 'ij']);
    expect(splitIntoChunks('', 4)).toEqual(['']);
  });

  it('returns safe default cloud config for Cloudflare & Firebase', () => {
    const cfg = defaultCloudConfig();
    expect(cfg.provider).toBe('cloudflare');
    expect(cfg.cloudflare.endpointUrl).toContain('workers.dev');
    expect(cfg.cloudflare.apiToken).toBe('');
    expect(cfg.firebase.apiKey).toBe('');
    expect(cfg.firebase.idToken).toBeUndefined();
  });
});
