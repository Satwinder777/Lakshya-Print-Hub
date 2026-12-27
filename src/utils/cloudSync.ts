import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { exportDatabasePayload, restoreFromJsonString, type RestoreSummary } from './backup';
import { encryptBackupJson } from './crypto';
import { logActivity } from '../db/database';
import { firebaseAuth, firebaseConfig, googleProvider } from '../firebase/config';
import type { EncryptedBackupEnvelope } from '../types';

export type CloudProvider = 'none' | 'cloudflare' | 'firebase';

export interface CloudflareSyncConfig {
  endpointUrl: string;
  apiToken: string;
}

export interface FirebaseSyncConfig {
  apiKey: string;
  projectId: string;
  email: string;
  displayName?: string;
  authProvider?: 'email' | 'google';
  idToken?: string;
  refreshToken?: string;
  userId?: string;
  expiresAt?: number; // unix ms
}

export interface CloudSyncConfig {
  provider: CloudProvider;
  deviceLabel: string;
  lastSyncedAt?: string;
  cloudflare: CloudflareSyncConfig;
  firebase: FirebaseSyncConfig;
}

export interface CloudVersionItem {
  id: string;
  created_at: string;
  byte_size: number;
  storage?: string;
  device_label?: string | null;
}

const STORAGE_KEY = 'lph_cloud_sync_config_v2';
const FIRESTORE_CHUNK_SIZE = 700_000; // Safe below Firestore 1 MiB document limit
const FETCH_TIMEOUT_MS = 20_000; // Never hang forever on slow/stalled connections
const MAX_FIRESTORE_SNAPSHOTS = 5;

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = FETCH_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') {
      throw new Error('Network timeout (20s) — internet ya firewall check karein.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export function defaultCloudConfig(): CloudSyncConfig {
  return {
    provider: 'firebase',
    deviceLabel:
      typeof navigator !== 'undefined' && /mobile/i.test(navigator.userAgent)
        ? 'Phone Browser'
        : 'Desktop Browser',
    cloudflare: {
      endpointUrl: 'https://lakshya-print-hub-sync.satwindersinghasr2.workers.dev',
      apiToken: '',
    },
    firebase: {
      apiKey: firebaseConfig.apiKey,
      projectId: firebaseConfig.projectId,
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
      provider:
        parsed.provider === 'cloudflare' || parsed.provider === 'none' ? parsed.provider : 'firebase',
      deviceLabel: parsed.deviceLabel || def.deviceLabel,
      lastSyncedAt: parsed.lastSyncedAt,
      cloudflare: {
        endpointUrl: parsed.cloudflare?.endpointUrl ?? def.cloudflare.endpointUrl,
        apiToken: parsed.cloudflare?.apiToken ?? '',
      },
      firebase: {
        apiKey: parsed.firebase?.apiKey || def.firebase.apiKey,
        projectId: parsed.firebase?.projectId || def.firebase.projectId,
        email: parsed.firebase?.email ?? '',
        displayName: parsed.firebase?.displayName,
        authProvider: parsed.firebase?.authProvider,
        idToken: parsed.firebase?.idToken,
        refreshToken: parsed.firebase?.refreshToken,
        userId: parsed.firebase?.userId,
        expiresAt: parsed.firebase?.expiresAt,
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

export function splitIntoChunks(text: string, size = FIRESTORE_CHUNK_SIZE): string[] {
  const chunks: string[] = [];
  for (let i = 0; i < text.length; i += size) {
    chunks.push(text.slice(i, i + size));
  }
  return chunks.length ? chunks : [''];
}

// ---------- Firebase Auth (Email/Password + Google) ----------

function mapFirebaseAuthError(code?: string): string {
  switch (code) {
    case 'EMAIL_EXISTS':
    case 'auth/email-already-in-use':
      return 'Yeh email pehle se registered hai. Login dabayein.';
    case 'EMAIL_NOT_FOUND':
    case 'INVALID_PASSWORD':
    case 'INVALID_LOGIN_CREDENTIALS':
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return 'Galat email ya password.';
    case 'WEAK_PASSWORD : Password should be at least 6 characters':
    case 'auth/weak-password':
      return 'Password kam se kam 6 akshar ka rakhein.';
    case 'OPERATION_NOT_ALLOWED':
    case 'auth/operation-not-allowed':
      return 'Firebase Console mein yeh Sign-in method enable karein.';
    case 'auth/popup-closed-by-user':
      return 'Google Sign-In popup band ho gaya. Dobara try karein.';
    case 'auth/popup-blocked':
      return 'Browser ne popup block kiya. Popup allow karke dobara click karein.';
    case 'auth/unauthorized-domain':
      return 'Firebase Console → Authentication → Settings → Authorized domains mein lakshya-print-hub.pages.dev add karein.';
    default:
      return code || 'Firebase Auth error';
  }
}

export async function firebaseGoogleSignIn() {
  try {
    const cred = await signInWithPopup(firebaseAuth, googleProvider);
    const idToken = await cred.user.getIdToken();
    return {
      idToken,
      refreshToken: cred.user.refreshToken,
      userId: cred.user.uid,
      email: cred.user.email || '',
      displayName: cred.user.displayName || undefined,
      authProvider: 'google' as const,
      expiresAt: Date.now() + 55 * 60 * 1000,
    };
  } catch (err) {
    const code = (err as { code?: string; message?: string })?.code || (err as { message?: string })?.message;
    throw new Error(mapFirebaseAuthError(code));
  }
}

export async function firebaseSignOut(): Promise<void> {
  try {
    await signOut(firebaseAuth);
  } catch {
    // ignore if signed out already
  }
}

export async function firebaseSignUp(apiKey: string, email: string, password: string) {
  // Use official Firebase Auth SDK for the default lakshya-print-hub project
  if (!apiKey || apiKey.trim() === firebaseConfig.apiKey) {
    try {
      const cred = await createUserWithEmailAndPassword(firebaseAuth, email.trim(), password);
      const idToken = await cred.user.getIdToken();
      return {
        idToken,
        refreshToken: cred.user.refreshToken,
        userId: cred.user.uid,
        email: cred.user.email || email.trim(),
        displayName: cred.user.displayName || undefined,
        authProvider: 'email' as const,
        expiresAt: Date.now() + 55 * 60 * 1000,
      };
    } catch (err) {
      const code = (err as { code?: string; message?: string })?.code || (err as { message?: string })?.message;
      throw new Error(mapFirebaseAuthError(code));
    }
  }
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(apiKey.trim())}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim(), password, returnSecureToken: true }),
    },
  );
  const data = await res.json();
  if (!res.ok) throw new Error(mapFirebaseAuthError(data?.error?.message));
  return {
    idToken: data.idToken as string,
    refreshToken: data.refreshToken as string,
    userId: data.localId as string,
    email: email.trim(),
    displayName: undefined,
    authProvider: 'email' as const,
    expiresAt: Date.now() + Number(data.expiresIn || 3600) * 1000,
  };
}

