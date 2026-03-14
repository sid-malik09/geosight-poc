import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const bbox = searchParams.get('bbox');

  let rows;
  if (bbox) {
    const [south, west, north, east] = bbox.split(',').map(Number);
    rows = db
      .prepare(
        `SELECT * FROM buildings
         WHERE centroid_lat BETWEEN ? AND ?
         AND centroid_lng BETWEEN ? AND ?`
      )
      .all(south, north, west, east);
  } else {
    rows = db.prepare('SELECT * FROM buildings').all();
  }

  // Build GeoJSON FeatureCollection
  const features = (rows as Record<string, unknown>[]).map((row) => ({
    type: 'Feature' as const,
    id: row.id,
    geometry: JSON.parse(row.geometry as string),
    properties: {
      id: row.id,
      building_name: row.building_name,
      area_sqm: row.area_sqm,
      confidence_score: row.confidence_score,
      confidence_tier: row.confidence_tier,
      source_google: row.source_google,
      source_osm: row.source_osm,
      source_cadastral: row.source_cadastral,
      source_mappls: row.source_mappls,
      iou_google_osm: row.iou_google_osm,
      conflict_notes: row.conflict_notes,
      floor_count: row.floor_count,
      verification_status: row.verification_status,
    },
  }));

  return NextResponse.json({
    type: 'FeatureCollection',
    features,
  });
}
