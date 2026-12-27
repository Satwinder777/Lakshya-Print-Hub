import { exportDatabasePayload, restoreFromJsonString, type RestoreSummary } from './backup';
import { encryptBackupJson } from './crypto';
import { logActivity } from '../db/database';
import type { EncryptedBackupEnvelope } from '../types';

export type CloudProvider = 'none' | 'cloudflare' | 'supabase';

export interface CloudflareSyncConfig {
  endpointUrl: string;
  apiToken: string;
}

export interface SupabaseSyncConfig {
  projectUrl: string;
  anonKey: string;
  email: string;
  accessToken?: string;
  userId?: string;
}

export interface CloudSyncConfig {
  provider: CloudProvider;
  deviceLabel: string;
  lastSyncedAt?: string;
  cloudflare: CloudflareSyncConfig;
  supabase: SupabaseSyncConfig;
}

export interface CloudVersionItem {
  id: string;
  created_at: string;
  byte_size: number;
  storage?: string;
  device_label?: string | null;
}

const STORAGE_KEY = 'lph_cloud_sync_config_v1';

export function defaultCloudConfig(): CloudSyncConfig {
  return {
    provider: 'cloudflare',
    deviceLabel: typeof navigator !== 'undefined' && /mobile/i.test(navigator.userAgent) ? 'Phone Browser' : 'Desktop Browser',
    cloudflare: {
      endpointUrl: 'https://lakshya-print-hub-sync.satwindersinghasr2.workers.dev',
      apiToken: '',
    },
    supabase: {
      projectUrl: '',
      anonKey: '',
      email: '',
    },
  };
}

export function loadCloudConfig(): CloudSyncConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultCloudConfig();
    const parsed = JSON.parse(raw) as Partial<CloudSyncConfig>;
    const def = defaultCloudConfig();
    return {
      provider: parsed.provider === 'supabase' || parsed.provider === 'none' ? parsed.provider : 'cloudflare',
      deviceLabel: parsed.deviceLabel || def.deviceLabel,
      lastSyncedAt: parsed.lastSyncedAt,
      cloudflare: {
        endpointUrl: parsed.cloudflare?.endpointUrl ?? def.cloudflare.endpointUrl,
        apiToken: parsed.cloudflare?.apiToken ?? '',
      },
      supabase: {
        projectUrl: parsed.supabase?.projectUrl ?? '',
        anonKey: parsed.supabase?.anonKey ?? '',
        email: parsed.supabase?.email ?? '',
        accessToken: parsed.supabase?.accessToken,
        userId: parsed.supabase?.userId,
      },
    };
  } catch {
    return defaultCloudConfig();
  }
}

export function saveCloudConfig(cfg: CloudSyncConfig): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
}

export function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

// ---------- Supabase Auth REST ----------

