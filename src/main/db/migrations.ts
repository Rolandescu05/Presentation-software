/**
 * Database migrations. Each entry runs once, in order, and the database's
 * user_version records how many have run. Never edit a migration that has
 * shipped: add a new one at the end instead.
 */
export const migrations: string[] = [
  // 1: library basics (folders, songs, sections, arrangements) and settings.
  `
  CREATE TABLE folders (
    id TEXT PRIMARY KEY,
    parent_id TEXT REFERENCES folders(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'mixed',
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE songs (
    id TEXT PRIMARY KEY,
    folder_id TEXT REFERENCES folders(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    authors TEXT NOT NULL DEFAULT '',
    copyright TEXT NOT NULL DEFAULT '',
    ccli_number TEXT NOT NULL DEFAULT '',
    default_key TEXT NOT NULL DEFAULT '',
    tempo INTEGER,
    language TEXT NOT NULL DEFAULT '',
    tags TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE song_sections (
    id TEXT PRIMARY KEY,
    song_id TEXT NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    number INTEGER,
    label TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL DEFAULT '',
    secondary_body TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE arrangements (
    id TEXT PRIMARY KEY,
    song_id TEXT NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    section_order TEXT NOT NULL DEFAULT '[]',
    is_default INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE INDEX idx_songs_folder ON songs(folder_id);
  CREATE INDEX idx_sections_song ON song_sections(song_id, sort_order);
  CREATE INDEX idx_arrangements_song ON arrangements(song_id);
  `,
  // 2: per-song look (font size, background) and an order for several arrangements.
  `
  ALTER TABLE songs ADD COLUMN style TEXT NOT NULL DEFAULT '{}';
  ALTER TABLE arrangements ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0;
  `,
  // 3: services (orders of worship). Items are kept as JSON: songs by id, Bible passages and slides as shown.
  `
  CREATE TABLE services (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    service_date TEXT NOT NULL DEFAULT '',
    items TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX idx_services_updated ON services(updated_at);
  `,
  // 4: a log of when each song was shown live, and saved looks (themes) for songs.
  // Usage is one row per use rather than a column on songs, so two computers can merge their logs later.
  `
  CREATE TABLE song_usage (
    id TEXT PRIMARY KEY,
    song_id TEXT NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
    used_at TEXT NOT NULL,
    service_id TEXT
  );

  CREATE INDEX idx_song_usage_song ON song_usage(song_id, used_at);

  CREATE TABLE themes (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    style TEXT NOT NULL DEFAULT '{}',
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  `,
  // 5: the media library: background pictures and videos, with the names people gave them.
  `
  CREATE TABLE media (
    file TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    kind TEXT NOT NULL,
    bytes INTEGER NOT NULL DEFAULT 0,
    added_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  `,
  // 6: the Slides library: folders, decks (made in the app or imported from PowerPoint) and audio tracks.
  // A deck's slides are kept as JSON. Media rows of kind 'asset' are files only slides and audio use,
  // so they stay out of the backgrounds library.
  `
  CREATE TABLE slide_folders (
    id TEXT PRIMARY KEY,
    parent_id TEXT REFERENCES slide_folders(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE slide_items (
    id TEXT PRIMARY KEY,
    folder_id TEXT REFERENCES slide_folders(id) ON DELETE SET NULL,
    kind TEXT NOT NULL,
    name TEXT NOT NULL,
    data TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX idx_slide_items_folder ON slide_items(folder_id);
  `,
  // 7: printed songbooks. One row per book edition (DN1 to DN5 have different numbers), and a song's
  // number in each book it is in. Song titles stay clean; "DN5 113" is shown and searched from here.
  // A note is kept from the conversion review, so songs to check against the book can be listed.
  `
  CREATE TABLE songbooks (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL UNIQUE COLLATE NOCASE,
    name TEXT NOT NULL,
    series TEXT NOT NULL DEFAULT '',
    edition INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE songbook_entries (
    songbook_id TEXT NOT NULL REFERENCES songbooks(id) ON DELETE CASCADE,
    number TEXT NOT NULL,
    song_id TEXT NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
    review_note TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (songbook_id, number)
  );

  CREATE INDEX idx_songbook_entries_song ON songbook_entries(song_id);
  `
]
