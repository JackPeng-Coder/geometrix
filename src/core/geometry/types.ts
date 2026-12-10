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
  kind: 'length' | 'angle' | 'area' | 'distance';
  value: number;
  text: string;
  anchor: Vec2;
}

/** Parameter of a point constrained to a line-like object (`t`) or a circle (`angle`). */
export interface ObjectParameter {
  t?: number;
  angle?: number;
}

export interface GeometryComputed {
  object: GeometryObject;
  valid: boolean;
  point?: Vec2;
  points?: Vec2[];
  line?: ComputedLine;
  circle?: { center: Vec2; radius: number };
  arc?: {
    center: Vec2;
    radius: number;
    startAngle: number;
    endAngle: number;
    anticlockwise: boolean;
  };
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
