import * as turf from '@turf/turf';

export interface SourceBuilding {
  source: 'google' | 'osm' | 'cadastral' | 'mappls';
  geometry: GeoJSON.Polygon;
  properties: Record<string, unknown>;
}

export interface ConflatedBuilding {
  id: string;
  geometry: GeoJSON.Polygon;
  area_sqm: number;
  centroid_lat: number;
  centroid_lng: number;
  confidence_score: number;
  confidence_tier: 'HIGH' | 'MEDIUM' | 'LOW';
  sources: {
    google?: { geometry: GeoJSON.Polygon; area: number };
    osm?: { geometry: GeoJSON.Polygon; area: number };
  };
  iou_google_osm: number | null;
  conflict_notes: string;
}

/**
 * Calculate Intersection over Union for two polygons.
 * IoU = area(intersection) / area(union)
 * Returns 0 if no overlap, 1 if identical.
 */
export function calculateIoU(poly1: GeoJSON.Polygon, poly2: GeoJSON.Polygon): number {
  try {
    const feature1 = turf.polygon(poly1.coordinates);
    const feature2 = turf.polygon(poly2.coordinates);
    const intersection = turf.intersect(
      turf.featureCollection([feature1, feature2])
    );
    if (!intersection) return 0;

    const intersectionArea = turf.area(intersection);
    const unionArea = turf.area(feature1) + turf.area(feature2) - intersectionArea;
    return unionArea > 0 ? intersectionArea / unionArea : 0;
  } catch {
    return 0;
  }
}

/**
 * Match buildings across sources using spatial overlap.
 * For each Google building, find the best-matching OSM building (highest IoU).
 */
export function matchBuildings(
  googleBuildings: SourceBuilding[],
  osmBuildings: SourceBuilding[]
): ConflatedBuilding[] {
  const results: ConflatedBuilding[] = [];
  const matchedOsmIndices = new Set<number>();

  for (const gBuilding of googleBuildings) {
    let bestIoU = 0;
    let bestOsmIdx = -1;

    for (let i = 0; i < osmBuildings.length; i++) {
      if (matchedOsmIndices.has(i)) continue;
      const iou = calculateIoU(gBuilding.geometry, osmBuildings[i].geometry);
      if (iou > bestIoU) {
        bestIoU = iou;
        bestOsmIdx = i;
      }
    }

    const googleArea = turf.area(turf.polygon(gBuilding.geometry.coordinates));
    const centroid = turf.centroid(turf.polygon(gBuilding.geometry.coordinates));
    const [lng, lat] = centroid.geometry.coordinates;

    let conflated: ConflatedBuilding;

    if (bestIoU > 0.3 && bestOsmIdx >= 0) {
      matchedOsmIndices.add(bestOsmIdx);
      const osmBuilding = osmBuildings[bestOsmIdx];
      const osmArea = turf.area(turf.polygon(osmBuilding.geometry.coordinates));
      const areaDiff = Math.abs(googleArea - osmArea) / Math.max(googleArea, osmArea);

      let score: number;
      let tier: 'HIGH' | 'MEDIUM' | 'LOW';
      let notes = '';

      if (bestIoU > 0.7 && areaDiff < 0.15) {
        score = 0.85 + (bestIoU - 0.7) * 0.5;
        tier = 'HIGH';
        notes = `Strong agreement between Google and OSM. IoU: ${bestIoU.toFixed(2)}, area difference: ${(areaDiff * 100).toFixed(1)}%.`;
      } else if (bestIoU > 0.5) {
        score = 0.55 + (bestIoU - 0.5) * 1.5;
        tier = areaDiff < 0.2 ? 'HIGH' : 'MEDIUM';
        notes = `Partial overlap (IoU: ${bestIoU.toFixed(2)}). Area differs by ${(areaDiff * 100).toFixed(0)}%.`;
      } else {
        score = 0.3 + bestIoU * 0.5;
        tier = 'MEDIUM';
        notes = `Weak overlap (IoU: ${bestIoU.toFixed(2)}). Possible boundary mismatch or different building extents.`;
      }

      // Use centroid from the better source or average
      const osmCentroid = turf.centroid(turf.polygon(osmBuilding.geometry.coordinates));
      const avgLat = (lat + osmCentroid.geometry.coordinates[1]) / 2;
      const avgLng = (lng + osmCentroid.geometry.coordinates[0]) / 2;

      conflated = {
        id: `bldg_${results.length}`,
        geometry: gBuilding.geometry,
        area_sqm: (googleArea + osmArea) / 2,
        centroid_lat: avgLat,
        centroid_lng: avgLng,
        confidence_score: Math.min(score, 1.0),
        confidence_tier: tier,
        sources: {
          google: { geometry: gBuilding.geometry, area: googleArea },
          osm: { geometry: osmBuilding.geometry, area: osmArea },
        },
        iou_google_osm: bestIoU,
        conflict_notes: notes,
      };
    } else {
      conflated = {
        id: `bldg_${results.length}`,
        geometry: gBuilding.geometry,
        area_sqm: googleArea,
        centroid_lat: lat,
        centroid_lng: lng,
        confidence_score: 0.35,
        confidence_tier: 'LOW',
        sources: {
          google: { geometry: gBuilding.geometry, area: googleArea },
        },
        iou_google_osm: null,
        conflict_notes: 'Only found in Google Open Buildings. Not in OSM. Needs field verification.',
      };
    }

    results.push(conflated);
  }

  // Add unmatched OSM buildings
  for (let i = 0; i < osmBuildings.length; i++) {
    if (matchedOsmIndices.has(i)) continue;
    const osmBuilding = osmBuildings[i];
    const osmArea = turf.area(turf.polygon(osmBuilding.geometry.coordinates));
    const centroid = turf.centroid(turf.polygon(osmBuilding.geometry.coordinates));
    const [lng, lat] = centroid.geometry.coordinates;

    results.push({
      id: `bldg_${results.length}`,
      geometry: osmBuilding.geometry,
      area_sqm: osmArea,
      centroid_lat: lat,
      centroid_lng: lng,
      confidence_score: 0.3,
      confidence_tier: 'LOW',
      sources: {
        osm: { geometry: osmBuilding.geometry, area: osmArea },
      },
      iou_google_osm: null,
      conflict_notes: 'Only found in OSM. Not in Google. Might be newly constructed or community-added.',
    });
  }

  return results;
}
