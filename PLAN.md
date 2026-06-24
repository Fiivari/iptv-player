# Browser-Based IPTV Player — Implementation Plan
> A personalization-first, self-hosted IPTV player using only free/open-source tools

---

## 1. Project Overview

A single-page web application where users paste an M3U URL (or Xtream Codes credentials) to stream Live TV, Movies, and TV Series — all within the browser.

**Core constraints:**
- 100% free/open-source tooling (no paid APIs, no SaaS services)
- Browser-based (no Electron, no native app)
- Self-hostable (user runs their own backend)

### Product Principles

This app deliberately does **not** try to be a "Smarters-style" browser of the entire catalog. Most IPTV players show every channel/movie/series every time you open them, which is overwhelming when you really only watch a handful of channels and a few handpicked movies/shows. Instead:

- **Personalization-first default view.** The app opens to a curated **Home** page (favorites + Continue Watching), not the full catalog. Full catalogs (all live channels, all movies, all series) are deliberate secondary "Browse" destinations you visit to discover and star content — never the landing experience.
- **On-demand loading over eager loading.** Home fetches only the small favorited/in-progress data set. The full channel/movie/series catalog is only fetched when a Browse view is opened, and that view is virtualized. This is a speed strategy as much as a UX one — less data fetched and rendered by default means a faster app, not just a calmer one.
- **Resume-watching is a flagship feature, not a checkbox.** Other IPTV players are notoriously unreliable at resuming where you left off. This app treats reliable resume as a real design problem: position is saved on a debounced timer *and* flushed immediately on pause/tab-hide/tab-close (via `sendBeacon`, which survives page teardown in a way normal `fetch`/`axios` calls do not). Resume only applies to Movies/Series — live TV has no "position" to resume.
- **Mobile-first responsive.** This is a browser app used on phones as much as desktops; layouts are built responsive from the start rather than retrofitted later.
- **Credentials are the identity, not a separate account system.** Typing in your IPTV credentials (M3U URL, or Xtream login) both creates and signs into your personal account — there's no separate signup/login form. The same credentials entered on a second device resolve to the same account automatically, so favorites and Continue Watching follow you across phone and laptop with no manual syncing.
- **Self-hosted deployment philosophy.** SQLite stays the database even after deploying to a cloud host and supporting multiple accounts — this is still a small self-hosted instance (a handful of people sharing one deployment via credential-derived identity, not a multi-tenant SaaS), so Postgres would add operational overhead with no real benefit. Deployment instead means: a persistent volume for the SQLite file, containerization, and env-driven config.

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
| Crypto | **Node built-in `crypto`** (AES-256-GCM, SHA-256) | — |

**Database decision:** SQLite is kept even through the deployment phase (§4, Phase 6) and even after Phase 2.5 adds multi-account support. Postgres was considered and rejected — this is a small self-hosted instance (a handful of accounts sharing one deployment via credential-derived identity, not a multi-tenant SaaS), so a managed/hosted relational DB would add operational overhead (connection pooling, migrations, hosting cost) with no corresponding benefit. The tradeoff is that the deployment target must support a persistent volume mount, since SQLite is a file.

---

## 3. Repository Structure

