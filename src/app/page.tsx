'use client';

import { useState, useEffect, useCallback } from 'react';
import dynamic from 'next/dynamic';
import BuildingPanel from '@/components/BuildingPanel';

// Dynamic import for Map (uses window/document)
const Map = dynamic(() => import('@/components/Map'), { ssr: false });

interface Stats {
  total_buildings: number;
  high_confidence: number;
  medium_confidence: number;
  low_confidence: number;
  average_score: number;
  estimated_field_hours: number;
}

export default function Home() {
  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    fetch('/api/conflate', { method: 'POST' })
      .then((res) => res.json())
      .then((data) => setStats(data.stats))
      .catch(() => {});
  }, []);

  const handleBuildingClick = useCallback((id: string) => {
    setSelectedBuildingId(id);
  }, []);

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-gray-100">
      {/* Top Stats Bar */}
      <header className="bg-white border-b border-gray-200 px-4 py-2 flex items-center justify-between flex-shrink-0 shadow-sm">
        <div className="flex items-center gap-3">
          <h1 className="text-lg font-bold text-gray-900">
            GeoSight
          </h1>
          <span className="text-xs text-gray-400 hidden sm:inline">
            Greater Kailash M Block Market, Delhi
          </span>
        </div>

        {stats && (
          <div className="flex items-center gap-4 text-sm">
            <span className="text-gray-500">
              <strong className="text-gray-800">{stats.total_buildings}</strong> buildings
            </span>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              <span className="text-gray-600">{stats.high_confidence}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
              <span className="text-gray-600">{stats.medium_confidence}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
              <span className="text-gray-600">{stats.low_confidence}</span>
            </div>
            <span className="hidden md:inline text-gray-400 border-l border-gray-200 pl-4">
              Est. field time:{' '}
              <strong className="text-gray-600">{stats.estimated_field_hours}h</strong>
            </span>
          </div>
        )}
      </header>

      {/* Map + Panel */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Map */}
        <div
          className={`flex-1 transition-all duration-300 ${
            selectedBuildingId ? 'md:mr-[380px]' : ''
          }`}
        >
          <Map
            onBuildingClick={handleBuildingClick}
            selectedBuildingId={selectedBuildingId}
          />
        </div>

        {/* Side Panel */}
        {selectedBuildingId && (
          <div className="absolute md:relative right-0 top-0 bottom-0 w-full md:w-[380px] bg-white border-l border-gray-200 shadow-lg z-10">
            <BuildingPanel
              key={selectedBuildingId}
              buildingId={selectedBuildingId}
              onClose={() => setSelectedBuildingId(null)}
            />
          </div>
        )}
      </div>
    </div>
  );
}
