import type { AngleMode } from '../math/ast';
import type { GeometryObject } from '../document/types';

export interface Vec2 {
  x: number;
  y: number;
}

export interface ComputedLine {
  point: Vec2;
  direction: Vec2;
  minT: number;
  maxT: number;
}

export interface Measurement {
  kind: 'length' | 'angle' | 'area' | 'distance' | 'scalar';
  value: number;
  text: string;
  anchor: Vec2;
}

/** Parameter of a point constrained to a line-like object (`t`) or a circle (`angle`). */
export interface ObjectParameter {
  t?: number;
  angle?: number;
}

export interface ComputedVector {
  start: Vec2;
  end: Vec2;
  delta: Vec2;
}

/** Affine matrix: x' = a x + c y + e, y' = b x + d y + f. */
export interface AffineMatrix {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

export type ConicKind = 'ellipse' | 'parabola' | 'hyperbola';

/**
 * Conics are stored in a local frame. For ellipses and hyperbolas `center` is
 * the geometric center, `a`/`b` are the semi-axes, and `angle` rotates the
 * local x-axis. For parabolas `center` is the vertex, `a` is the focal length,
 * and `angle` points from the vertex toward the focus.
 */
export interface Conic {
  kind: ConicKind;
  center: Vec2;
  a: number;
  b: number;
  angle: number;
}

export interface GeometryComputed {
  object: GeometryObject;
  valid: boolean;
  /** Shape type after a whole-object transformation. */
  shapeType?: GeometryObject['type'];
  point?: Vec2;
  points?: Vec2[];
  line?: ComputedLine;
  circle?: { center: Vec2; radius: number };
  vector?: ComputedVector;
  /** Sampled paths for loci and drag traces. */
  paths?: Vec2[][];
  /** Canvas text or a live measurement label. */
  text?: { content: string; position: Vec2; size: number };
  arc?: {
    center: Vec2;
    radius: number;
    startAngle: number;
    endAngle: number;
    anticlockwise: boolean;
  };
  conic?: Conic;
  measurement?: Measurement;
  error?: string;
}

export interface RecomputeOptions {
  angleMode?: AngleMode;
}

export interface ConstructionStep {
  index: number;
  id: string;
  name: string;
  type: string;
  detail: string;
}