```
iptv-player/
├── apps/
│   ├── web/                            # React frontend (Vite)
│   │   └── src/
│   │       ├── components/
│   │       │   ├── layout/             Sidebar, TopBar, BottomNav (Phase 5)
│   │       │   ├── player/             VideoPlayer, PlayerControls (Phase 5)
│   │       │   ├── channels/           ChannelList, ChannelCard
│   │       │   ├── movies/             MovieCard, MovieGrid (Phase 3)
│   │       │   ├── series/             SeriesCard, SeasonAccordion, EpisodeRow (Phase 3)
│   │       │   ├── home/               ContinueWatchingRail, FavoritesGrid (Phase 4)
│   │       │   └── shared/             SearchBar, LoadingSpinner, ErrorMessage, FavoriteButton (Phase 4)
│   │       ├── pages/                  SetupPage (login/signup, Phase 2.5), HomePage (Phase 4), LivePage,
│   │       │                           MoviesPage, MovieDetailPage, SeriesPage, SeriesDetailPage (Phase 3),
│   │       │                           SettingsPage
│   │       ├── store/                  playerStore, playlistStore, uiStore, authStore (Phase 2.5),
│   │       │                           watchHistoryStore, favoritesStore (Phase 4)
│   │       ├── hooks/                  useHls
│   │       ├── api/                    client.ts (Axios), deviceToken.ts (Phase 2.5)
│   │       └── types/                  iptv.ts
│   └── server/                         # Express backend
│       └── src/
│           ├── routes/                 playlist, channels, proxy, vod, series (Phase 3),
│           │                           favorites, watchHistory (Phase 4)
│           ├── services/               m3uParser, proxyService, identity.ts, crypto.ts (Phase 2.5),
│           │                           xtreamClient (Phase 3), watchHistory (Phase 4)
│           ├── middleware/             identity.ts (Phase 2.5)
│           └── db/                     schema.ts (SQLite + migrations)
├── data/                                # SQLite DB file (gitignored)
├── .env.example                         # Phase 2.5 (CREDENTIAL_ENCRYPTION_KEY), extended in Phase 6
├── Dockerfile, docker-compose.yml        # Phase 6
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

### Phase 2 — Playback ✅ COMPLETE (player controls intentionally deferred to Phase 5)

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

- [x] **Segment-level proxy**: `proxyService.ts`'s manifest rewrite now emits `/proxy/segment?url=<base64url(absoluteUrl)>` instead of absolute CDN URLs (new `proxySegment()` export reuses the existing `proxyStream()` core, no new HTTP logic). The existing rewrite regex already matched `#EXT-X-STREAM-INF` variant `.m3u8` lines as well as segment lines, so adaptive-bitrate variant manifests get routed through `/proxy/segment` for free — no separate handling needed. `routes/proxy.ts` adds `GET /segment`.
- [ ] Custom player controls UI — still deferred to Phase 5 (built once, with touch-friendly sizing, instead of a desktop-only version now and a mobile rework later).

---

### Phase 2.5 — Identity & Multi-Tenancy ✅ COMPLETE

Inserted between Phase 2 and Phase 3 (not a renumbering of later phases) because Phase 3/4's new routes should be built scoped-by-account from day one, and because this phase also retrofits already-shipped Phase 1/2 code (`channels.ts`, `proxy.ts`, `playlist.ts`) that currently has zero ownership checks — those become real cross-tenant holes the moment a second account exists, not just rough edges.

**Mechanism — credentials-as-identity, no separate signup form:** hash the submitted M3U URL or Xtream host/user/pass into a lookup key. The same credentials submitted again, from any device, resolve to the same account; new credentials create a new one. A person's account may have more than one source attached (e.g. an M3U sub *and* an Xtream sub merged into one list) — adding a second source from a device that's already recognized attaches it to that device's existing account rather than re-running the hash lookup.

