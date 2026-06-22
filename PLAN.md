# Browser-Based IPTV Player — Implementation Plan
> A Smarters-style player clone using only free/open-source tools

---

## 1. Project Overview

A single-page web application where users paste an M3U URL (or Xtream Codes credentials) to browse and stream Live TV, VOD Movies, and TV Series — all within the browser.

**Core constraints:**
- 100% free/open-source tooling (no paid APIs, no SaaS services)
- Browser-based (no Electron, no native app)
- Self-hostable (user runs their own backend)

---

## 2. Full Tech Stack (All Free / Open Source)

### Frontend
| Role | Tool | License |
|---|---|---|
| Framework | **React 18** | MIT |
| Build tool | **Vite** | MIT |
| Styling | **Tailwind CSS** | MIT |
| HLS Playback | **hls.js 1.6** | Apache 2.0 |
| Icons | **Lucide React** | ISC |
| State management | **Zustand** | MIT |
| Routing | **React Router v6** | MIT |
| Virtual list | **TanStack Virtual** | MIT |
| HTTP client | **Axios** | MIT |

### Backend
| Role | Tool | License |
|---|---|---|
| Runtime | **Node.js 20 LTS** | MIT |
| Framework | **Express 4** | MIT |
| Database | **SQLite via better-sqlite3** | MIT |
| In-memory cache | **node-cache** | MIT |
| M3U parser | **iptv-playlist-parser** | MIT |
| XMLTV parser | **epg-parser** | MIT |
| Scheduler | **node-cron** | MIT |

---

## 3. Repository Structure

```
iptv-player/
├── apps/
│   ├── web/                        # React frontend (Vite)
│   │   └── src/
│   │       ├── components/
│   │       │   ├── layout/         Sidebar, TopBar
│   │       │   ├── player/         VideoPlayer
│   │       │   ├── channels/       ChannelList, ChannelCard
│   │       │   └── shared/         SearchBar, LoadingSpinner, ErrorMessage
│   │       ├── pages/              SetupPage, LivePage, SettingsPage
│   │       ├── store/              playerStore, playlistStore, uiStore
│   │       ├── hooks/              useHls
│   │       ├── api/                client.ts (Axios)
│   │       └── types/              iptv.ts
│   └── server/                     # Express backend
│       └── src/
│           ├── routes/             playlist, channels, proxy
│           ├── services/           m3uParser, proxyService
│           └── db/                 schema.ts (SQLite + migrations)
├── data/                           # SQLite DB file (gitignored)
├── PLAN.md
├── README.md
└── pnpm-workspace.yaml
```

---

## 4. Implementation Progress

### Phase 1 — Skeleton ✅ COMPLETE

- [x] Init monorepo with pnpm workspaces
- [x] Vite + React + TypeScript + Tailwind frontend scaffold
- [x] Express + TypeScript backend scaffold
- [x] SQLite schema + migrations (all tables from plan, WAL mode, indexes)
- [x] SetupPage: M3U URL form → POST `/api/sources`
- [x] Backend: fetch + parse M3U with `iptv-playlist-parser`, bulk-insert via transaction
- [x] Basic channel list with logos, group label, active highlight
- [x] Settings page: list sources, sync, delete; redirects to /setup when last source deleted

**Extra work done in Phase 1 beyond original scope:**

- [x] Group filter accordion in sidebar
- [x] Search bar (client-side, debounced via Zustand)
- [x] ProtectedRoute: redirects to /setup if no sources exist
- [x] Settings page source management (was planned for Phase 5)

---

### Phase 2 — Playback ✅ MOSTLY COMPLETE

- [x] hls.js 1.6 integration (`useHls` hook with proper destroy-on-unmount)
- [x] Stream proxy using Node native `http`/`https` (more tolerant than axios for malformed IPTV responses)
  - Follows redirects (up to 5 hops)
  - Pipes `.ts` segments without buffering
  - Rewrites relative segment URLs in HLS manifests to absolute
  - Strips `Set-Cookie` headers
  - Honours `Range` header for VOD seek
  - Cleans up upstream on client disconnect to prevent `ERR_STREAM_WRITE_AFTER_END`
- [x] Click channel → proxied URL → plays in hls.js
- [x] Error states: buffering overlay, stream-unavailable state, idle state
- [x] Server crash protection: `process.on('uncaughtException')`, `process.on('unhandledRejection')`, async route try/catch

