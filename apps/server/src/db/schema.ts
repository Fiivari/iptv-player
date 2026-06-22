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

function migrate(db: Database.Database) {
  db.exec(`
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

    CREATE TABLE IF NOT EXISTS favorites (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      item_type   TEXT NOT NULL CHECK(item_type IN ('channel','vod','series')),
      item_id     INTEGER NOT NULL,
      added_at    INTEGER DEFAULT (unixepoch()),
      UNIQUE(item_type, item_id)
    );

    CREATE TABLE IF NOT EXISTS watch_history (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      item_type   TEXT NOT NULL,
      item_id     INTEGER NOT NULL,
      position    INTEGER DEFAULT 0,
      watched_at  INTEGER DEFAULT (unixepoch())
    );

    CREATE INDEX IF NOT EXISTS idx_channels_source ON channels(source_id);
    CREATE INDEX IF NOT EXISTS idx_channels_group  ON channels(group_title);
    CREATE INDEX IF NOT EXISTS idx_vod_source      ON vod(source_id);
    CREATE INDEX IF NOT EXISTS idx_series_source   ON series(source_id);
  `)
}