export async function supabaseSignUp(projectUrl: string, anonKey: string, email: string, password: string) {
  const base = normalizeBaseUrl(projectUrl);
  const res = await fetch(`${base}/auth/v1/signup`, {
    method: 'POST',
    headers: { apikey: anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.msg || data?.error_description || data?.message || 'Supabase sign-up failed');
  return {
    accessToken: data?.access_token as string | undefined,
    userId: (data?.user?.id ?? data?.id) as string | undefined,
    needsConfirmation: !data?.access_token,
  };
}

export async function supabaseSignIn(projectUrl: string, anonKey: string, email: string, password: string) {
  const base = normalizeBaseUrl(projectUrl);
  const res = await fetch(`${base}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok || !data?.access_token) {
    throw new Error(data?.error_description || data?.msg || 'Login failed. Email/password check karein.');
  }
  return {
    accessToken: data.access_token as string,
    userId: data.user?.id as string,
  };
}

// ---------- Unified Cloud Operations ----------

export async function testCloudConnection(cfg: CloudSyncConfig): Promise<{ ok: boolean; message: string }> {
  if (cfg.provider === 'cloudflare') {
    const base = normalizeBaseUrl(cfg.cloudflare.endpointUrl);
    if (!base || !cfg.cloudflare.apiToken.trim()) {
      throw new Error('Worker URL aur SYNC_TOKEN dono bharein.');
    }
    const res = await fetch(`${base}/api/health`, {
      headers: { Authorization: `Bearer ${cfg.cloudflare.apiToken.trim()}` },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error || `Cloudflare HTTP ${res.status}`);
    return {
      ok: true,
      message: `Connected! Mode: ${String(data.storageMode || 'd1').toUpperCase()} · ${data.snapshots ?? 0} snapshots`,
    };
  }

  if (cfg.provider === 'supabase') {
    const base = normalizeBaseUrl(cfg.supabase.projectUrl);
    if (!base || !cfg.supabase.anonKey.trim() || !cfg.supabase.accessToken) {
      throw new Error('Supabase URL, Anon Key daalein aur pehle Login karein.');
    }
    const res = await fetch(`${base}/rest/v1/lph_sync_snapshots?select=id&limit=1`, {
      headers: {
        apikey: cfg.supabase.anonKey.trim(),
        Authorization: `Bearer ${cfg.supabase.accessToken}`,
      },
    });
    if (!res.ok) throw new Error(`Supabase HTTP ${res.status} — schema.sql run hua hai kya check karein.`);
    return { ok: true, message: 'Supabase connected & authenticated!' };
  }

  throw new Error('Pehle cloud provider chunein.');
}

export async function listCloudVersions(cfg: CloudSyncConfig): Promise<CloudVersionItem[]> {
  if (cfg.provider === 'cloudflare') {
    const base = normalizeBaseUrl(cfg.cloudflare.endpointUrl);
    const res = await fetch(`${base}/api/sync/history`, {
      headers: { Authorization: `Bearer ${cfg.cloudflare.apiToken.trim()}` },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Version list load nahi hui');
    return (data.versions ?? []) as CloudVersionItem[];
  }

  if (cfg.provider === 'supabase') {
    const base = normalizeBaseUrl(cfg.supabase.projectUrl);
    if (!cfg.supabase.accessToken) return [];
    const res = await fetch(
      `${base}/rest/v1/lph_sync_snapshots?select=id,created_at,byte_size,device_label&order=created_at.desc&limit=10`,
      {
        headers: {
          apikey: cfg.supabase.anonKey.trim(),
          Authorization: `Bearer ${cfg.supabase.accessToken}`,
        },
      },
    );
    const data = await res.json();
    if (!res.ok) throw new Error(data?.message || 'Supabase history load nahi hui');
    return (data ?? []) as CloudVersionItem[];
  }

  return [];
}

export async function pushCloudSync(
  cfg: CloudSyncConfig,
  passphrase: string,
): Promise<{ id: string; byteSize: number; syncedAt: string }> {
  if (!passphrase || passphrase.length < 4) {
    throw new Error('Encryption passphrase kam se kam 4 akshar ka hona chahiye.');
  }

  const payload = await exportDatabasePayload();
  const envelope: EncryptedBackupEnvelope = await encryptBackupJson(JSON.stringify(payload), passphrase);
  const byteSize = new TextEncoder().encode(JSON.stringify(envelope)).byteLength;

  if (cfg.provider === 'cloudflare') {
    const base = normalizeBaseUrl(cfg.cloudflare.endpointUrl);
    const res = await fetch(`${base}/api/sync/snapshot`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.cloudflare.apiToken.trim()}`,
      },
      body: JSON.stringify({
        envelope,
        deviceLabel: cfg.deviceLabel || 'Browser',
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || `Upload failed (HTTP ${res.status})`);
    const syncedAt = data.created_at || new Date().toISOString();
    await logActivity({
      kind: 'cloud',
      action: 'Cloudflare Sync Upload hua (Encrypted)',
      detail: `${cfg.deviceLabel} · ${Math.ceil(byteSize / 1024)} KB`,
      page: 'cloud-sync',
    });
    return { id: data.id, byteSize, syncedAt };
  }

  if (cfg.provider === 'supabase') {
    const base = normalizeBaseUrl(cfg.supabase.projectUrl);
    if (!cfg.supabase.accessToken || !cfg.supabase.userId) {
      throw new Error('Pehle Supabase mein Login karein.');
    }
    const res = await fetch(`${base}/rest/v1/lph_sync_snapshots`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: cfg.supabase.anonKey.trim(),
        Authorization: `Bearer ${cfg.supabase.accessToken}`,
        Prefer: 'return=representation',
      },
      body: JSON.stringify({
        user_id: cfg.supabase.userId,
        byte_size: byteSize,
        device_label: cfg.deviceLabel || 'Browser',
        envelope,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.message || `Supabase upload failed (HTTP ${res.status})`);
    const row = Array.isArray(data) ? data[0] : data;
    const syncedAt = row?.created_at || new Date().toISOString();
    await logActivity({
      kind: 'cloud',
      action: 'Supabase Sync Upload hua (Encrypted)',
      detail: `${cfg.deviceLabel} · ${Math.ceil(byteSize / 1024)} KB`,
      page: 'cloud-sync',
    });
    return { id: String(row?.id ?? ''), byteSize, syncedAt };
  }

  throw new Error('Provider select karein.');
}

export async function pullCloudSync(
  cfg: CloudSyncConfig,
  passphrase: string,
  options: { mode?: 'merge' | 'replace'; versionId?: string } = {},
): Promise<{ summary: RestoreSummary; syncedAt: string }> {
  if (!passphrase || passphrase.length < 4) {
    throw new Error('Decrypt karne ke liye apna Encryption Passphrase daalein.');
  }

  let envelope: EncryptedBackupEnvelope | null = null;
  let syncedAt = new Date().toISOString();

  if (cfg.provider === 'cloudflare') {
    const base = normalizeBaseUrl(cfg.cloudflare.endpointUrl);
    const qs = options.versionId ? `?id=${encodeURIComponent(options.versionId)}` : '';
    const res = await fetch(`${base}/api/sync/snapshot${qs}`, {
      headers: { Authorization: `Bearer ${cfg.cloudflare.apiToken.trim()}` },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || `Download failed (HTTP ${res.status})`);
    envelope = data.envelope as EncryptedBackupEnvelope;
    syncedAt = data.created_at || syncedAt;
  } else if (cfg.provider === 'supabase') {
    const base = normalizeBaseUrl(cfg.supabase.projectUrl);
    if (!cfg.supabase.accessToken) throw new Error('Pehle Supabase mein Login karein.');
    const filter = options.versionId
      ? `id=eq.${encodeURIComponent(options.versionId)}`
      : 'order=created_at.desc&limit=1';
    const res = await fetch(`${base}/rest/v1/lph_sync_snapshots?select=id,created_at,envelope&${filter}`, {
      headers: {
        apikey: cfg.supabase.anonKey.trim(),
        Authorization: `Bearer ${cfg.supabase.accessToken}`,
      },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.message || `Supabase download failed (HTTP ${res.status})`);
    const row = Array.isArray(data) ? data[0] : null;
    if (!row?.envelope) throw new Error('Supabase mein abhi koi snapshot nahi mila.');
    envelope = row.envelope as EncryptedBackupEnvelope;
    syncedAt = row.created_at || syncedAt;
  } else {
    throw new Error('Provider select karein.');
  }

  const summary = await restoreFromJsonString(JSON.stringify(envelope), {
    password: passphrase,
    mode: options.mode ?? 'merge',
  });

  await logActivity({
    kind: 'cloud',
    action: `${cfg.provider === 'cloudflare' ? 'Cloudflare' : 'Supabase'} Sync Download hua`,
    detail: `${summary.documents} docs · ${summary.records} records · ${options.mode ?? 'merge'}`,
    page: 'cloud-sync',
  });

  return { summary, syncedAt };
}
