import type { GeometryObject } from '../document/types';
import { PALETTE } from '../document/types';
import { createGeometryObject } from '../document/defaults';
import { nextName } from './engine';

export type GeometryTool =
  | 'move'
  | 'point'
  | 'segment'
  | 'line'
  | 'ray'
  | 'circle'
  | 'polygon'
  | 'midpoint'
  | 'intersection'
  | 'perpendicular'
  | 'parallel'
  | 'perpendicularBisector'
  | 'angleBisector'
  | 'circumcircle'
  | 'arc'
  | 'sector'
  | 'ellipse'
  | 'parabola'
  | 'hyperbola'
  | 'circularSegment'
  | 'vector'
  | 'dotProduct'
  | 'crossProduct'
  | 'vectorMagnitude'
  | 'vectorScale'
  | 'glider'
  | 'reflection'
  | 'translation'
  | 'rotation'
  | 'dilation'
  | 'locus'
  | 'trace'
  | 'text'
  | 'dynamicText'
  | 'angle'
  | 'distance'
  | 'area'
  | 'delete';

export interface ToolSpec {
  id: GeometryTool;
  label: string;
  short: string;
  parents: number;
  accepts: Array<'point' | 'line' | 'circle' | 'polygon' | 'vector'>;
}

export const GEOMETRY_TOOLS: ToolSpec[] = [
  { id: 'move', label: 'Move', short: 'V', parents: 0, accepts: [] },
  { id: 'point', label: 'Point', short: 'P', parents: 0, accepts: [] },
  { id: 'segment', label: 'Segment', short: 'S', parents: 2, accepts: ['point'] },
  { id: 'line', label: 'Line', short: 'L', parents: 2, accepts: ['point'] },
  { id: 'ray', label: 'Ray', short: 'R', parents: 2, accepts: ['point'] },
  { id: 'circle', label: 'Circle', short: 'C', parents: 2, accepts: ['point'] },
  { id: 'polygon', label: 'Polygon', short: 'G', parents: 3, accepts: ['point'] },
  { id: 'midpoint', label: 'Midpoint', short: 'M', parents: 2, accepts: ['point'] },
  { id: 'intersection', label: 'Intersection', short: 'I', parents: 2, accepts: ['line', 'circle'] },
  { id: 'perpendicular', label: 'Perpendicular', short: '⊥', parents: 2, accepts: ['line', 'point'] },
  { id: 'parallel', label: 'Parallel', short: '∥', parents: 2, accepts: ['line', 'point'] },
  { id: 'perpendicularBisector', label: 'Perp. bisector', short: '⇔', parents: 2, accepts: ['point'] },
  { id: 'angleBisector', label: 'Angle bisector', short: '⇒', parents: 3, accepts: ['point'] },
  { id: 'circumcircle', label: 'Circumcircle', short: '⊙', parents: 3, accepts: ['point'] },
  { id: 'arc', label: 'Arc', short: '⌒', parents: 3, accepts: ['point'] },
  { id: 'sector', label: 'Sector', short: '◔', parents: 3, accepts: ['point'] },
  { id: 'ellipse', label: 'Ellipse', short: '⬭', parents: 3, accepts: ['point'] },
  { id: 'parabola', label: 'Parabola', short: '◡', parents: 2, accepts: ['point'] },
  { id: 'hyperbola', label: 'Hyperbola', short: '⋈', parents: 3, accepts: ['point'] },
  {
    id: 'circularSegment',
    label: 'Circular segment',
    short: '◗',
    parents: 3,
    accepts: ['point'],
  },
  { id: 'vector', label: 'Vector', short: '→', parents: 2, accepts: ['point'] },
  { id: 'dotProduct', label: 'Dot product', short: '·', parents: 2, accepts: ['vector'] },
  { id: 'crossProduct', label: 'Cross product', short: '×', parents: 2, accepts: ['vector'] },
  { id: 'vectorMagnitude', label: 'Magnitude', short: '‖v‖', parents: 1, accepts: ['vector'] },
  { id: 'vectorScale', label: 'Scale vector', short: 'k·v', parents: 1, accepts: ['vector'] },
  { id: 'glider', label: 'Point on object', short: '↔', parents: 1, accepts: ['line', 'circle'] },
  { id: 'reflection', label: 'Reflect', short: '⇄', parents: 2, accepts: ['point', 'line'] },
  {
    id: 'translation',
    label: 'Translate',
    short: '⇢',
    parents: 2,
    accepts: ['point', 'vector'],
  },
  { id: 'rotation', label: 'Rotate', short: '↻', parents: 2, accepts: ['point'] },
  { id: 'dilation', label: 'Dilate', short: '⤢', parents: 2, accepts: ['point'] },
  { id: 'locus', label: 'Locus', short: '⟿', parents: 2, accepts: ['point'] },
  { id: 'trace', label: 'Trace', short: '〰', parents: 1, accepts: ['point'] },
  { id: 'text', label: 'Text', short: 'T', parents: 0, accepts: [] },
  { id: 'dynamicText', label: 'Dynamic text', short: 'T*', parents: 1, accepts: [] },
  { id: 'angle', label: 'Angle', short: '∠', parents: 3, accepts: ['point'] },
  { id: 'distance', label: 'Distance', short: 'D', parents: 2, accepts: ['point'] },
  { id: 'area', label: 'Area', short: 'A', parents: 1, accepts: ['polygon'] },
  { id: 'delete', label: 'Delete', short: '⌫', parents: 0, accepts: [] },
];

export function toolSpec(tool: GeometryTool): ToolSpec {
  return GEOMETRY_TOOLS.find((spec) => spec.id === tool) ?? GEOMETRY_TOOLS[0]!;
}

export function createPointAt(x: number, y: number, objects: GeometryObject[]): GeometryObject {
  const color =
    PALETTE[objects.filter((object) => object.type === 'point').length % PALETTE.length] ?? PALETTE[0];
  return createGeometryObject('point', nextName(objects, 'point'), [], { x, y }, 0, {
    style: { color, hidden: false, label: true, fill: false, width: 2 },
  });
}

export function createDerivedObject(
  type:
    | Exclude<
        GeometryTool,
        | 'move'
        | 'point'
        | 'delete'
        | 'dynamicText'
        | 'dotProduct'
        | 'crossProduct'
        | 'vectorMagnitude'
        | 'vectorScale'
      >
    | 'vectorOperation',
  parentIds: string[],
  objects: GeometryObject[],
  attrs: GeometryObject['attrs'] = {},
): GeometryObject {
  const color = PALETTE[objects.length % PALETTE.length] ?? PALETTE[0];
  return createGeometryObject(type, nextName(objects, type), parentIds, attrs, 0, {
    style: { color, hidden: false, label: true, fill: type === 'polygon', width: 2 },
  });
}
