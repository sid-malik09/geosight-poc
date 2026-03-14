import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';
import { v4 as uuid } from 'uuid';

interface Params {
  params: Promise<{ id: string }>;
}

export async function POST(request: NextRequest, { params }: Params) {
  const { id } = await params;
  const body = await request.json();

  const building = db.prepare('SELECT id FROM buildings WHERE id = ?').get(id);
  if (!building) {
    return NextResponse.json({ error: 'Building not found' }, { status: 404 });
  }

  const floorId = uuid();
  db.prepare(
    `INSERT INTO floors (id, building_id, floor_number, area_sqm, tenant_name, usage_type, occupancy_status, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    floorId,
    id,
    body.floor_number,
    body.area_sqm || null,
    body.tenant_name || null,
    body.usage_type || null,
    body.occupancy_status || null,
    body.notes || null
  );

  // Update floor count
  const count = db
    .prepare('SELECT COUNT(*) as count FROM floors WHERE building_id = ?')
    .get(id) as { count: number };
  db.prepare('UPDATE buildings SET floor_count = ? WHERE id = ?').run(
    count.count,
    id
  );

  return NextResponse.json({ id: floorId, success: true });
}