export async function firebaseSignIn(apiKey: string, email: string, password: string) {
  if (!apiKey || apiKey.trim() === firebaseConfig.apiKey) {
    try {
      const cred = await signInWithEmailAndPassword(firebaseAuth, email.trim(), password);
      const idToken = await cred.user.getIdToken();
      return {
        idToken,
        refreshToken: cred.user.refreshToken,
        userId: cred.user.uid,
        email: cred.user.email || email.trim(),
        displayName: cred.user.displayName || undefined,
        authProvider: 'email' as const,
        expiresAt: Date.now() + 55 * 60 * 1000,
      };
    } catch (err) {
      const code = (err as { code?: string; message?: string })?.code || (err as { message?: string })?.message;
      throw new Error(mapFirebaseAuthError(code));
    }
  }
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey.trim())}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim(), password, returnSecureToken: true }),
    },
  );
  const data = await res.json();
  if (!res.ok) throw new Error(mapFirebaseAuthError(data?.error?.message));
  return {
    idToken: data.idToken as string,
    refreshToken: data.refreshToken as string,
    userId: data.localId as string,
    email: email.trim(),
    displayName: undefined,
    authProvider: 'email' as const,
    expiresAt: Date.now() + Number(data.expiresIn || 3600) * 1000,
  };
}

