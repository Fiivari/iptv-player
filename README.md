# IPTV Player

A browser-based IPTV player. Paste an M3U playlist URL to browse and stream Live TV.

## Prerequisites

- [Node.js 20+](https://nodejs.org/)
- [pnpm](https://pnpm.io/) — `npm install -g pnpm`

## First-time setup

```bash
pnpm install
```

Create `apps/server/.env` (gitignored, never commit it) with an encryption key for credentials at rest:

```bash
cd apps/server
node -e "console.log('CREDENTIAL_ENCRYPTION_KEY=' + require('crypto').randomBytes(32).toString('hex'))" > .env
```

The server reads this via `dotenv` on startup (see `.env.example` for the full list of supported variables) and will refuse to encrypt/decrypt anything without it.

## Running locally

Open **two terminals** from the project root.

**Terminal 1 — Backend (port 3001)**
```bash
cd apps/server
npx tsx src/app.ts
```

**Terminal 2 — Frontend (port 3000)**
```bash
cd apps/web
npx vite
```

Open [http://localhost:3000](http://localhost:3000).

On first launch you'll be taken to the Setup page — paste an M3U playlist URL and click **Add Playlist**. Channels load within a few seconds depending on playlist size.

## Functional URL for testing

`https://iptv-org.github.io/iptv/index.m3u`

## Fake URL for testing

`http://example.com/playlist.m3u`

## Stopping the app

`Ctrl+C` in each terminal.

## If port 3001 is already in use

```powershell
# Find and kill the process holding the port
$proc = (Get-NetTCPConnection -LocalPort 3001).OwningProcess | Select-Object -First 1
Stop-Process -Id $proc -Force
```