**Still remaining from Phase 2:**

- [ ] Custom player controls UI (volume slider, fullscreen button, progress bar)
      Currently uses native browser `<video controls>` — functional but not styled
- [ ] Segment-level proxy: individual `.ts` chunks currently go directly from browser
      to IPTV CDN. Streams on CORS-restricted CDNs fail with 502.
      Fix: rewrite segment URLs in manifest to `/proxy/segment?url=<base64>` and pipe them.

---

### Phase 3 — Browse ⬜ NOT STARTED

- [ ] Virtual scroll for channel list (TanStack Virtual)
      **Critical for playlists >1000 channels — do this first in Phase 3**
- [ ] Debounced search (currently instant — fine for small lists, lags on large ones)
- [ ] Favorites: star icon on channel card, `/favorites` page
- [ ] Watch history hook

*(Group filter and logo display were already done in Phase 1)*

---

### Phase 4 — VOD & Series ⬜ NOT STARTED

- [ ] Movie grid page + movie detail page + play
- [ ] Series grid → Series detail (seasons accordion) → Episode list
- [ ] Watch history + resume position (SQLite `watch_history` table already exists)

---

### Phase 5 — Polish ⬜ NOT STARTED

- [ ] EPG integration (now/next bar under player, `epg-parser`, `node-cron`)
- [ ] Xtream Codes input type on SetupPage
- [ ] Auto-sync on schedule (`node-cron`)
- [ ] Loading skeletons, better empty states
- [ ] Docker + docker-compose for self-hosting

---

## 5. Database Schema (SQLite)

All tables created on first server start via `db/schema.ts`. No separate migration runner needed — `CREATE TABLE IF NOT EXISTS` handles it.

```sql
sources       -- M3U URL or Xtream credentials per playlist
channels      -- parsed channels (CASCADE deleted with source)
vod           -- VOD items
series        -- series headers
episodes      -- episodes linked to series
favorites     -- starred items
watch_history -- resume position tracking
```

---

## 6. Backend API

### Sources
```
POST   /api/sources              Create source
GET    /api/sources              List sources
DELETE /api/sources/:id          Delete source + cascade data
POST   /api/sources/:id/sync     Re-fetch + re-parse playlist
GET    /api/sources/:id/status   Channel count + last synced
```

### Content
```
GET  /api/channels?source=&group=&search=&page=&limit=
GET  /api/groups
GET  /api/vod?category=&search=&page=         (Phase 4)
GET  /api/series?category=&search=&page=      (Phase 4)
GET  /api/series/:id/episodes                 (Phase 4)
```

### Proxy
```
GET  /proxy/stream/channel/:id    Pipe channel stream with CORS headers
GET  /proxy/stream/vod/:id        (Phase 4)
GET  /proxy/stream/episode/:id    (Phase 4)
GET  /proxy/segment?url=<base64>  Segment proxy (Phase 2 remaining)
```

---

## 7. Known Issues & Next Priorities

| Issue | Status | Fix |
|---|---|---|
| Segments not proxied (CORS-blocked streams fail) | Open | Add `/proxy/segment` endpoint + manifest rewrite in Phase 2 |
| No custom player controls UI | Open | Phase 2 remaining |
| Channel list not virtualised | Open | Phase 3 — TanStack Virtual |
| Large M3U parse blocks event loop | Open | Phase 3 — move to `worker_threads` |
| Xtream passwords stored in plaintext | Open | Phase 5 — AES-256 encrypt |
| No EPG | Open | Phase 5 |

---

## 8. Key Implementation Notes

- **Proxy**: Uses Node native `http`/`https` not axios — avoids `Parse Error: Data after Connection: close` that axios throws on malformed IPTV responses
- **hls.js version**: Must be ≥ 1.6.0 — earlier versions have a `programDateTime` crash bug on streams without `EXT-X-PROGRAM-DATE-TIME` tags
- **SQLite WAL mode**: Enabled on startup for better concurrent read performance
- **Foreign key race condition**: If a source is deleted while sync is in flight, the channel insert returns `SQLITE_CONSTRAINT_FOREIGNKEY` — caught and returned as 409, server does not crash

---

*Last updated: Phase 1 + Phase 2 (partial) complete.*