async function ensureFreshFirebaseToken(cfg: CloudSyncConfig): Promise<CloudSyncConfig> {
  const fb = cfg.firebase;
  if (!fb.apiKey || !fb.projectId) {
    throw new Error('Firebase Web API Key aur Project ID dono bharein.');
  }
  // Prefer live Firebase SDK session when available (handles Google + Email auto-refresh!)
  if (firebaseAuth.currentUser && fb.projectId.trim() === firebaseConfig.projectId) {
    const idToken = await firebaseAuth.currentUser.getIdToken();
    const updated: CloudSyncConfig = {
      ...cfg,
      firebase: {
        ...fb,
        idToken,
        userId: firebaseAuth.currentUser.uid,
        email: firebaseAuth.currentUser.email || fb.email,
        displayName: firebaseAuth.currentUser.displayName || fb.displayName,
        expiresAt: Date.now() + 55 * 60 * 1000,
      },
    };
    saveCloudConfig(updated);
    return updated;
  }
  if (!fb.idToken || !fb.userId) {
    throw new Error('Pehle Firebase mein Login karein.');
  }
  // Refresh if expiring within 2 minutes
  if (fb.expiresAt && Date.now() > fb.expiresAt - 120_000 && fb.refreshToken) {
    const res = await fetch(
      `https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(fb.apiKey.trim())}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: fb.refreshToken,
        }).toString(),
      },
    );
    const data = await res.json();
    if (!res.ok) throw new Error('Firebase session expire ho gaya. Dobara Login karein.');
    const updated: CloudSyncConfig = {
      ...cfg,
      firebase: {
        ...fb,
        idToken: data.id_token,
        refreshToken: data.refresh_token || fb.refreshToken,
        userId: data.user_id || fb.userId,
        expiresAt: Date.now() + Number(data.expires_in || 3600) * 1000,
      },
    };
    saveCloudConfig(updated);
    return updated;
  }
  return cfg;
}

function firestoreBase(projectId: string): string {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId.trim())}/databases/(default)/documents`;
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

  if (cfg.provider === 'firebase') {
    const fresh = await ensureFreshFirebaseToken(cfg);
    const url = `${firestoreBase(fresh.firebase.projectId)}/users/${fresh.firebase.userId}/snapshots?pageSize=1`;
    const res = await fetchWithTimeout(url, {
      headers: { Authorization: `Bearer ${fresh.firebase.idToken}` },
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err?.error?.message || `Firestore HTTP ${res.status} — firestore.rules publish kiye hain kya check karein.`);
    }
    return { ok: true, message: 'Firebase Auth + Firestore connected!' };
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

  if (cfg.provider === 'firebase') {
    if (!cfg.firebase.idToken || !cfg.firebase.userId) return [];
    const fresh = await ensureFreshFirebaseToken(cfg);
    const url = `${firestoreBase(fresh.firebase.projectId)}/users/${fresh.firebase.userId}/snapshots?pageSize=20`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${fresh.firebase.idToken}` },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error?.message || 'Firebase history load nahi hui');
    const docs = (data.documents ?? []) as Array<{
      name: string;
      fields?: Record<string, { stringValue?: string; integerValue?: string }>;
    }>;
    return docs
      .map((d) => ({
        id: d.name.split('/').pop() || d.name,
        created_at: d.fields?.createdAt?.stringValue || new Date().toISOString(),
        byte_size: Number(d.fields?.byteSize?.integerValue || 0),
        storage: 'firestore',
        device_label: d.fields?.deviceLabel?.stringValue || 'Browser',
      }))
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 10);
  }

  return [];
}

export async function pushCloudSync(
  cfg: CloudSyncConfig,
  passphrase: string,
  onProgress?: (label: string) => void,
): Promise<{ id: string; byteSize: number; syncedAt: string }> {
  if (!passphrase || passphrase.length < 4) {
    throw new Error('Encryption passphrase kam se kam 4 akshar ka hona chahiye.');
  }

  onProgress?.('Encrypting...');
  const payload = await exportDatabasePayload();
  const envelope: EncryptedBackupEnvelope = await encryptBackupJson(JSON.stringify(payload), passphrase);
  const serialized = JSON.stringify(envelope);
  // Envelope is pure ASCII (JSON + base64), so char length == exact UTF-8 byte size
  const byteSize = serialized.length;

  if (cfg.provider === 'cloudflare') {
    onProgress?.('Uploading...');
    const base = normalizeBaseUrl(cfg.cloudflare.endpointUrl);
    const res = await fetchWithTimeout(`${base}/api/sync/snapshot`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.cloudflare.apiToken.trim()}`,
      },
      body: JSON.stringify({
        envelope,
        deviceLabel: cfg.deviceLabel || 'Browser',
      }),
    }, 45_000);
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

  if (cfg.provider === 'firebase') {
    const fresh = await ensureFreshFirebaseToken(cfg);
    const chunks = splitIntoChunks(serialized, FIRESTORE_CHUNK_SIZE);
    if (chunks.length > 60) {
      throw new Error('Snapshot bahut bada hai (>42 MB encrypted). Kuch purani files Vault se hatayein.');
    }

    const snapId = `snap_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const syncedAt = new Date().toISOString();
    const base = firestoreBase(fresh.firebase.projectId);
    const snapUrl = `${base}/users/${fresh.firebase.userId}/snapshots?documentId=${encodeURIComponent(snapId)}`;

    onProgress?.(chunks.length > 1 ? `Uploading 0/${chunks.length}...` : 'Uploading...');

    // Upload ALL chunks in parallel (much faster than sequential loop!)
    let done = 0;
    await Promise.all(
      chunks.map(async (chunk, i) => {
        const chunkRes = await fetchWithTimeout(
          `${base}/users/${fresh.firebase.userId}/snapshots/${snapId}/chunks?documentId=chunk_${String(i).padStart(3, '0')}`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${fresh.firebase.idToken}`,
            },
            body: JSON.stringify({
              fields: {
                index: { integerValue: String(i) },
                data: { stringValue: chunk },
              },
            }),
          },
          30_000,
        );
        if (!chunkRes.ok) {
          const err = await chunkRes.json().catch(() => ({}));
          throw new Error(
            err?.error?.message ||
              `Firestore upload HTTP ${chunkRes.status} (firestore.rules publish check karein)`,
          );
        }
        done++;
        onProgress?.(chunks.length > 1 ? `Uploading ${done}/${chunks.length}...` : 'Finalizing...');
      }),
    );

    // Commit snapshot metadata document only after all chunks succeed (atomic visibility!)
    const metaRes = await fetchWithTimeout(snapUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${fresh.firebase.idToken}`,
      },
      body: JSON.stringify({
        fields: {
          userId: { stringValue: fresh.firebase.userId! },
          createdAt: { stringValue: syncedAt },
          byteSize: { integerValue: String(byteSize) },
          deviceLabel: { stringValue: (cfg.deviceLabel || 'Browser').slice(0, 100) },
          chunkCount: { integerValue: String(chunks.length) },
          app: { stringValue: 'lakshya-print-hub-encrypted' },
          version: { integerValue: '1' },
        },
      }),
    });
    if (!metaRes.ok) {
      const err = await metaRes.json().catch(() => ({}));
      throw new Error(err?.error?.message || `Firestore metadata HTTP ${metaRes.status}`);
    }

    // Best-effort background cleanup: keep latest MAX_FIRESTORE_SNAPSHOTS
    void pruneOldFirestoreSnapshots(fresh).catch(() => {});

    await logActivity({
      kind: 'cloud',
      action: 'Firebase Sync Upload hua (Encrypted)',
      detail: `${cfg.deviceLabel} · ${Math.ceil(byteSize / 1024)} KB · ${chunks.length} chunk${chunks.length === 1 ? '' : 's'}`,
      page: 'cloud-sync',
    });
    return { id: snapId, byteSize, syncedAt };
  }

  throw new Error('Provider select karein.');
}

async function pruneOldFirestoreSnapshots(cfg: CloudSyncConfig): Promise<void> {
  const base = firestoreBase(cfg.firebase.projectId);
  const url = `${base}/users/${cfg.firebase.userId}/snapshots?pageSize=20`;
  const res = await fetchWithTimeout(url, {
    headers: { Authorization: `Bearer ${cfg.firebase.idToken}` },
  });
  if (!res.ok) return;
  const data = await res.json();
  const docs = (data.documents ?? []) as Array<{
    name: string;
    fields?: { createdAt?: { stringValue?: string }; chunkCount?: { integerValue?: string } };
  }>;
  if (docs.length <= MAX_FIRESTORE_SNAPSHOTS) return;
  const sorted = docs.sort((a, b) =>
    (b.fields?.createdAt?.stringValue || '').localeCompare(a.fields?.createdAt?.stringValue || ''),
  );
  for (const old of sorted.slice(MAX_FIRESTORE_SNAPSHOTS)) {
    const oldId = old.name.split('/').pop();
    if (!oldId) continue;
    const cc = Number(old.fields?.chunkCount?.integerValue || 0);
    await Promise.all(
      Array.from({ length: cc }, (_, i) =>
        fetchWithTimeout(
          `${base}/users/${cfg.firebase.userId}/snapshots/${oldId}/chunks/chunk_${String(i).padStart(3, '0')}`,
          { method: 'DELETE', headers: { Authorization: `Bearer ${cfg.firebase.idToken}` } },
        ).catch(() => {}),
      ),
    );
    await fetchWithTimeout(
      `${base}/users/${cfg.firebase.userId}/snapshots/${oldId}`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${cfg.firebase.idToken}` } },
    ).catch(() => {});
  }
}

