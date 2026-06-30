import Database from 'better-sqlite3'
import path from 'path'

const DB_PATH = process.env.DB_PATH ?? path.join(process.cwd(), '../../data/iptv.db')

let db: Database.Database

export function getDb(): Database.Database {
  if (!db) {
    db = new Database(DB_PATH)
    db.pragma('journal_mode = WAL')
    db.pragma('foreign_keys = ON')
    migrate(db)
  }
  return db
}

function columnExists(db: Database.Database, table: string, column: string): boolean {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]
  return cols.some((c) => c.name === column)
}

function addColumnIfMissing(db: Database.Database, table: string, columnDef: string) {
  const columnName = columnDef.trim().split(/\s+/)[0]
  if (!columnExists(db, table, columnName)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${columnDef}`)
  }
}

function migrate(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS profiles (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      label       TEXT,
      created_at  INTEGER DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS device_tokens (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      profile_id    INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      token_hash    TEXT NOT NULL UNIQUE,
      created_at    INTEGER DEFAULT (unixepoch()),
      last_seen_at  INTEGER
    );

    CREATE INDEX IF NOT EXISTS idx_device_tokens_profile ON device_tokens(profile_id);

    CREATE TABLE IF NOT EXISTS sources (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      name        TEXT NOT NULL,
      type        TEXT NOT NULL CHECK(type IN ('m3u', 'xtream')),
      m3u_url     TEXT,
      xtream_host TEXT,
      xtream_user TEXT,
      xtream_pass TEXT,
      epg_url     TEXT,
      last_synced INTEGER,
      created_at  INTEGER DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS channels (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      source_id   INTEGER REFERENCES sources(id) ON DELETE CASCADE,
      tvg_id      TEXT,
      name        TEXT NOT NULL,
      logo_url    TEXT,
      group_title TEXT,
      stream_url  TEXT NOT NULL,
      catchup_url TEXT,
      sort_order  INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS vod (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      source_id   INTEGER REFERENCES sources(id) ON DELETE CASCADE,
      ext_id      TEXT,
      title       TEXT NOT NULL,
      cover_url   TEXT,
      category    TEXT,
      stream_url  TEXT NOT NULL,
      rating      TEXT,
      year        INTEGER,
      plot        TEXT
    );

    CREATE TABLE IF NOT EXISTS series (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      source_id   INTEGER REFERENCES sources(id) ON DELETE CASCADE,
      ext_id      TEXT,
      title       TEXT NOT NULL,
      cover_url   TEXT,
      category    TEXT,
      plot        TEXT,
      rating      TEXT
    );

    CREATE TABLE IF NOT EXISTS episodes (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      series_id   INTEGER REFERENCES series(id) ON DELETE CASCADE,
      season      INTEGER,
      episode     INTEGER,
      title       TEXT,
      stream_url  TEXT NOT NULL,
      duration    INTEGER
    );

    CREATE INDEX IF NOT EXISTS idx_channels_source ON channels(source_id);
    CREATE INDEX IF NOT EXISTS idx_channels_group  ON channels(group_title);
    CREATE INDEX IF NOT EXISTS idx_vod_source      ON vod(source_id);
    CREATE INDEX IF NOT EXISTS idx_series_source   ON series(source_id);

    CREATE INDEX IF NOT EXISTS idx_episodes_series ON episodes(series_id);
    -- ext_id is NULL for every M3U-derived vod/series row (M3U has no stable
    -- upstream id), and SQLite treats each NULL as distinct in a unique index —
    -- so these two are true no-ops for M3U rows and only constrain Xtream-derived
    -- rows, where they back the sync upsert (ON CONFLICT(source_id, ext_id)).
    CREATE UNIQUE INDEX IF NOT EXISTS idx_vod_source_ext ON vod(source_id, ext_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_series_source_ext ON series(source_id, ext_id);
    -- Natural key for an episode within a series, for both M3U- and Xtream-derived
    -- rows alike — avoids needing an ext_id column on episodes.
    CREATE UNIQUE INDEX IF NOT EXISTS idx_episodes_series_season_ep ON episodes(series_id, season, episode);
  `)

  // One-time reshape: favorites/watch_history were unused (no routes, no frontend),
  // so this recreates them in their Phase 2.5 final shape rather than migrating data.
  // Guarded on profile_id's absence so it only ever runs once per database.
  if (!columnExists(db, 'favorites', 'profile_id')) {
    db.exec(`
      DROP TABLE IF EXISTS favorites;
      CREATE TABLE favorites (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        profile_id  INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        item_type   TEXT NOT NULL CHECK(item_type IN ('channel','vod','series')),
        item_id     INTEGER NOT NULL,
        added_at    INTEGER DEFAULT (unixepoch()),
        UNIQUE(profile_id, item_type, item_id)
      );
      CREATE INDEX IF NOT EXISTS idx_favorites_profile ON favorites(profile_id);
    `)
  }

  if (!columnExists(db, 'watch_history', 'profile_id')) {
    db.exec(`
      DROP TABLE IF EXISTS watch_history;
      CREATE TABLE watch_history (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        profile_id  INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        item_type   TEXT NOT NULL CHECK(item_type IN ('vod','episode')),
        item_id     INTEGER NOT NULL,
        position    INTEGER DEFAULT 0,
        duration    INTEGER,
        watched_at  INTEGER DEFAULT (unixepoch()),
        UNIQUE(profile_id, item_type, item_id)
      );
      CREATE INDEX IF NOT EXISTS idx_watch_history_profile ON watch_history(profile_id);
    `)
  }

  addColumnIfMissing(db, 'sources', 'profile_id INTEGER REFERENCES profiles(id) ON DELETE CASCADE')
  addColumnIfMissing(db, 'sources', 'credential_hash TEXT')
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_sources_credential_hash ON sources(credential_hash)')
  db.exec('CREATE INDEX IF NOT EXISTS idx_sources_profile ON sources(profile_id)')

  addColumnIfMissing(db, 'vod', 'duration INTEGER')
}
