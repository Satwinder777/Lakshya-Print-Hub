import { loadCloudConfig, pullCloudSync, pushCloudSync, saveCloudConfig } from './cloudSync';
import { db } from '../db/database';

export type AutoSyncState = 'offline' | 'locked' | 'pending' | 'syncing' | 'synced' | 'error';

export interface AutoSyncSnapshot {
  state: AutoSyncState;
  lastSyncedAt?: string;
  lastError?: string;
  lastReason?: string;
  progressLabel?: string;
}

const SESSION_PASSPHRASE_KEY = 'lph_sync_passphrase_session_v1';
const LOCAL_PASSPHRASE_KEY = 'lph_sync_passphrase_device_v1';
const OFFLINE_SKIP_KEY = 'lph_skip_auth_gate_v1';

let snapshot: AutoSyncSnapshot = {
  state: 'offline',
};
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let syncInFlight = false;
let rerunRequested = false;
const listeners = new Set<(s: AutoSyncSnapshot) => void>();

function emit(patch: Partial<AutoSyncSnapshot>) {
  snapshot = { ...snapshot, ...patch };
  for (const fn of listeners) fn(snapshot);
}

export function subscribeAutoSync(fn: (s: AutoSyncSnapshot) => void): () => void {
  listeners.add(fn);
  fn(snapshot);
  return () => {
    listeners.delete(fn);
  };
}

export function getAutoSyncSnapshot(): AutoSyncSnapshot {
  return snapshot;
}

export function getStoredPassphrase(): string | null {
  try {
    return (
      sessionStorage.getItem(SESSION_PASSPHRASE_KEY) ||
      localStorage.getItem(LOCAL_PASSPHRASE_KEY) ||
      null
    );
  } catch {
    return null;
  }
}

export function setStoredPassphrase(passphrase: string, rememberOnDevice: boolean): void {
  try {
    sessionStorage.setItem(SESSION_PASSPHRASE_KEY, passphrase);
    if (rememberOnDevice) {
      localStorage.setItem(LOCAL_PASSPHRASE_KEY, passphrase);
    } else {
      localStorage.removeItem(LOCAL_PASSPHRASE_KEY);
    }
    emit({ state: 'synced', lastError: undefined });
  } catch {
    // ignore storage errors
  }
}

export function clearStoredPassphrase(): void {
  try {
    sessionStorage.removeItem(SESSION_PASSPHRASE_KEY);
    localStorage.removeItem(LOCAL_PASSPHRASE_KEY);
  } catch {
    // ignore
  }
}

export function isOfflineBypassed(): boolean {
  try {
    return sessionStorage.getItem(OFFLINE_SKIP_KEY) === '1';
  } catch {
    return false;
  }
}

export function setOfflineBypass(skip: boolean): void {
  try {
    if (skip) sessionStorage.setItem(OFFLINE_SKIP_KEY, '1');
    else sessionStorage.removeItem(OFFLINE_SKIP_KEY);
  } catch {
    // ignore
  }
}

function isCloudReady(): boolean {
  const cfg = loadCloudConfig();
  if (cfg.provider === 'firebase') return Boolean(cfg.firebase.idToken && cfg.firebase.userId);
  if (cfg.provider === 'cloudflare') return Boolean(cfg.cloudflare.endpointUrl && cfg.cloudflare.apiToken);
  return false;
}

/**
 * Called automatically whenever ANY event happens in the app
 * (PDF saved, photo printed, Vault upload, bill created, record updated, etc.).
 * Debounces rapid back-to-back events into a single encrypted cloud upload.
 */
export function scheduleAutoCloudSync(reason = 'Update'): void {
  if (!isCloudReady()) {
    emit({ state: 'offline', lastReason: reason });
    return;
  }
  const pass = getStoredPassphrase();
  if (!pass || pass.length < 4) {
    emit({ state: 'locked', lastReason: reason });
    return;
  }

  emit({ state: 'pending', lastReason: reason, lastError: undefined });

  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    void runPushNow(reason);
  }, 1000);
}

export async function runPushNow(reason = 'Manual Sync'): Promise<boolean> {
  if (!isCloudReady()) {
    emit({ state: 'offline', progressLabel: undefined });
    return false;
  }
  const pass = getStoredPassphrase();
  if (!pass || pass.length < 4) {
    emit({ state: 'locked', progressLabel: undefined });
    return false;
  }
  if (syncInFlight) {
    rerunRequested = true;
    return false;
  }

  syncInFlight = true;
  emit({ state: 'syncing', lastReason: reason, lastError: undefined, progressLabel: 'Syncing...' });
  try {
    const cfg = loadCloudConfig();
    const res = await pushCloudSync(cfg, pass, (label) => {
      emit({ state: 'syncing', progressLabel: label });
    });
    saveCloudConfig({ ...cfg, lastSyncedAt: res.syncedAt });
    emit({
      state: 'synced',
      lastSyncedAt: res.syncedAt,
      lastReason: reason,
      lastError: undefined,
      progressLabel: undefined,
    });
    return true;
  } catch (err) {
    emit({
      state: 'error',
      lastError: err instanceof Error ? err.message : 'Auto-sync fail hua',
      lastReason: reason,
      progressLabel: undefined,
    });
    return false;
  } finally {
    syncInFlight = false;
    if (rerunRequested) {
      rerunRequested = false;
      void runPushNow('Queued Updates');
    }
  }
}

/**
 * Called right after login + passphrase entry to pull cloud data if this device
 * is empty or has an older local state.
 */
export async function syncOnSignIn(passphrase: string): Promise<'pulled' | 'pushed' | 'empty' | 'error'> {
  const cfg = loadCloudConfig();
  if (!isCloudReady()) return 'empty';
  emit({ state: 'syncing', lastReason: 'Initial Sync' });
  try {
    const localCount =
      (await db.documents.count()) + (await db.records.count()) + (await db.bills.count());
    try {
      const { syncedAt } = await pullCloudSync(cfg, passphrase, { mode: 'merge' });
      saveCloudConfig({ ...cfg, lastSyncedAt: syncedAt });
      emit({ state: 'synced', lastSyncedAt: syncedAt, lastReason: 'Cloud Synced' });
      return 'pulled';
    } catch (pullErr) {
      const msg = pullErr instanceof Error ? pullErr.message : '';
      // If wrong passphrase, bubble up immediately
      if (/Galat password/i.test(msg)) {
        emit({ state: 'error', lastError: msg });
        throw pullErr;
      }
      // If cloud has no snapshot yet and local has data, push it up!
      if (localCount > 0) {
        const res = await pushCloudSync(cfg, passphrase);
        saveCloudConfig({ ...cfg, lastSyncedAt: res.syncedAt });
        emit({ state: 'synced', lastSyncedAt: res.syncedAt, lastReason: 'Initial Upload' });
        return 'pushed';
      }
      emit({ state: 'synced', lastReason: 'Ready' });
      return 'empty';
    }
  } catch (err) {
    emit({ state: 'error', lastError: err instanceof Error ? err.message : 'Sync error' });
    return 'error';
  }
}
