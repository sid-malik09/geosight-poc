'use client';

import { useState } from 'react';

interface Floor {
  id: string;
  floor_number: number;
  area_sqm: number | null;
  tenant_name: string | null;
  usage_type: string | null;
  occupancy_status: string | null;
  notes: string | null;
}

const USAGE_TYPES = ['retail', 'office', 'warehouse', 'residential', 'vacant'];
const OCCUPANCY_STATUSES = ['occupied', 'vacant', 'reserved', 'renovation'];

interface FloorEditorProps {
  buildingId: string;
  floors: Floor[];
  onFloorAdded: () => void;
}

export default function FloorEditor({
  buildingId,
  floors,
  onFloorAdded,
}: FloorEditorProps) {
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    floor_number: floors.length,
    tenant_name: '',
    usage_type: 'retail',
    occupancy_status: 'occupied',
    notes: '',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);

    await fetch(`/api/building/${buildingId}/floors`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });

    setSaving(false);
    setShowForm(false);
    setForm({
      floor_number: floors.length + 1,
      tenant_name: '',
      usage_type: 'retail',
      occupancy_status: 'occupied',
      notes: '',
    });
    onFloorAdded();
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">
          Floor Data
        </h3>
        <button
          onClick={() => setShowForm(!showForm)}
          className="text-xs px-2 py-1 bg-blue-50 text-blue-700 rounded hover:bg-blue-100 transition-colors"
        >
          {showForm ? 'Cancel' : '+ Add Floor'}
        </button>
      </div>

      {floors.length === 0 && !showForm && (
        <p className="text-sm text-gray-400 italic">No floor data yet</p>
      )}

      {/* Existing floors */}
      <div className="space-y-2">
        {floors.map((floor) => (
          <div
            key={floor.id}
            className="border border-gray-200 rounded-lg p-3 bg-gray-50"
          >
            <div className="flex items-center justify-between mb-1">
              <span className="text-sm font-medium text-gray-800">
                {floor.floor_number === 0
                  ? 'Ground Floor'
                  : `Floor ${floor.floor_number}`}
              </span>
              <span
                className={`text-xs px-2 py-0.5 rounded-full ${
                  floor.occupancy_status === 'occupied'
                    ? 'bg-green-100 text-green-700'
                    : floor.occupancy_status === 'vacant'
                    ? 'bg-red-100 text-red-700'
                    : floor.occupancy_status === 'renovation'
                    ? 'bg-yellow-100 text-yellow-700'
                    : 'bg-gray-100 text-gray-600'
                }`}
              >
                {floor.occupancy_status}
              </span>
            </div>
            {floor.tenant_name && (
              <p className="text-sm text-gray-600">{floor.tenant_name}</p>
            )}
            <div className="flex gap-3 mt-1 text-xs text-gray-400">
              <span>{floor.usage_type}</span>
              {floor.area_sqm && <span>{Math.round(floor.area_sqm)} sqm</span>}
            </div>
            {floor.notes && (
              <p className="text-xs text-gray-400 mt-1">{floor.notes}</p>
            )}
          </div>
        ))}
      </div>

      {/* Add floor form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="mt-3 border border-blue-200 rounded-lg p-3 bg-blue-50/30 space-y-3"
        >
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs text-gray-500">Floor Number</label>
              <input
                type="number"
                value={form.floor_number}
                onChange={(e) =>
                  setForm({ ...form, floor_number: parseInt(e.target.value) })
                }
                className="w-full mt-1 px-2 py-1.5 border rounded text-sm"
              />
            </div>
            <div>
              <label className="text-xs text-gray-500">Usage Type</label>
              <select
                value={form.usage_type}
                onChange={(e) =>
                  setForm({ ...form, usage_type: e.target.value })
                }
                className="w-full mt-1 px-2 py-1.5 border rounded text-sm"
              >
                {USAGE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t.charAt(0).toUpperCase() + t.slice(1)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="text-xs text-gray-500">Tenant Name</label>
            <input
              type="text"
              value={form.tenant_name}
              onChange={(e) =>
                setForm({ ...form, tenant_name: e.target.value })
              }
              placeholder="e.g., Fabindia"
              className="w-full mt-1 px-2 py-1.5 border rounded text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs text-gray-500">Occupancy</label>
              <select
                value={form.occupancy_status}
                onChange={(e) =>
                  setForm({ ...form, occupancy_status: e.target.value })
                }
                className="w-full mt-1 px-2 py-1.5 border rounded text-sm"
              >
                {OCCUPANCY_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s.charAt(0).toUpperCase() + s.slice(1)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="text-xs text-gray-500">Notes</label>
            <textarea
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              rows={2}
              className="w-full mt-1 px-2 py-1.5 border rounded text-sm resize-none"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full py-2 bg-blue-600 text-white rounded text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors"
          >
            {saving ? 'Saving...' : 'Add Floor'}
          </button>
        </form>
      )}
    </div>
  );
}