**Schema** (`apps/server/src/db/schema.ts`):
- New `profiles(id, label, created_at)` and `device_tokens(id, profile_id FK CASCADE, token_hash UNIQUE, created_at, last_seen_at)` — plain `CREATE TABLE IF NOT EXISTS`. Many `device_tokens` rows can share one `profile_id` (one per device) — that's the cross-device mechanism.
- `sources` gains `profile_id` (FK) and `credential_hash` (unique index), added via the standard `PRAGMA table_info` existence-check-then-`ALTER TABLE ADD COLUMN` guard.
- `favorites`/`watch_history` are recreated in their final shape — both are 100% unused today (no routes, no frontend), so this is a clean one-time reshape, not a real migration: `profile_id NOT NULL` direct column on both (a join through `source_id` doesn't work since `item_type` spans three unrelated tables with no common parent), composite `UNIQUE(profile_id, item_type, item_id)`, and `watch_history.item_type` corrected to `CHECK(item_type IN ('vod','episode'))` (channels never get a resume row) plus its `duration INTEGER` column added now too — doing the full final shape here means Phase 4 doesn't touch this table's structure again.

**New `apps/server/src/services/identity.ts`**: `hashCredentials()` (SHA-256 of the canonicalized M3U URL incl. query string, or `xtream|host|user|pass`), `resolveOrCreateProfile()` (hash lookup → existing profile, or transactionally create a new `profiles`+`sources` row — races on simultaneous first-time signup with identical credentials are caught the same defensive way `playlist.ts` already catches `SQLITE_CONSTRAINT_FOREIGNKEY` today), `issueDeviceToken()` (32 random bytes; **stores only the SHA-256 hash** of the token, returns the raw value exactly once — same risk treatment as a password, since this token is full account access with no second factor), `verifyDeviceToken()`.

**New `apps/server/src/middleware/identity.ts`**: `Authorization: Bearer <token>`. `attachProfileIfPresent` runs globally and never blocks; `requireProfile` is applied per-route and 401s if `req.profileId` is unset. `POST /sources` is the one un-gated route, because it serves both flows from the same submission depending on whether the device already has a token: no token → resolve-or-create-profile and return a new one; valid token already present → attach the new source to that existing profile and return `token: null`.

**Route retrofits — existing Phase 1/2 code, not just new code:**
- `playlist.ts`: `GET/DELETE/sync/status` gain `requireProfile` + `AND profile_id = ?` (today's bare `WHERE id = ?` is a deletion/data-leak hole the moment a second account exists).
- `channels.ts`: both routes gain `requireProfile`; `GET /channels` and `GET /groups` gain a `JOIN sources ... WHERE sources.profile_id = ?` base clause (same `WHERE 1=1`-then-conditional-`AND` convention already used there, just with the first clause now mandatory instead of a no-op).
- `proxy.ts` — **not deferrable**: today's stream routes do a bare `SELECT stream_url FROM channels WHERE id = ?`, so any signed-in account could currently stream any other account's channel by guessing a numeric ID. Gets the same join-and-check.
- Phase 3/4's new routes (`vod.ts`/`series.ts`/`favorites.ts`/`watchHistory.ts`) must use `req.profileId` from day one via this same middleware (noted again inline in those phases below).

**Frontend**: `apps/web/src/api/deviceToken.ts` (localStorage get/set/clear of the raw token) + a thin `apps/web/src/store/authStore.ts` wrapper; an axios request interceptor in `apps/web/src/api/client.ts` attaching the bearer header, plus a response interceptor that clears the token on any `401` (self-healing on a stale/revoked token). `SetupPage.tsx` copy shifts to "enter your IPTV credentials" (now doubling as login/signup); stores `data.token` on success. `App.tsx`'s `ProtectedRoute` becomes a synchronous local-token-presence check instead of today's `GET /sources`-and-check-length round trip. `SettingsPage.tsx` gets one new "Switch account" action (clears the local token, routes to `/setup`) — necessary now, since without it nobody sharing a device has any way to log out of an account.

**Credential encryption at rest — pulled forward from the old Phase 6 plan:** multiple real people's IPTV passwords now live in one shared DB the moment this ships, not just one self-hoster's own. New `apps/server/src/services/crypto.ts` (AES-256-GCM via Node's built-in `crypto`, explicit `encrypt()`/`decrypt()` calls at the few read/write sites — no ORM here, so a transparent layer would be overkill). Encrypts `xtream_pass` and `m3u_url` on write in `POST /sources`; decrypted only momentarily in `m3uParser.ts`/the future `xtreamClient.ts` when actually calling the upstream provider; never decrypted for a client-facing response (a `redact()` helper strips credential fields before any `res.json()`). Key comes from a new `CREDENTIAL_ENCRYPTION_KEY` env var, documented in a new root `.env.example` (created here, extended further in Phase 6).

**Accepted limitations (documented, not chased further):** two different people pasting the same public/tokenless M3U test URL would collide into one account — not fixable without a secondary disambiguator. No token expiry by default — logout is the explicit "Switch account" action, not a timeout; revisit only if that stops being acceptable.

**Dev data:** the existing dev DB gets wiped (delete `data/iptv.db*`) rather than backfilled — no real data exists yet, and a one-time "assign orphaned sources to a synthetic profile" script would be dead code the moment it finishes running.

**Implementation notes (found during manual testing, not in the original spec above):**
- `attachSourceToProfile()` checks for an existing `sources` row with the same `credential_hash` *before* inserting. Without this, resubmitting identical credentials while already holding a valid token for that same profile (e.g. retrying `POST /sources` after its paired sync call failed) hit the `credential_hash` unique constraint and was wrongly reported as `409 "attached to a different account"` even though it was the same account. Now: same profile → idempotent no-op (200, existing row returned); different profile → still a real 409.
- `SetupPage.tsx` rolls back a freshly-created source (and the freshly-issued device token, if one was issued in that same request) when the very first `POST /sources/:id/sync` for it fails. Without this, a non-functional M3U URL would still "successfully" log a user in with an empty, broken account. Rollback only applies to a source that was just inserted by that exact request (HTTP `201`) — a pre-existing source/account (`200`, e.g. a returning login from a new device) is never deleted just because one sync attempt fails; the user still proceeds to `/live` and can retry from Settings.
- Accepted residue from the above: a brand-new signup whose first sync fails leaves behind an empty, contentless `profiles` row (only the bad `sources` row is deleted, not the profile). No cascade-delete-profile endpoint was built to close this, since the leftover row has zero content and is unreachable — not worth the extra plumbing.
- `/proxy/segment` is intentionally left ungated (no `requireProfile`). The encoded URL carries no channel/source id to check ownership against, and the real ownership check already happened at `/proxy/stream/channel/:id`, which required a valid token to obtain the manifest containing these segment URLs in the first place. Equivalent exposure to the pre-Phase-2.5 "segments go straight to the CDN" behavior, just now routed through the local server.

---

### Phase 3 — Movies & Series ⬜ NOT STARTED

Comes before Personalization & Resume (Phase 4) because Continue Watching has nothing real to track until Movies/Series playback exists. Depends on Phase 2.5 for account scoping.

**Schema** (`apps/server/src/db/schema.ts`, additive migrations guarded via `PRAGMA table_info` so repeated server starts don't re-run them):
- `vod`: add `duration INTEGER` (seconds; populated by Xtream `get_vod_info`, left `NULL` for M3U sources).
- `episodes`: add `CREATE INDEX IF NOT EXISTS idx_episodes_series ON episodes(series_id)` (currently missing).
- `watch_history`'s `profile_id`/`UNIQUE`/`duration` shape is already handled by Phase 2.5 — nothing further needed here.

**Xtream Codes client — new `apps/server/src/services/xtreamClient.ts`:**
- JSON REST client against `{host}/player_api.php?username=&password=&action=`.
- Bulk sync on source-add/re-sync: `get_live_streams` (+ `get_live_categories`) → `channels`; `get_vod_streams` (+ `get_vod_categories`) → `vod`; `get_series` (+ `get_series_categories`) → `series`. No per-item detail calls during bulk sync — keeps sync fast.
- **Lazy backfill** (on-demand, matching the on-demand-loading principle): `get_vod_info` and `get_series_info` (duration, plot, full episode list) are only called the first time a user opens that movie/series detail page, then cached into the row so it's a one-time cost.
- Export `syncXtreamLive`, `syncXtreamVod`, `syncXtreamSeries` as separate functions (not one monolith), plus `fetchVodDetail(vodId)` / `fetchSeriesEpisodes(seriesId)` for the lazy backfill.
- Defensive field handling — Xtream panel field names/availability vary by provider; skip and log malformed entries rather than aborting the whole sync (mirrors the existing per-source try/catch resilience already in `playlist.ts`).

**M3U heuristic fallback — modify `apps/server/src/services/m3uParser.ts`:**
- Add `classifyEntry()`: group-title keyword matching (Movies/VOD/Series/TV Shows) plus an `SxxEyy` regex on the name field to bucket each entry into channel / vod / series-episode.
- Series-episode matches need a derived parent `series` row (keyed by source + title, since M3U has no stable series ID) created before inserting the episode.
- **Document as best-effort, not a bug to chase further**: no duration metadata ever available from M3U; inconsistent naming across providers will produce duplicate/missed series groupings. The channel-only path (today's behavior) is the default fallback when no group/name pattern matches, so existing channel-only users see zero regression.

**New API routes:**
- `apps/server/src/routes/vod.ts`: `GET /api/vod` (source/category/search/page/limit, same pattern as `channels.ts`), `GET /api/vod/:id` (triggers Xtream lazy backfill if `duration IS NULL`).
- `apps/server/src/routes/series.ts`: `GET /api/series`, `GET /api/series/:id`, `GET /api/series/:id/episodes` (triggers lazy backfill if no episodes exist yet).
- `apps/server/src/routes/proxy.ts`: add `GET /stream/vod/:id`, `GET /stream/episode/:id` (same proxy core as the existing channel stream route).
- `apps/server/src/routes/playlist.ts`: extend `POST /sources/:id/sync` to branch on `source.type === 'xtream'` and call the three `xtreamClient.sync*` functions, summing counts into the response.
- All of the above use `requireProfile` + `req.profileId` (Phase 2.5) to scope every query/stream — same join-through-`sources` pattern as `channels.ts`, applied from the start rather than retrofitted later.

**New frontend** (`apps/web/src/pages/`, `apps/web/src/components/`):
- `MoviesPage.tsx` (replaces the current placeholder stub in `App.tsx`) — virtualized grid via TanStack Virtual (already a dependency, first real usage), `MovieCard.tsx` / `MovieGrid.tsx`.
- `MovieDetailPage.tsx` (`/movies/:id`) — poster/plot/rating/play, reuses `VideoPlayer`.
- `SeriesPage.tsx` + `SeriesCard.tsx`, same grid pattern.
- `SeriesDetailPage.tsx` (`/series/:id`) — seasons accordion (`SeasonAccordion.tsx`, `EpisodeRow.tsx`), triggers episode lazy backfill.
- Build all of the above with responsive Tailwind classes from the start (no separate mobile retrofit needed for new components — see Phase 5), and with optional `favorited`/`progress` props pre-wired for Phase 4 so these components aren't reshaped twice.

---

### Phase 4 — Personalization & Resume ⬜ NOT STARTED

Depends on Phase 3 (needs real VOD/episode rows and stream routes to track resume against) and Phase 2.5 (favorites/watch_history are already scoped per-account by schema; these routes just need to filter by `req.profileId`).

**Favorites API — new `apps/server/src/routes/favorites.ts`:**
- `GET /api/favorites?type=channel|vod|series` — scoped by `WHERE profile_id = ?` (direct column from Phase 2.5, no join needed), server-side joined/enriched (title/cover pulled from the relevant table), so Home needs exactly one call to get display-ready favorites instead of N follow-up lookups.
- `POST /api/favorites` (`item_type`, `item_id`) — `INSERT OR IGNORE` with `profile_id = req.profileId`, relying on the `UNIQUE(profile_id, item_type, item_id)` constraint (Phase 2.5) so double-favoriting is a no-op.
- `DELETE /api/favorites/:item_type/:item_id` — scoped to `req.profileId`.

**Watch history API — new `apps/server/src/routes/watchHistory.ts` + `apps/server/src/services/watchHistory.ts`:**
- `GET /api/watch-history?limit=20` — scoped to `req.profileId`, most-recent-first, enriched the same way, server-side filtered to exclude "completed" items via a shared `isCompleted(position, duration)` helper (≈92% watched or ≤60s remaining, whichever first) so the Continue Watching payload stays small.
- `PUT /api/watch-history` — upsert (`ON CONFLICT(profile_id, item_type, item_id) DO UPDATE`), only possible because of the Phase 2.5 `UNIQUE` constraint.
- `POST /api/watch-history/beacon` — same upsert, reachable via `navigator.sendBeacon` (which only does POST, and is used specifically because regular `fetch`/`axios` calls can be cancelled mid-flight during page teardown — this is the actual fix for unreliable resume). Beacon requests still carry the bearer token (Phase 2.5) so they resolve to the right account.
- `DELETE /api/watch-history/:item_type/:item_id` — explicit "remove from Continue Watching" without deleting underlying watch data.

**Frontend position tracking:**
- New `apps/web/src/store/watchHistoryStore.ts` (kept separate from `playerStore` — distinct lifecycle: debounce timer, unload-flush, server sync — rather than coupling VOD-only logic into live-channel playback state).
- `apps/web/src/hooks/useHls.ts` / `apps/web/src/components/player/VideoPlayer.tsx`: add a `timeupdate` listener that calls `updatePosition()`, gated to only fire for VOD/episode content (never live channels, which have no position concept).
- Flush triggers: debounced write every ~5–10s during normal playback, **plus** immediate flush on `pause`, `visibilitychange`, and `pagehide` (not `beforeunload` — unreliable on mobile Safari, and mobile matters here per the product principles).
- Resume UX: fetch the saved position before mounting the player on a detail page, and present an explicit "Resume at mm:ss" vs. "Start over" choice rather than silently auto-seeking.

**Home page — new `apps/web/src/pages/HomePage.tsx`:**
- Becomes the **new default route**, replacing today's full-channel-list `/live`. On mount, fires only `GET /api/watch-history` and `GET /api/favorites` — never a full catalog endpoint.
- Renders a Continue Watching rail (`components/home/ContinueWatchingRail.tsx`) and favorited channels/movies/series grids (`components/home/FavoritesGrid.tsx`).
- No separate `/favorites` or `/history` pages — both are folded into Home (capped, e.g. last 20 watch-history entries). The two dead sidebar links pointing at non-existent routes are removed as part of this.

**Favorite-toggle component:**
- New `apps/web/src/components/shared/FavoriteButton.tsx` + `apps/web/src/store/favoritesStore.ts` (a local id-set populated once from `GET /api/favorites`, so every card can synchronously check favorited-state and toggle optimistically). Wired into `ChannelCard.tsx` (currently has no favorite affordance) plus the new `MovieCard`/`SeriesCard`.

**Routing (`apps/web/src/App.tsx`, `apps/web/src/components/layout/Sidebar.tsx`):**
- Root path and catch-all redirect change from `/live` to `/home`. `/live` remains a real route — the full live-channel Browse view — just no longer the default.
- Sidebar: add Home as the first nav item; relabel `/live` to "Browse Channels" to reinforce that it's a deliberate full-catalog view, not the default; remove the dead `/favorites` and `/history` links.

---

### Phase 5 — Mobile-Responsive Retrofit ⬜ NOT STARTED

Not a standalone build phase — responsive classes are added to every new component as it's authored in Phases 3–4. This phase is the short cleanup pass for the three pre-existing components that predate the responsive convention, plus the deferred custom player controls.

- **Breakpoint convention**: Tailwind defaults (no `tailwind.config.js` changes needed). Mobile-first base classes; `md:` is the cutoff where desktop chrome (sidebar, multi-column grids) takes over.
- `Sidebar.tsx` (currently fixed `w-56`, always rendered, zero breakpoints): hidden below `md`; replaced on small screens by a new `apps/web/src/components/layout/BottomNav.tsx` (Home/Browse Channels/Movies/Series/Settings).
- `TopBar.tsx`: hide the hamburger menu button below `md` (nothing to toggle once Sidebar is replaced by BottomNav on mobile); make `SearchBar` full-width on mobile instead of a fixed `max-w-md`.
- `LivePage.tsx` / `ChannelList.tsx`: currently a fixed `w-72` side panel — switch to a stacked column layout on mobile (list above/below the player) and `w-72` only at `md` and above.
- **Custom player controls** — new `apps/web/src/components/player/PlayerControls.tsx` replacing the native `<video controls>` element (the Phase 2 leftover item), built once with touch-sized targets so it works for both mouse and touch without a second pass. Includes play/pause, seek bar (VOD/episode only — live has no seek), volume, fullscreen; the seek bar doubles as the resume-position progress visual from Phase 4.

---

### Phase 6 — Deployment ⬜ NOT STARTED (final phase, by design)

Target: a cloud PaaS (Fly.io/Railway/Render-style — container-based, ephemeral filesystem by default unless a volume is explicitly attached).

- **`Dockerfile`** (root, multi-stage): `node:20-bookworm-slim` base — **not** alpine, since `better-sqlite3`'s native binding has known musl/glibc ABI issues on alpine. Stages: deps (copy manifests + lockfile only, `pnpm install --frozen-lockfile` — must run *inside* this Linux stage; the current Windows-built `node_modules` is binary-incompatible and must never be copied in) → build (`tsc` for server, `vite build` for web) → runtime (slim image, production-only `node_modules`, both dist outputs). Install `python3 make g++` in the deps stage as a fallback in case `better-sqlite3` has no prebuilt binary for the target platform/arch and falls back to source compilation.
- **Static serving**: serve the built frontend directly from Express in production (`NODE_ENV`-gated `express.static` + SPA catch-all) rather than a second Nginx container — keeps the deploy to one service + one volume.
- **`docker-compose.yml`** (root): one app service, one volume covering the **entire** `data/` directory (not just the `.db` file — WAL mode's sidecar files must survive restarts too, or an ungraceful restart can look like corruption).
- **`.env.example`** (root, first created in Phase 2.5 for `CREDENTIAL_ENCRYPTION_KEY` — extended here): `PORT` and `DB_PATH` are already env-driven in code, just need documenting with absolute container paths; new `CORS_ORIGIN` (replaces the hardcoded `localhost:3000` in `app.ts`, mostly moot once same-origin static serving is in place but still useful for dev/split-deploy); new `VITE_API_BASE_URL` (frontend env var, safe relative-path fallback so it isn't a hard requirement). Since Phase 2.5 introduced bearer-token auth via the `Authorization` header, the `cors()` call must explicitly add `allowedHeaders: ['Content-Type', 'Authorization']` once `CORS_ORIGIN` is genuinely cross-origin — same-origin local dev is unaffected, but this is easy to forget and will silently break login from a split frontend/backend deploy if missed.
- **Lower-priority polish**, carried forward, not blocking deployment: EPG integration (now/next bar, `epg-parser` + `node-cron`), Xtream Codes input type on `SetupPage` (the schema and sync logic support it from Phase 3; this is just the setup-form UI), scheduled auto-sync (`node-cron`).

---

## 5. Database Schema (SQLite)

All tables created on first server start via `db/schema.ts`; additive migrations (Phase 2.5, Phase 3) run after the initial `CREATE TABLE IF NOT EXISTS` block, each guarded so they only apply once.

```sql
profiles      -- one per real person, identified via hashed credentials, no separate login (Phase 2.5)
device_tokens -- per-device bearer tokens, many per profile — the cross-device mechanism (Phase 2.5)
sources       -- M3U URL or Xtream credentials; scoped to a profile, credential_hash for identity lookup
channels      -- parsed channels (CASCADE deleted with source)
vod           -- VOD items                        (+ duration, Phase 3)
series        -- series headers
episodes      -- episodes linked to series          (+ idx_episodes_series, Phase 3)
favorites     -- starred items, scoped per profile (Phase 2.5 schema; used from Phase 4)
watch_history -- resume position, scoped per profile, vod/episode only (Phase 2.5 schema; used from Phase 4)
```

---

## 6. Backend API

Every route below requires `Authorization: Bearer <token>` (Phase 2.5) except `POST /api/sources`, which is reachable with no token (first-time login/signup) and returns one in its response when issued.

### Sources
```
POST   /api/sources              Resolve-or-create account from credentials (no token), or attach a
                                  source to the current account (with token); returns { ...source, token }
GET    /api/sources              List MY sources
DELETE /api/sources/:id          Delete source + cascade data (must be mine)
POST   /api/sources/:id/sync     Re-fetch + re-parse (M3U) or re-sync (Xtream, Phase 3)
GET    /api/sources/:id/status   Channel count + last synced
```

### Content
```
GET  /api/channels?source=&group=&search=&page=&limit=
GET  /api/groups
GET  /api/vod?source=&category=&search=&page=&limit=          (Phase 3)
GET  /api/vod/:id                                              (Phase 3 — triggers lazy detail backfill)
GET  /api/series?source=&category=&search=&page=&limit=        (Phase 3)
GET  /api/series/:id                                            (Phase 3)
GET  /api/series/:id/episodes                                  (Phase 3 — triggers lazy episode backfill)
```

### Personalization & resume (Phase 4)
```
GET    /api/favorites?type=
POST   /api/favorites
DELETE /api/favorites/:item_type/:item_id
GET    /api/watch-history?limit=
PUT    /api/watch-history
POST   /api/watch-history/beacon   For navigator.sendBeacon on pagehide/visibilitychange
DELETE /api/watch-history/:item_type/:item_id
```

### Proxy
```
GET  /proxy/stream/channel/:id    Pipe channel stream with CORS headers (ownership-checked, Phase 2.5)
GET  /proxy/stream/vod/:id        (Phase 3)
GET  /proxy/stream/episode/:id    (Phase 3)
GET  /proxy/segment?url=<base64url>   Segment proxy (ungated by design — see Phase 2.5 implementation notes)
```

---

## 7. Known Issues & Next Priorities

| Issue | Status | Fix |
|---|---|---|
| Segments not proxied (CORS-blocked streams fail) | **Fixed** | `/proxy/segment` endpoint + manifest rewrite, Phase 2 remainder |
| No authentication or per-account isolation — any source/channel is globally visible | **Fixed** | Phase 2.5 — credential-derived identity + `req.profileId` scoping |
| `playlist.ts`/`proxy.ts` routes have zero ownership checks (cross-tenant data/content-access hole the moment a second account exists) | **Fixed** | Phase 2.5 |
| Xtream passwords (and M3U URLs) stored in plaintext | **Fixed** | Phase 2.5 — AES-256-GCM encrypt at rest |
| No custom player controls UI | Open | Phase 5, built once with touch sizing |
| M3U sources have no live/VOD/series differentiation | Open | Phase 3 — `classifyEntry()` heuristic (best-effort, documented limitation) |
| Favorites & watch history tables exist but are completely unused | Open | Phase 4 |
| Default view shows the full catalog (overwhelming, slow) | Open | Phase 4 — Home becomes default route |
| Channel list not virtualised | Open | Phase 3 — TanStack Virtual (first used for Movies grid, then applied to channel Browse view) |
| Zero responsive design anywhere in the UI | Open | Phases 3–5 — built-in for new components, retrofit pass for Sidebar/TopBar/ChannelList |
| No Docker/env config / not deployable as-is (Windows-built native module) | Open | Phase 6 |
| No EPG | Open — deprioritized | Phase 6, lower-priority polish |

---

## 8. Key Implementation Notes

- **Proxy**: Uses Node native `http`/`https` not axios — avoids `Parse Error: Data after Connection: close` that axios throws on malformed IPTV responses. The same `proxyStream` core will be reused for segment proxying (Phase 2 remainder) and VOD/episode streams (Phase 3) rather than duplicated.
- **hls.js version**: Must be ≥ 1.6.0 — earlier versions have a `programDateTime` crash bug on streams without `EXT-X-PROGRAM-DATE-TIME` tags.
- **SQLite WAL mode**: Enabled on startup for better concurrent read performance. Carries a deployment implication (Phase 6): the persistent volume must cover the whole `data/` directory, not just the `.db` file, since WAL mode writes sidecar files alongside it.
- **Foreign key race condition**: If a source is deleted while sync is in flight, the channel insert returns `SQLITE_CONSTRAINT_FOREIGNKEY` — caught and returned as 409, server does not crash.
- **Resume tracking is VOD/episode-only.** Live channels never get a `watch_history` row — there's no "position" concept for a live stream, only for content with a fixed duration.
- **Xtream is the full-fidelity content path; M3U is best-effort.** When a source has real Xtream credentials, Movies/Series get real posters, plots, durations, and clean season/episode structure. M3U-only sources get a heuristic, lossy approximation — this is an accepted, documented limitation, not a bug to keep chasing.
- **Credentials are the identity.** A SHA-256 hash of the submitted M3U URL or Xtream login is the lookup key for an account (`profiles`) — there's no separate username/password. Device session tokens are stored hashed, never raw, since a leaked raw token is full account access with no second factor — the same treatment as a password, not a typical "session ID."
- **Dev DB was wiped, not migrated, for the Phase 2.5 schema reshape** — `favorites`/`watch_history` were unused, so a clean recreate was simpler and safer than a backfill script that would only ever run once.

---

*Last updated: Phase 1, Phase 2, and Phase 2.5 all complete. Segment-level proxying closed out the last Phase 2 gap. Phase 2.5 (Identity & Multi-Tenancy) shipped credential-derived accounts, per-device bearer tokens, ownership retrofits across `playlist.ts`/`channels.ts`/`proxy.ts`, and AES-256-GCM credential encryption at rest — manually verified end-to-end (signup, returning login from a fresh device, cross-account isolation, failed-sync rollback). Movies & Series (Phase 3) is next, and still precedes Personalization & Resume (Phase 4) since the latter depends on the former. Mobile-responsive design is built into Phases 3–4 rather than treated as a separate retrofit. Deployment (Phase 6) is explicitly last; SQLite is kept rather than migrating to Postgres.*
