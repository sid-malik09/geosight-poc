/**
 * Seed script — generates synthetic building footprint data for
 * Greater Kailash M Block Market, Delhi, runs conflation, and
 * populates the SQLite database.
 */
import Database from 'better-sqlite3';
import path from 'path';
import { v4 as uuid } from 'uuid';
import { matchBuildings, type SourceBuilding } from '../lib/conflation';

// ── Database setup (standalone, not importing db.ts which uses process.cwd) ──
const dbPath = path.join(__dirname, '..', '..', 'geosight.db');
const db = new Database(dbPath);
db.pragma('journal_mode = WAL');

db.exec(`
  DROP TABLE IF EXISTS floors;
  DROP TABLE IF EXISTS buildings;

  CREATE TABLE buildings (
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

  CREATE TABLE floors (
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

// ── Helper: create a rectangular building polygon ──
function makeRect(
  lat: number,
  lng: number,
  widthM: number,
  heightM: number,
  rotationDeg: number = 0
): GeoJSON.Polygon {
  // Convert meters to approximate degrees
  const dLat = heightM / 111320;
  const dLng = widthM / (111320 * Math.cos((lat * Math.PI) / 180));

  // Four corners centered on (lng, lat)
  let corners: [number, number][] = [
    [-dLng / 2, -dLat / 2],
    [dLng / 2, -dLat / 2],
    [dLng / 2, dLat / 2],
    [-dLng / 2, dLat / 2],
  ];

  // Rotate
  if (rotationDeg !== 0) {
    const rad = (rotationDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    corners = corners.map(([x, y]) => [
      x * cos - y * sin,
      x * sin + y * cos,
    ]);
  }

  // Translate to absolute coords and close the ring
  const ring: [number, number][] = corners.map(([x, y]) => [lng + x, lat + y]);
  ring.push(ring[0]);

  return { type: 'Polygon', coordinates: [ring] };
}

// ── Helper: jitter a polygon to simulate a different source ──
function jitterPolygon(
  poly: GeoJSON.Polygon,
  shiftM: number,
  scaleFactor: number
): GeoJSON.Polygon {
  const ring = poly.coordinates[0];
  // Compute centroid
  const cx = ring.slice(0, -1).reduce((s, p) => s + p[0], 0) / (ring.length - 1);
  const cy = ring.slice(0, -1).reduce((s, p) => s + p[1], 0) / (ring.length - 1);

  // Random shift in degrees
  const shiftLat = (shiftM / 111320) * (Math.random() - 0.5) * 2;
  const shiftLng =
    (shiftM / (111320 * Math.cos((cy * Math.PI) / 180))) *
    (Math.random() - 0.5) *
    2;

  const newRing: [number, number][] = ring.map(([x, y]) => {
    // Scale from centroid
    const sx = cx + (x - cx) * scaleFactor;
    const sy = cy + (y - cy) * scaleFactor;
    // Shift
    return [sx + shiftLng, sy + shiftLat];
  });

  return { type: 'Polygon', coordinates: [newRing] };
}

// ── Generate buildings for GK M Block Market ──
// Center: 28.5485°N, 77.2400°E — approximate location of M Block Market, GK-I
const CENTER_LAT = 28.5485;
const CENTER_LNG = 77.2400;

interface BuildingSpec {
  name: string;
  lat: number;
  lng: number;
  width: number; // meters
  height: number; // meters
  rotation: number;
  scenario: 'high' | 'medium' | 'low_google_only' | 'low_osm_only';
}

// 42 buildings arranged around M Block Market — shops along the market ring road,
// plus some larger buildings and side-lane shops
const buildingSpecs: BuildingSpec[] = [
  // ── Main market ring — south side ──
  { name: 'Bikanervala', lat: 28.5478, lng: 77.2392, width: 12, height: 8, rotation: 5, scenario: 'high' },
  { name: 'Fabindia', lat: 28.5478, lng: 77.2395, width: 10, height: 9, rotation: 5, scenario: 'high' },
  { name: 'Meena Bazaar', lat: 28.5478, lng: 77.2398, width: 14, height: 10, rotation: 3, scenario: 'medium' },
  { name: 'SBI Branch', lat: 28.5477, lng: 77.2401, width: 15, height: 12, rotation: 0, scenario: 'high' },
  { name: 'Nalli Silks', lat: 28.5477, lng: 77.2404, width: 11, height: 9, rotation: 0, scenario: 'medium' },
  { name: 'Jagdish Store', lat: 28.5477, lng: 77.2407, width: 8, height: 7, rotation: 0, scenario: 'medium' },
  { name: 'Anand Sweets', lat: 28.5478, lng: 77.2410, width: 9, height: 8, rotation: -3, scenario: 'high' },

  // ── Main market ring — east side ──
  { name: 'Big Bazaar Express', lat: 28.5480, lng: 77.2412, width: 18, height: 14, rotation: -10, scenario: 'high' },
  { name: 'Archies Gallery', lat: 28.5483, lng: 77.2413, width: 8, height: 7, rotation: -5, scenario: 'medium' },
  { name: 'Haldiram', lat: 28.5486, lng: 77.2413, width: 12, height: 10, rotation: 0, scenario: 'high' },
  { name: 'Shoppers Stop', lat: 28.5489, lng: 77.2412, width: 20, height: 16, rotation: 5, scenario: 'high' },
  { name: 'UCO Bank', lat: 28.5492, lng: 77.2411, width: 14, height: 10, rotation: 5, scenario: 'medium' },

  // ── Main market ring — north side ──
  { name: 'Da Milano', lat: 28.5494, lng: 77.2408, width: 9, height: 8, rotation: -5, scenario: 'medium' },
  { name: 'Forest Essentials', lat: 28.5494, lng: 77.2405, width: 10, height: 8, rotation: 0, scenario: 'medium' },
  { name: 'Starbucks', lat: 28.5494, lng: 77.2402, width: 12, height: 10, rotation: 0, scenario: 'high' },
  { name: 'Good Earth', lat: 28.5494, lng: 77.2399, width: 14, height: 11, rotation: 3, scenario: 'high' },
  { name: 'FabCafe', lat: 28.5493, lng: 77.2396, width: 8, height: 7, rotation: 5, scenario: 'medium' },
  { name: 'VLCC', lat: 28.5493, lng: 77.2393, width: 10, height: 9, rotation: 5, scenario: 'high' },

  // ── Main market ring — west side ──
  { name: 'Om Book Shop', lat: 28.5491, lng: 77.2391, width: 9, height: 8, rotation: 10, scenario: 'medium' },
  { name: 'Keventers', lat: 28.5488, lng: 77.2390, width: 7, height: 6, rotation: 5, scenario: 'medium' },
  { name: 'ICICI ATM', lat: 28.5485, lng: 77.2390, width: 5, height: 4, rotation: 0, scenario: 'low_google_only' },
  { name: 'Body Shop', lat: 28.5482, lng: 77.2391, width: 10, height: 8, rotation: -5, scenario: 'high' },

  // ── Interior cluster ──
  { name: 'Market Office', lat: 28.5485, lng: 77.2400, width: 20, height: 15, rotation: 0, scenario: 'high' },
  { name: 'Parking Structure', lat: 28.5485, lng: 77.2404, width: 25, height: 20, rotation: 0, scenario: 'medium' },

  // ── Side lanes — east ──
  { name: 'Boutique A', lat: 28.5480, lng: 77.2416, width: 7, height: 6, rotation: 0, scenario: 'medium' },
  { name: 'Tailor Shop', lat: 28.5482, lng: 77.2416, width: 6, height: 5, rotation: 0, scenario: 'low_osm_only' },
  { name: 'Jewelry Store', lat: 28.5484, lng: 77.2416, width: 8, height: 7, rotation: 0, scenario: 'medium' },
  { name: 'Medical Store', lat: 28.5486, lng: 77.2417, width: 6, height: 5, rotation: 0, scenario: 'low_google_only' },

  // ── Side lanes — south ──
  { name: 'Laundry Service', lat: 28.5474, lng: 77.2396, width: 7, height: 5, rotation: 10, scenario: 'low_osm_only' },
  { name: 'Optical Store', lat: 28.5474, lng: 77.2399, width: 8, height: 6, rotation: 5, scenario: 'medium' },
  { name: 'Mobile Repair', lat: 28.5474, lng: 77.2402, width: 5, height: 4, rotation: 0, scenario: 'low_google_only' },
  { name: 'Electronics Hub', lat: 28.5474, lng: 77.2405, width: 10, height: 8, rotation: -5, scenario: 'high' },

  // ── Residential / mixed nearby ──
  { name: 'Residential Block A', lat: 28.5498, lng: 77.2395, width: 22, height: 18, rotation: 0, scenario: 'high' },
  { name: 'Residential Block B', lat: 28.5498, lng: 77.2402, width: 20, height: 16, rotation: 0, scenario: 'high' },
  { name: 'Clinic', lat: 28.5498, lng: 77.2408, width: 12, height: 10, rotation: 0, scenario: 'medium' },
  { name: 'Community Hall', lat: 28.5472, lng: 77.2408, width: 16, height: 14, rotation: -5, scenario: 'high' },
  { name: 'Temple Complex', lat: 28.5470, lng: 77.2395, width: 18, height: 15, rotation: 10, scenario: 'high' },

  // ── Additional small shops ──
  { name: 'Chai Point', lat: 28.5480, lng: 77.2395, width: 5, height: 4, rotation: 0, scenario: 'medium' },
  { name: 'Pan Shop', lat: 28.5490, lng: 77.2395, width: 4, height: 3, rotation: 0, scenario: 'low_osm_only' },
  { name: 'Flower Stall', lat: 28.5490, lng: 77.2407, width: 4, height: 3, rotation: 0, scenario: 'low_google_only' },
  { name: 'Shoe Store', lat: 28.5476, lng: 77.2410, width: 9, height: 7, rotation: -5, scenario: 'high' },
  { name: 'Sweet Box', lat: 28.5496, lng: 77.2410, width: 8, height: 6, rotation: 0, scenario: 'medium' },
];

// ── Build source arrays ──
const googleBuildings: SourceBuilding[] = [];
const osmBuildings: SourceBuilding[] = [];

for (const spec of buildingSpecs) {
  const baseGeom = makeRect(spec.lat, spec.lng, spec.width, spec.height, spec.rotation);

  switch (spec.scenario) {
    case 'high': {
      // Both sources, minor differences
      googleBuildings.push({
        source: 'google',
        geometry: baseGeom,
        properties: { name: spec.name },
      });
      osmBuildings.push({
        source: 'osm',
        geometry: jitterPolygon(baseGeom, 1.5, 0.97 + Math.random() * 0.06),
        properties: { name: spec.name },
      });
      break;
    }
    case 'medium': {
      // Both sources, moderate differences — enough shift/scale to produce IoU 0.35-0.7
      googleBuildings.push({
        source: 'google',
        geometry: baseGeom,
        properties: { name: spec.name },
      });
      // Scale factor 0.7-0.85 with 2-3m shift produces reliable MEDIUM IoU
      osmBuildings.push({
        source: 'osm',
        geometry: jitterPolygon(baseGeom, 2 + Math.random() * 1, 0.70 + Math.random() * 0.15),
        properties: { name: spec.name },
      });
      break;
    }
    case 'low_google_only': {
      googleBuildings.push({
        source: 'google',
        geometry: baseGeom,
        properties: { name: spec.name },
      });
      break;
    }
    case 'low_osm_only': {
      osmBuildings.push({
        source: 'osm',
        geometry: baseGeom,
        properties: { name: spec.name },
      });
      break;
    }
  }
}

console.log(`Google buildings: ${googleBuildings.length}`);
console.log(`OSM buildings: ${osmBuildings.length}`);

// ── Run conflation ──
const conflated = matchBuildings(googleBuildings, osmBuildings);

console.log(`Conflated buildings: ${conflated.length}`);
console.log(
  `  HIGH: ${conflated.filter((b) => b.confidence_tier === 'HIGH').length}`
);
console.log(
  `  MEDIUM: ${conflated.filter((b) => b.confidence_tier === 'MEDIUM').length}`
);
console.log(
  `  LOW: ${conflated.filter((b) => b.confidence_tier === 'LOW').length}`
);

// ── Insert into database ──
const insertBuilding = db.prepare(`
  INSERT INTO buildings (
    id, geometry, centroid_lat, centroid_lng, area_sqm, confidence_score,
    confidence_tier, source_google, source_osm, google_geometry, osm_geometry,
    google_area_sqm, osm_area_sqm, iou_google_osm, conflict_notes, building_name
  ) VALUES (
    ?, ?, ?, ?, ?, ?,
    ?, ?, ?, ?, ?,
    ?, ?, ?, ?, ?
  )
`);

const insertFloor = db.prepare(`
  INSERT INTO floors (id, building_id, floor_number, area_sqm, tenant_name, usage_type, occupancy_status, notes)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`);

// Map spec names to conflated buildings by matching centroid proximity
function findSpecName(building: typeof conflated[0]): string {
  let bestDist = Infinity;
  let bestName = 'Unknown Building';
  for (const spec of buildingSpecs) {
    const dist = Math.sqrt(
      Math.pow(building.centroid_lat - spec.lat, 2) +
        Math.pow(building.centroid_lng - spec.lng, 2)
    );
    if (dist < bestDist) {
      bestDist = dist;
      bestName = spec.name;
    }
  }
  return bestName;
}

const insertAll = db.transaction(() => {
  for (const building of conflated) {
    const name = findSpecName(building);
    insertBuilding.run(
      building.id,
      JSON.stringify(building.geometry),
      building.centroid_lat,
      building.centroid_lng,
      building.area_sqm,
      building.confidence_score,
      building.confidence_tier,
      building.sources.google ? 1 : 0,
      building.sources.osm ? 1 : 0,
      building.sources.google ? JSON.stringify(building.sources.google.geometry) : null,
      building.sources.osm ? JSON.stringify(building.sources.osm.geometry) : null,
      building.sources.google?.area ?? null,
      building.sources.osm?.area ?? null,
      building.iou_google_osm,
      building.conflict_notes,
      name
    );
  }

  // ── Add sample floor data for some buildings ──
  const sampleFloors: {
    buildingName: string;
    floors: { floor: number; tenant: string; usage: string; occupancy: string; notes: string }[];
  }[] = [
    {
      buildingName: 'Bikanervala',
      floors: [
        { floor: 0, tenant: 'Bikanervala Restaurant', usage: 'retail', occupancy: 'occupied', notes: 'Ground floor restaurant and sweet shop' },
        { floor: 1, tenant: 'Bikanervala Banquet', usage: 'retail', occupancy: 'occupied', notes: 'First floor banquet hall' },
      ],
    },
    {
      buildingName: 'Fabindia',
      floors: [
        { floor: 0, tenant: 'Fabindia', usage: 'retail', occupancy: 'occupied', notes: 'Clothing and home furnishings' },
        { floor: 1, tenant: 'Fabindia', usage: 'retail', occupancy: 'occupied', notes: 'Extended retail space' },
      ],
    },
    {
      buildingName: 'SBI Branch',
      floors: [
        { floor: 0, tenant: 'State Bank of India', usage: 'office', occupancy: 'occupied', notes: 'Bank branch' },
        { floor: 1, tenant: 'SBI Back Office', usage: 'office', occupancy: 'occupied', notes: 'Administrative' },
        { floor: 2, tenant: '', usage: 'office', occupancy: 'vacant', notes: 'Available for lease' },
      ],
    },
    {
      buildingName: 'Shoppers Stop',
      floors: [
        { floor: 0, tenant: 'Shoppers Stop', usage: 'retail', occupancy: 'occupied', notes: 'Department store ground floor' },
        { floor: 1, tenant: 'Shoppers Stop', usage: 'retail', occupancy: 'occupied', notes: 'Department store first floor' },
        { floor: 2, tenant: 'Shoppers Stop', usage: 'retail', occupancy: 'occupied', notes: 'Department store second floor' },
        { floor: 3, tenant: '', usage: 'warehouse', occupancy: 'occupied', notes: 'Storage' },
      ],
    },
    {
      buildingName: 'Starbucks',
      floors: [
        { floor: 0, tenant: 'Starbucks Coffee', usage: 'retail', occupancy: 'occupied', notes: 'Cafe' },
        { floor: 1, tenant: 'Co-working Space', usage: 'office', occupancy: 'occupied', notes: 'Shared office space' },
      ],
    },
    {
      buildingName: 'Good Earth',
      floors: [
        { floor: 0, tenant: 'Good Earth', usage: 'retail', occupancy: 'occupied', notes: 'Luxury home decor' },
        { floor: 1, tenant: 'Good Earth', usage: 'retail', occupancy: 'occupied', notes: 'Clothing section' },
      ],
    },
    {
      buildingName: 'Market Office',
      floors: [
        { floor: 0, tenant: 'RWA Office', usage: 'office', occupancy: 'occupied', notes: 'Market association office' },
        { floor: 1, tenant: 'Advocate Chambers', usage: 'office', occupancy: 'occupied', notes: 'Legal offices' },
        { floor: 2, tenant: '', usage: 'office', occupancy: 'vacant', notes: '' },
      ],
    },
    {
      buildingName: 'Haldiram',
      floors: [
        { floor: 0, tenant: "Haldiram's", usage: 'retail', occupancy: 'occupied', notes: 'Sweets and snacks counter' },
        { floor: 1, tenant: "Haldiram's Restaurant", usage: 'retail', occupancy: 'occupied', notes: 'Dining area' },
      ],
    },
  ];

  for (const sample of sampleFloors) {
    // Find building ID by name
    const row = db
      .prepare('SELECT id, area_sqm FROM buildings WHERE building_name = ?')
      .get(sample.buildingName) as { id: string; area_sqm: number } | undefined;
    if (!row) continue;

    // Update floor count
    db.prepare('UPDATE buildings SET floor_count = ? WHERE id = ?').run(
      sample.floors.length,
      row.id
    );

    for (const floor of sample.floors) {
      insertFloor.run(
        uuid(),
        row.id,
        floor.floor,
        row.area_sqm * (0.85 + Math.random() * 0.15), // Slightly vary floor areas
        floor.tenant,
        floor.usage,
        floor.occupancy,
        floor.notes
      );
    }
  }
});

insertAll();

console.log('\nDatabase seeded successfully!');
console.log(`Database location: ${dbPath}`);

db.close();
