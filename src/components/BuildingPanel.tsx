'use client';

import { useState, useEffect, useCallback } from 'react';
import ConfidenceBadge from './ConfidenceBadge';
import FloorEditor from './FloorEditor';

interface BuildingData {
  id: string;
  building_name: string;
  geometry: GeoJSON.Polygon;
  area_sqm: number;
  confidence_score: number;
  confidence_tier: 'HIGH' | 'MEDIUM' | 'LOW';
  source_google: number;
  source_osm: number;
  source_cadastral: number;
  source_mappls: number;
  google_area_sqm: number | null;
  osm_area_sqm: number | null;
  iou_google_osm: number | null;
  conflict_notes: string;
  floor_count: number | null;
  verification_status: string;
  floors: {
    id: string;
    floor_number: number;
    area_sqm: number | null;
    tenant_name: string | null;
    usage_type: string | null;
    occupancy_status: string | null;
    notes: string | null;
  }[];
}

interface BuildingPanelProps {
  buildingId: string;
  onClose: () => void;
}

type AreaUnit = 'sqm' | 'sqft' | 'sqyd';

const UNIT_LABELS: Record<AreaUnit, string> = {
  sqm: 'sq m',
  sqft: 'sq ft',
  sqyd: 'sq yd',
};

function convertArea(sqm: number, unit: AreaUnit): number {
  switch (unit) {
    case 'sqft':
      return sqm * 10.7639;
    case 'sqyd':
      return sqm * 1.19599;
    default:
      return sqm;
  }
}

