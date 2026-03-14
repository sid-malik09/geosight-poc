import { NextResponse } from 'next/server';
import db from '@/lib/db';

export async function POST() {
  // For the POC, this endpoint returns the current conflation stats
  // In production, it would re-run the conflation engine
  const stats = db
    .prepare(
      `SELECT
        COUNT(*) as total,
        SUM(CASE WHEN confidence_tier = 'HIGH' THEN 1 ELSE 0 END) as high,
        SUM(CASE WHEN confidence_tier = 'MEDIUM' THEN 1 ELSE 0 END) as medium,
        SUM(CASE WHEN confidence_tier = 'LOW' THEN 1 ELSE 0 END) as low,
        AVG(confidence_score) as avg_score,
        SUM(CASE WHEN source_google = 1 THEN 1 ELSE 0 END) as google_count,
        SUM(CASE WHEN source_osm = 1 THEN 1 ELSE 0 END) as osm_count
      FROM buildings`
    )
    .get() as Record<string, number>;

  return NextResponse.json({
    message: 'Conflation complete',
    stats: {
      total_buildings: stats.total,
      high_confidence: stats.high,
      medium_confidence: stats.medium,
      low_confidence: stats.low,
      average_score: Math.round(stats.avg_score * 100) / 100,
      google_source_count: stats.google_count,
      osm_source_count: stats.osm_count,
      estimated_field_hours: Math.round(
        (stats.low * 0.25 + stats.medium * 0.1 + stats.high * 0.02) * 10
      ) / 10,
    },
  });
}
