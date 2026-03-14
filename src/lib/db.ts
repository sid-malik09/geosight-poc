import Database from 'better-sqlite3';
import path from 'path';

const db = new Database(path.join(process.cwd(), 'geosight.db'));

// Enable WAL mode for better concurrent read performance
db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS buildings (
    id TEXT PRIMARY KEY,
    geometry TEXT NOT NULL,
    centroid_lat REAL,
    centroid_lng REAL,
    area_sqm REAL,
    frontage_m REAL,
    confidence_score REAL DEFAULT 0,
    confidence_tier TEXT DEFAULT 'LOW',
    source_google INTEGER DEFAULT 0,
    source_osm INTEGER DEFAULT 0,
    source_cadastral INTEGER DEFAULT 0,
    source_mappls INTEGER DEFAULT 0,
    google_geometry TEXT,
    osm_geometry TEXT,
    google_area_sqm REAL,
    osm_area_sqm REAL,
    iou_google_osm REAL,
    conflict_notes TEXT,
    building_name TEXT,
    floor_count INTEGER,
    verification_status TEXT DEFAULT 'unverified',
    verified_at TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS floors (
    id TEXT PRIMARY KEY,
    building_id TEXT NOT NULL REFERENCES buildings(id),
    floor_number INTEGER NOT NULL,
    area_sqm REAL,
    tenant_name TEXT,
    usage_type TEXT,
    occupancy_status TEXT,
    notes TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );
`);

export default db;