export default function BuildingPanel({ buildingId, onClose }: BuildingPanelProps) {
  const [building, setBuilding] = useState<BuildingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [areaUnit, setAreaUnit] = useState<AreaUnit>('sqm');
  const [editingName, setEditingName] = useState(false);
  const [nameValue, setNameValue] = useState('');

  const fetchBuilding = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/building/${buildingId}`);
    const data = await res.json();
    setBuilding(data);
    setNameValue(data.building_name || '');
    setLoading(false);
  }, [buildingId]);

  useEffect(() => {
    fetchBuilding();
  }, [fetchBuilding]);

  const handleNameSave = async () => {
    await fetch(`/api/building/${buildingId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ building_name: nameValue }),
    });
    setEditingName(false);
    fetchBuilding();
  };

  const handleVerificationChange = async (status: string) => {
    await fetch(`/api/building/${buildingId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ verification_status: status }),
    });
    fetchBuilding();
  };

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="animate-pulse text-gray-400">Loading...</div>
      </div>
    );
  }

  if (!building) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="text-gray-400">Building not found</div>
      </div>
    );
  }

  const sources = [
    {
      name: 'Google Open Buildings',
      active: building.source_google === 1,
      area: building.google_area_sqm,
    },
    {
      name: 'OpenStreetMap',
      active: building.source_osm === 1,
      area: building.osm_area_sqm,
    },
    {
      name: 'DILRMP Cadastral',
      active: building.source_cadastral === 1,
      area: null,
    },
    {
      name: 'Mappls',
      active: building.source_mappls === 1,
      area: null,
    },
  ];

  return (
    <div className="h-full overflow-y-auto">
      {/* Header */}
      <div className="sticky top-0 bg-white border-b border-gray-200 px-4 py-3 flex items-center justify-between z-10">
        <div className="flex-1 min-w-0">
          {editingName ? (
            <div className="flex items-center gap-2">
              <input
                value={nameValue}
                onChange={(e) => setNameValue(e.target.value)}
                className="text-lg font-bold border-b-2 border-blue-500 outline-none bg-transparent w-full"
                autoFocus
                onKeyDown={(e) => e.key === 'Enter' && handleNameSave()}
              />
              <button
                onClick={handleNameSave}
                className="text-xs px-2 py-1 bg-blue-600 text-white rounded"
              >
                Save
              </button>
            </div>
          ) : (
            <h2
              className="text-lg font-bold text-gray-900 truncate cursor-pointer hover:text-blue-700"
              onClick={() => setEditingName(true)}
              title="Click to edit name"
            >
              {building.building_name || 'Unnamed Building'}
            </h2>
          )}
          <p className="text-xs text-gray-400 mt-0.5">{building.id}</p>
        </div>
        <button
          onClick={onClose}
          className="ml-2 p-1.5 rounded-full hover:bg-gray-100 transition-colors text-gray-400 hover:text-gray-600"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <div className="px-4 py-4 space-y-5">
        {/* Confidence Badge */}
        <div>
          <ConfidenceBadge
            tier={building.confidence_tier}
            score={building.confidence_score}
          />
        </div>

        {/* Source Agreement */}
        <div>
          <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-2">
            Source Agreement
          </h3>
          <div className="space-y-1.5">
            {sources.map((src) => (
              <div
                key={src.name}
                className="flex items-center justify-between text-sm"
              >
                <div className="flex items-center gap-2">
                  <span className={src.active ? 'text-green-600' : 'text-gray-300'}>
                    {src.active ? '✅' : '❌'}
                  </span>
                  <span className={src.active ? 'text-gray-700' : 'text-gray-400'}>
                    {src.name}
                  </span>
                </div>
                {src.active && src.area && (
                  <span className="text-xs text-gray-400">
                    {Math.round(convertArea(src.area, areaUnit))} {UNIT_LABELS[areaUnit]}
                  </span>
                )}
                {!src.active && (
                  <span className="text-xs text-gray-300">
                    {src.name === 'DILRMP Cadastral' || src.name === 'Mappls'
                      ? 'not available'
                      : 'not found'}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* IoU Score */}
        {building.iou_google_osm !== null && (
          <div>
            <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-2">
              IoU Score
            </h3>
            <div className="flex items-center gap-3">
              <div className="flex-1 bg-gray-200 rounded-full h-2.5">
                <div
                  className={`h-2.5 rounded-full ${
                    building.iou_google_osm > 0.7
                      ? 'bg-emerald-500'
                      : building.iou_google_osm > 0.5
                      ? 'bg-amber-500'
                      : 'bg-red-500'
                  }`}
                  style={{ width: `${building.iou_google_osm * 100}%` }}
                />
              </div>
              <span className="text-sm font-mono font-medium text-gray-600">
                {(building.iou_google_osm * 100).toFixed(1)}%
              </span>
            </div>
          </div>
        )}

        {/* Conflict Notes */}
        <div>
          <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-2">
            Analysis
          </h3>
          <p className="text-sm text-gray-600 bg-gray-50 rounded-lg p-3 border border-gray-100">
            {building.conflict_notes}
          </p>
        </div>

        {/* Area */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">
              Area
            </h3>
            <div className="flex gap-1">
              {(['sqm', 'sqft', 'sqyd'] as AreaUnit[]).map((unit) => (
                <button
                  key={unit}
                  onClick={() => setAreaUnit(unit)}
                  className={`text-xs px-2 py-0.5 rounded ${
                    areaUnit === unit
                      ? 'bg-gray-800 text-white'
                      : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                  }`}
                >
                  {UNIT_LABELS[unit]}
                </button>
              ))}
            </div>
          </div>
          <p className="text-2xl font-bold text-gray-900">
            {Math.round(convertArea(building.area_sqm, areaUnit)).toLocaleString()}
            <span className="text-sm font-normal text-gray-400 ml-1">
              {UNIT_LABELS[areaUnit]}
            </span>
          </p>
        </div>

        {/* Verification Status */}
        <div>
          <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-2">
            Verification
          </h3>
          <div className="flex gap-2">
            {['unverified', 'walk-by', 'verified'].map((status) => (
              <button
                key={status}
                onClick={() => handleVerificationChange(status)}
                className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
                  building.verification_status === status
                    ? status === 'verified'
                      ? 'bg-green-100 border-green-300 text-green-800'
                      : status === 'walk-by'
                      ? 'bg-blue-100 border-blue-300 text-blue-800'
                      : 'bg-gray-100 border-gray-300 text-gray-700'
                    : 'bg-white border-gray-200 text-gray-400 hover:border-gray-300'
                }`}
              >
                {status === 'walk-by'
                  ? 'Walk-by Confirmed'
                  : status.charAt(0).toUpperCase() + status.slice(1)}
              </button>
            ))}
          </div>
        </div>

        {/* Floor Data */}
        <div className="border-t border-gray-200 pt-4">
          <FloorEditor
            buildingId={building.id}
            floors={building.floors}
            onFloorAdded={fetchBuilding}
          />
        </div>
      </div>
    </div>
  );
}
