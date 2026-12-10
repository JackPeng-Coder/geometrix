import { describe, expect, it } from 'vitest';
import { createDefaultDocument, createGeometryObject } from '../document/defaults';
import { recompute } from './engine';
import { exportGeoJson, importGeoJson } from './geojson';

const viewport = { xMin: -10, xMax: 10, yMin: -8, yMax: 8 };

describe('GeoJSON export', () => {
  it('writes points, segments, polygons, and midpoint metadata', () => {
    const doc = createDefaultDocument('en');
    const computed = recompute(doc.geometry.objects);
    const collection = JSON.parse(
      exportGeoJson({ objects: doc.geometry.objects, computed, viewport, title: 'Shapes' }),
    );
    expect(collection.type).toBe('FeatureCollection');
    expect(collection.name).toBe('Shapes');
    expect(collection.features).toHaveLength(8);
    expect(
      collection.features.filter(
        (feature: { geometry: { type: string } }) => feature.geometry.type === 'Point',
      ),
    ).toHaveLength(4);
    expect(
      collection.features.filter(
        (feature: { geometry: { type: string } }) => feature.geometry.type === 'LineString',
      ),
    ).toHaveLength(3);
    expect(
      collection.features.filter(
        (feature: { geometry: { type: string } }) => feature.geometry.type === 'Polygon',
      ),
    ).toHaveLength(1);
    const point = collection.features.find(
      (feature: { properties: { name: string } }) => feature.properties.name === 'A',
    );
    expect(point.properties).toMatchObject({ geometrixType: 'point', color: expect.any(String) });
    const polygon = collection.features.find(
      (feature: { geometry: { type: string } }) => feature.geometry.type === 'Polygon',
    );
    expect(polygon.geometry.coordinates[0]).toHaveLength(4);
  });

  it('exports circle metadata and skips hidden objects', () => {
    const center = createGeometryObject('point', 'O', [], { x: 0, y: 0 }, 0);
    const edge = createGeometryObject('point', 'E', [], { x: 2, y: 0 }, 1);
    const circle = createGeometryObject('circle', 'c', [center.id, edge.id], {}, 2);
    const hidden = createGeometryObject('point', 'H', [], { x: 4, y: 4 }, 3, {
      style: { color: '#2D5DA8', hidden: true, label: true, fill: false, width: 2 },
    });
    const objects = [center, edge, circle, hidden];
    const computed = recompute(objects);
    const collection = JSON.parse(exportGeoJson({ objects, computed, viewport }));
    expect(collection.features).toHaveLength(3);
    const circleFeature = collection.features.find(
      (feature: { properties: { name: string } }) => feature.properties.name === 'c',
    );
    expect(circleFeature.geometry.type).toBe('Polygon');
    expect(circleFeature.properties.circle).toEqual({ center: [0, 0], radius: 2 });
    expect(
      collection.features.some(
        (feature: { properties: { name: string } }) => feature.properties.name === 'H',
      ),
    ).toBe(false);
  });
});

describe('GeoJSON import', () => {
  it('imports points, lines, polygons, and multi-geometries', () => {
    const result = importGeoJson(
      JSON.stringify({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [1, 2] },
            properties: { name: 'P', color: '#2D5DA8' },
          },
          {
            type: 'Feature',
            geometry: {
              type: 'LineString',
              coordinates: [
                [0, 0],
                [2, 0],
                [2, 2],
              ],
            },
            properties: { name: 'path' },
          },
          {
            type: 'Feature',
            geometry: {
              type: 'Polygon',
              coordinates: [
                [
                  [0, 0],
                  [4, 0],
                  [0, 4],
                  [0, 0],
                ],
              ],
            },
            properties: { name: 'tri', color: '#6F7F3F', fill: false },
          },
          {
            type: 'Feature',
            geometry: {
              type: 'MultiPoint',
              coordinates: [
                [5, 5],
                [6, 6],
              ],
            },
            properties: { name: 'multi' },
          },
        ],
      }),
      [],
    );
    expect(result.ok).toBe(true);
    expect(result.imported).toBe(1 + 2 + 1 + 2);
    expect(result.objects.some((object) => object.name === 'P')).toBe(true);
    expect(result.objects.filter((object) => object.type === 'segment')).toHaveLength(2);
    expect(result.objects.find((object) => object.type === 'polygon')?.style.fill).toBe(false);
    expect(Object.values(recompute(result.objects)).every((object) => object.valid)).toBe(true);
  });

  it('round-trips an exported circle and restores circle metadata', () => {
    const center = createGeometryObject('point', 'O', [], { x: 0, y: 0 }, 0);
    const edge = createGeometryObject('point', 'E', [], { x: 2, y: 0 }, 1);
    const circle = createGeometryObject('circle', 'c', [center.id, edge.id], {}, 2);
    const objects = [center, edge, circle];
    const json = exportGeoJson({ objects, computed: recompute(objects), viewport });
    const result = importGeoJson(json, []);
    expect(result.ok).toBe(true);
    expect(result.objects.filter((object) => object.type === 'circle')).toHaveLength(1);
    const recreated = result.objects.find((object) => object.type === 'circle')!;
    expect(recreated.parents).toHaveLength(2);
    const computed = recompute(result.objects);
    expect(computed[recreated.id]?.circle?.radius).toBeCloseTo(2);
  });

  it('fails transactionally on malformed or out-of-range data', () => {
    const existing = [createGeometryObject('point', 'A', [], { x: 0, y: 0 }, 0)];
    expect(importGeoJson('{', existing)).toMatchObject({ ok: false, objects: existing });
    expect(
      importGeoJson(
        JSON.stringify({
          type: 'FeatureCollection',
          features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: ['x', 2] }, properties: {} }],
        }),
        existing,
      ),
    ).toMatchObject({ ok: false, objects: existing });
    expect(
      importGeoJson(
        JSON.stringify({
          type: 'FeatureCollection',
          features: [
            { type: 'Feature', geometry: { type: 'Point', coordinates: [1, 2] }, properties: {} },
            { type: 'Feature', geometry: { type: 'Nope', coordinates: [] }, properties: {} },
          ],
        }),
        existing,
      ),
    ).toMatchObject({ ok: false, objects: existing });
  });
});
