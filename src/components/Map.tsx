'use client';

import { useRef, useEffect, useCallback } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';

const CONFIDENCE_COLORS: Record<string, string> = {
  HIGH: '#1D9E75',
  MEDIUM: '#BA7517',
  LOW: '#A32D2D',
};

const GK_CENTER: [number, number] = [77.2400, 28.5485]; // [lng, lat]

interface MapProps {
  onBuildingClick: (buildingId: string) => void;
  selectedBuildingId: string | null;
}

export default function Map({ onBuildingClick, selectedBuildingId }: MapProps) {
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const hoveredId = useRef<string | null>(null);

  const handleClick = useCallback(
    (e: maplibregl.MapMouseEvent) => {
      const features = map.current?.queryRenderedFeatures(e.point, {
        layers: ['buildings-fill'],
      });
      if (features && features.length > 0) {
        const id = features[0].properties?.id;
        if (id) onBuildingClick(id);
      }
    },
    [onBuildingClick]
  );

  useEffect(() => {
    if (!mapContainer.current || map.current) return;

    const m = new maplibregl.Map({
      container: mapContainer.current,
      style: {
        version: 8,
        sources: {
          osm: {
            type: 'raster',
            tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
            tileSize: 256,
            attribution: '&copy; OpenStreetMap contributors',
          },
        },
        layers: [
          {
            id: 'osm-tiles',
            type: 'raster',
            source: 'osm',
            minzoom: 0,
            maxzoom: 19,
          },
        ],
      },
      center: GK_CENTER,
      zoom: 17,
      minZoom: 14,
      maxZoom: 20,
    });

    m.addControl(new maplibregl.NavigationControl(), 'top-right');

    m.on('load', async () => {
      // Fetch buildings
      const res = await fetch('/api/buildings');
      const geojson = await res.json();

      m.addSource('buildings', {
        type: 'geojson',
        data: geojson,
        promoteId: 'id',
      });

      // Fill layer — color by confidence
      m.addLayer({
        id: 'buildings-fill',
        type: 'fill',
        source: 'buildings',
        paint: {
          'fill-color': [
            'match',
            ['get', 'confidence_tier'],
            'HIGH',
            CONFIDENCE_COLORS.HIGH,
            'MEDIUM',
            CONFIDENCE_COLORS.MEDIUM,
            'LOW',
            CONFIDENCE_COLORS.LOW,
            '#888888',
          ],
          'fill-opacity': [
            'case',
            ['boolean', ['feature-state', 'hover'], false],
            0.8,
            0.55,
          ],
        },
      });

      // Outline layer
      m.addLayer({
        id: 'buildings-outline',
        type: 'line',
        source: 'buildings',
        paint: {
          'line-color': [
            'match',
            ['get', 'confidence_tier'],
            'HIGH',
            '#146B50',
            'MEDIUM',
            '#8A5812',
            'LOW',
            '#7A2222',
            '#555555',
          ],
          'line-width': [
            'case',
            ['boolean', ['feature-state', 'selected'], false],
            3,
            1.5,
          ],
        },
      });

      // Building labels
      m.addLayer({
        id: 'buildings-labels',
        type: 'symbol',
        source: 'buildings',
        minzoom: 17,
        layout: {
          'text-field': ['get', 'building_name'],
          'text-size': 11,
          'text-anchor': 'center',
          'text-allow-overlap': false,
        },
        paint: {
          'text-color': '#1a1a1a',
          'text-halo-color': '#ffffff',
          'text-halo-width': 1.5,
        },
      });

      // Hover effect
      m.on('mousemove', 'buildings-fill', (e) => {
        if (e.features && e.features.length > 0) {
          if (hoveredId.current !== null) {
            m.setFeatureState(
              { source: 'buildings', id: hoveredId.current },
              { hover: false }
            );
          }
          hoveredId.current = e.features[0].properties?.id ?? null;
          if (hoveredId.current) {
            m.setFeatureState(
              { source: 'buildings', id: hoveredId.current },
              { hover: true }
            );
          }
          m.getCanvas().style.cursor = 'pointer';
        }
      });

      m.on('mouseleave', 'buildings-fill', () => {
        if (hoveredId.current !== null) {
          m.setFeatureState(
            { source: 'buildings', id: hoveredId.current },
            { hover: false }
          );
        }
        hoveredId.current = null;
        m.getCanvas().style.cursor = '';
      });

      m.on('click', 'buildings-fill', handleClick);
    });

    map.current = m;

    return () => {
      m.remove();
      map.current = null;
    };
  }, [handleClick]);

  // Update selected building state on map
  useEffect(() => {
    const m = map.current;
    if (!m || !m.isStyleLoaded()) return;

    // Clear all selected states
    const source = m.getSource('buildings');
    if (!source) return;

    // We can't easily clear all feature states, so we track via the selected ID
    if (selectedBuildingId) {
      m.setFeatureState(
        { source: 'buildings', id: selectedBuildingId },
        { selected: true }
      );
    }
  }, [selectedBuildingId]);

  return (
    <div ref={mapContainer} className="w-full h-full" />
  );
}