export async function pullCloudSync(
  cfg: CloudSyncConfig,
  passphrase: string,
  options: { mode?: 'merge' | 'replace'; versionId?: string } = {},
): Promise<{ summary: RestoreSummary; syncedAt: string }> {
  if (!passphrase || passphrase.length < 4) {
    throw new Error('Decrypt karne ke liye apna Encryption Passphrase daalein.');
  }

  let envelopeText: string | null = null;
  let syncedAt = new Date().toISOString();

  if (cfg.provider === 'cloudflare') {
    const base = normalizeBaseUrl(cfg.cloudflare.endpointUrl);
    const qs = options.versionId ? `?id=${encodeURIComponent(options.versionId)}` : '';
    const res = await fetch(`${base}/api/sync/snapshot${qs}`, {
      headers: { Authorization: `Bearer ${cfg.cloudflare.apiToken.trim()}` },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || `Download failed (HTTP ${res.status})`);
    envelopeText = JSON.stringify(data.envelope);
    syncedAt = data.created_at || syncedAt;
  } else if (cfg.provider === 'firebase') {
    const fresh = await ensureFreshFirebaseToken(cfg);
    let targetId = options.versionId;
    if (!targetId) {
      const list = await listCloudVersions(fresh);
      if (list.length === 0) throw new Error('Firebase mein abhi koi snapshot nahi mila.');
      targetId = list[0].id;
      syncedAt = list[0].created_at;
    }

    const base = firestoreBase(fresh.firebase.projectId);
    const chunksRes = await fetch(
      `${base}/users/${fresh.firebase.userId}/snapshots/${encodeURIComponent(targetId)}/chunks?pageSize=100`,
      { headers: { Authorization: `Bearer ${fresh.firebase.idToken}` } },
    );
    const data = await chunksRes.json();
    if (!chunksRes.ok) throw new Error(data?.error?.message || 'Firestore chunks load nahi hue');
    const docs = (data.documents ?? []) as Array<{
      fields?: { index?: { integerValue?: string }; data?: { stringValue?: string } };
    }>;
    if (docs.length === 0) throw new Error('Snapshot chunks nahi mile.');
    docs.sort((a, b) => Number(a.fields?.index?.integerValue || 0) - Number(b.fields?.index?.integerValue || 0));
    envelopeText = docs.map((d) => d.fields?.data?.stringValue || '').join('');
  } else {
    throw new Error('Provider select karein.');
  }

  const summary = await restoreFromJsonString(envelopeText, {
    password: passphrase,
    mode: options.mode ?? 'merge',
  });

  await logActivity({
    kind: 'cloud',
    action: `${cfg.provider === 'cloudflare' ? 'Cloudflare' : 'Firebase'} Sync Download hua`,
    detail: `${summary.documents} docs · ${summary.records} records · ${options.mode ?? 'merge'}`,
    page: 'cloud-sync',
  });

  return { summary, syncedAt };
}
