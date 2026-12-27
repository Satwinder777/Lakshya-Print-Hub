export interface Env {
  DB: D1Database;
  BUCKET?: R2Bucket; // Optional — falls back to chunked D1 storage automatically
  SYNC_TOKEN: string; // Secret set via: npx wrangler secret put SYNC_TOKEN
  ALLOWED_ORIGIN?: string;
}

const CHUNK_SIZE = 400_000; // Safe below D1's max parameter/row size limits
const MAX_SNAPSHOTS_TO_KEEP = 10;

function corsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get('Origin') || '';
  const allowed = env.ALLOWED_ORIGIN || '*';
  const allowOrigin =
    allowed === '*' ||
    origin === allowed ||
    origin.endsWith('.lakshya-print-hub.pages.dev') ||
    origin.startsWith('http://localhost:') ||
    origin.startsWith('http://127.0.0.1:')
      ? origin || allowed
      : allowed;
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
}

function jsonResponse(data: unknown, status: number, headers: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

function timingSafeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ba = enc.encode(a);
  const bb = enc.encode(b);
  if (ba.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ba.length; i++) {
    diff |= ba[i] ^ bb[i];
  }
  return diff === 0;
}

function isAuthorized(request: Request, env: Env): boolean {
  if (!env.SYNC_TOKEN) return false;
  const auth = request.headers.get('Authorization') || '';
  const match = auth.match(/^Bearer\s+(.+)$/i);
  if (!match) return false;
  return timingSafeEqual(match[1].trim(), env.SYNC_TOKEN);
}

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

