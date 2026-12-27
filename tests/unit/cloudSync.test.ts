import { describe, expect, it } from 'vitest';
import { defaultCloudConfig, normalizeBaseUrl } from '../../src/utils/cloudSync';

describe('cloudSync helpers', () => {
  it('normalizes trailing slashes from base URLs', () => {
    expect(normalizeBaseUrl('https://example.workers.dev///')).toBe('https://example.workers.dev');
    expect(normalizeBaseUrl('  https://abc.supabase.co/  ')).toBe('https://abc.supabase.co');
  });

  it('returns safe default cloud config pointing to Cloudflare provider', () => {
    const cfg = defaultCloudConfig();
    expect(cfg.provider).toBe('cloudflare');
    expect(cfg.cloudflare.endpointUrl).toContain('workers.dev');
    expect(cfg.cloudflare.apiToken).toBe('');
    expect(cfg.supabase.accessToken).toBeUndefined();
  });
});
