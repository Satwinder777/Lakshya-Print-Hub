# Lakshya Print Hub (Doc Panel aur Print Hub)

Offline-first, privacy-first static PWA built for document organization, photo printing, ID copies, PDF tools, form resizing, Hindi/English letters, resumes, billing, and job tracking. Everything runs locally in the browser via IndexedDB — **no backend server and no document uploads**.

## Tech Stack
- **UI:** React 19, TypeScript, Vite 6, Tailwind CSS v4
- **Storage:** IndexedDB via Dexie (`dexie-react-hooks`)
- **PDF & Imaging:** `pdf-lib`, `pdfjs-dist` (PDF.js), HTML5 Canvas API
- **Security:** Web Crypto API (AES-GCM + PBKDF2 encrypted backups, SHA-256 PIN lock)
- **Offline / Install:** `vite-plugin-pwa`
- **Testing:** Vitest (unit) + Playwright (E2E)
- **Hosting:** Cloudflare Pages (static `dist/` output)

## Commands
```bash
npm install
npm run dev          # Local development server
npm run typecheck    # TypeScript check
npm run test         # Unit tests (Vitest)
npm run build        # Production build to dist/
npm run preview      # Preview production build
npm run test:e2e     # Playwright E2E tests (run npx playwright install chromium first)
```

## Deploy to Cloudflare Pages
1. Push this repo to GitHub.
2. In Cloudflare Dashboard → **Pages → Create a project → Connect to Git**.
3. Use settings:
   - **Framework preset:** Vite
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. `public/_redirects` and `public/_headers` are already included for SPA routing and security headers.

## Scope
Implements **Phase 0 through Phase 6** from the PRD:
- **Phases 0–5:** Local-first offline PWA (Vault, Photo Studio, ID Copy, PDF Tools, Form Resize, Letters, Resume, Business & Billing, Design Studio, Record Register, Recent History, PIN Lock, Encrypted Backup).
- **Phase 6 (Zero-Knowledge Cloud Sync):** Dual-provider encrypted sync with **both**:
  - **Cloudflare D1 (+ optional R2)** Worker API (`cloud/cloudflare-worker/`)
  - **Firebase (Auth + Firestore)** (`cloud/firebase/firestore.rules`, auto-chunked below 1 MiB limit)
  All data is AES-GCM encrypted in the browser *before* upload.

See [docs/USER_GUIDE_HINGLISH.md](docs/USER_GUIDE_HINGLISH.md) for the Hinglish user guide and HP Smart Tank 670 setup tips.