interface SnapshotRow {
  id: string;
  created_at: string;
  storage: string;
  byte_size: number;
  checksum: string | null;
  device_label: string | null;
  r2_key: string | null;
  chunk_count: number;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const cors = corsHeaders(request, env);
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    try {
      if (path === '/api/health' && request.method === 'GET') {
        if (!isAuthorized(request, env)) {
          return jsonResponse({ error: 'Unauthorized: invalid or missing SYNC_TOKEN' }, 401, cors);
        }
        const row = await env.DB.prepare('SELECT COUNT(*) as cnt FROM sync_snapshots').first<{ cnt: number }>();
        return jsonResponse(
          {
            ok: true,
            provider: 'cloudflare',
            storageMode: env.BUCKET ? 'r2+d1' : 'd1',
            snapshots: row?.cnt ?? 0,
            timestamp: new Date().toISOString(),
          },
          200,
          cors,
        );
      }

      if (!isAuthorized(request, env)) {
        return jsonResponse({ error: 'Unauthorized' }, 401, cors);
      }

      // List latest versions
      if (path === '/api/sync/history' && request.method === 'GET') {
        const res = await env.DB.prepare(
          'SELECT id, created_at, storage, byte_size, checksum, device_label FROM sync_snapshots ORDER BY created_at DESC LIMIT ?',
        )
          .bind(MAX_SNAPSHOTS_TO_KEEP)
          .all<Omit<SnapshotRow, 'r2_key' | 'chunk_count'>>();
        return jsonResponse({ versions: res.results ?? [] }, 200, cors);
      }

      // Upload encrypted snapshot
      if (path === '/api/sync/snapshot' && request.method === 'POST') {
        const payload = (await request.json()) as {
          envelope?: unknown;
          deviceLabel?: string;
        };
        if (!payload?.envelope || typeof payload.envelope !== 'object') {
          return jsonResponse({ error: 'Missing encrypted envelope' }, 400, cors);
        }
        const serialized = JSON.stringify(payload.envelope);
        const byteSize = new TextEncoder().encode(serialized).byteLength;
        if (byteSize > 25 * 1024 * 1024) {
          return jsonResponse({ error: 'Snapshot exceeds 25 MB limit' }, 413, cors);
        }

        const id = `snap_${Date.now().toString(36)}_${crypto.randomUUID().slice(0, 6)}`;
        const createdAt = new Date().toISOString();
        const checksum = await sha256Hex(serialized);
        const deviceLabel = (payload.deviceLabel || 'Browser').slice(0, 80);

        if (env.BUCKET) {
          const r2Key = `snapshots/${id}.json`;
          await env.BUCKET.put(r2Key, serialized, {
            httpMetadata: { contentType: 'application/json' },
          });
          await env.DB.prepare(
            'INSERT INTO sync_snapshots (id, created_at, storage, byte_size, checksum, device_label, r2_key, chunk_count) VALUES (?, ?, ?, ?, ?, ?, ?, 0)',
          )
            .bind(id, createdAt, 'r2', byteSize, checksum, deviceLabel, r2Key)
            .run();
        } else {
          // Chunk into D1 cleanly
          const chunks: string[] = [];
          for (let i = 0; i < serialized.length; i += CHUNK_SIZE) {
            chunks.push(serialized.slice(i, i + CHUNK_SIZE));
          }
          await env.DB.prepare(
            'INSERT INTO sync_snapshots (id, created_at, storage, byte_size, checksum, device_label, r2_key, chunk_count) VALUES (?, ?, ?, ?, ?, ?, NULL, ?)',
          )
            .bind(id, createdAt, 'd1', byteSize, checksum, deviceLabel, chunks.length)
            .run();

          const batch = chunks.map((data, idx) =>
            env.DB.prepare('INSERT INTO sync_chunks (snapshot_id, chunk_index, data) VALUES (?, ?, ?)').bind(
              id,
              idx,
              data,
            ),
          );
          await env.DB.batch(batch);
        }

        // Prune older snapshots beyond MAX_SNAPSHOTS_TO_KEEP
        const oldRows = await env.DB.prepare(
          'SELECT id, r2_key FROM sync_snapshots ORDER BY created_at DESC LIMIT -1 OFFSET ?',
        )
          .bind(MAX_SNAPSHOTS_TO_KEEP)
          .all<{ id: string; r2_key: string | null }>();

        for (const old of oldRows.results ?? []) {
          if (old.r2_key && env.BUCKET) {
            await env.BUCKET.delete(old.r2_key);
          }
          await env.DB.prepare('DELETE FROM sync_chunks WHERE snapshot_id = ?').bind(old.id).run();
          await env.DB.prepare('DELETE FROM sync_snapshots WHERE id = ?').bind(old.id).run();
        }

        console.log(JSON.stringify({ event: 'sync_upload', id, storage: env.BUCKET ? 'r2' : 'd1', byteSize }));
        return jsonResponse({ ok: true, id, created_at: createdAt, byte_size: byteSize, storage: env.BUCKET ? 'r2' : 'd1' }, 200, cors);
      }

      // Download latest (or specific ?id=...) encrypted snapshot
      if (path === '/api/sync/snapshot' && request.method === 'GET') {
        const requestedId = url.searchParams.get('id');
        const row = requestedId
          ? await env.DB.prepare('SELECT * FROM sync_snapshots WHERE id = ?').bind(requestedId).first<SnapshotRow>()
          : await env.DB.prepare('SELECT * FROM sync_snapshots ORDER BY created_at DESC LIMIT 1').first<SnapshotRow>();

        if (!row) {
          return jsonResponse({ error: 'No cloud snapshot found yet' }, 404, cors);
        }

        let serialized: string | null = null;
        if (row.storage === 'r2' && row.r2_key && env.BUCKET) {
          const obj = await env.BUCKET.get(row.r2_key);
          if (obj) serialized = await obj.text();
        } else {
          const chunks = await env.DB.prepare(
            'SELECT data FROM sync_chunks WHERE snapshot_id = ? ORDER BY chunk_index ASC',
          )
            .bind(row.id)
            .all<{ data: string }>();
          serialized = (chunks.results ?? []).map((c) => c.data).join('');
        }

        if (!serialized) {
          return jsonResponse({ error: 'Snapshot payload missing' }, 404, cors);
        }

        return jsonResponse(
          {
            id: row.id,
            created_at: row.created_at,
            byte_size: row.byte_size,
            storage: row.storage,
            checksum: row.checksum,
            device_label: row.device_label,
            envelope: JSON.parse(serialized),
          },
          200,
          cors,
        );
      }

      return jsonResponse({ error: 'Not Found' }, 404, cors);
    } catch (err) {
      console.error(JSON.stringify({ event: 'sync_error', error: String(err) }));
      return jsonResponse({ error: 'Internal server error' }, 500, cors);
    }
  },
};
