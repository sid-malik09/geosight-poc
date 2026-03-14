import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';

interface Params {
  params: Promise<{ id: string }>;
}

export async function GET(_request: NextRequest, { params }: Params) {
  const { id } = await params;

  const building = db.prepare('SELECT * FROM buildings WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined;

  if (!building) {
    return NextResponse.json({ error: 'Building not found' }, { status: 404 });
  }

  const floors = db
    .prepare(
      'SELECT * FROM floors WHERE building_id = ? ORDER BY floor_number'
    )
    .all(id);

  return NextResponse.json({
    ...building,
    geometry: JSON.parse(building.geometry as string),
    google_geometry: building.google_geometry
      ? JSON.parse(building.google_geometry as string)
      : null,
    osm_geometry: building.osm_geometry
      ? JSON.parse(building.osm_geometry as string)
      : null,
    floors,
  });
}

export async function PUT(request: NextRequest, { params }: Params) {
  const { id } = await params;
  const body = await request.json();

  const building = db.prepare('SELECT id FROM buildings WHERE id = ?').get(id);
  if (!building) {
    return NextResponse.json({ error: 'Building not found' }, { status: 404 });
  }

  const updates: string[] = [];
  const values: unknown[] = [];

  if (body.building_name !== undefined) {
    updates.push('building_name = ?');
    values.push(body.building_name);
  }
  if (body.verification_status !== undefined) {
    updates.push('verification_status = ?');
    values.push(body.verification_status);
    if (body.verification_status !== 'unverified') {
      updates.push("verified_at = datetime('now')");
    }
  }
  if (body.floor_count !== undefined) {
    updates.push('floor_count = ?');
    values.push(body.floor_count);
  }

  if (updates.length > 0) {
    updates.push("updated_at = datetime('now')");
    values.push(id);
    db.prepare(
      `UPDATE buildings SET ${updates.join(', ')} WHERE id = ?`
    ).run(...values);
  }

  return NextResponse.json({ success: true });
}
