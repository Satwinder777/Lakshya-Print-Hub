# Lakshya Print Hub — Cloudflare Sync Worker (D1 + Optional R2)

Zero-knowledge encrypted cloud sync API for **Lakshya Print Hub**.
- **D1 Database** `lakshya-print-hub-db` (`419adb36-b837-419d-bcd4-be640202b56f`) is already created and initialized with `schema.sql`.
- **R2 Bucket** is optional: if enabled later, uncomment `r2_buckets` in `wrangler.jsonc`. Without R2, encrypted payloads are safely chunked inside D1.
- The server only ever sees **AES-GCM encrypted ciphertext** — never plaintext Aadhaar/PAN/documents.

## Deploy in 2 Commands
```bash
cd "cloud/cloudflare-worker"
npx wrangler login
npx wrangler secret put SYNC_TOKEN    # Choose a strong secret token
npx wrangler deploy
```

Your Worker URL will be:
`https://lakshya-print-hub-sync.satwindersinghasr2.workers.dev`

Paste that URL + your `SYNC_TOKEN` inside **Lakshya Print Hub → Cloud Sync → Cloudflare (D1 + R2)**.
