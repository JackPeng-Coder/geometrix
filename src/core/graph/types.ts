import type { AngleMode, CompiledExpression, ParseError } from '../math/ast';
import type { ViewportState } from '../document/types';

export type ExpressionKind =
  | 'explicit'
  | 'vertical'
  | 'implicit'
  | 'inequality'
  | 'polar'
  | 'parametric'
  | 'point'
  | 'slider'
  | 'value'
  | 'function'
  | 'list'
  | 'empty'
  | 'invalid';

export type Comparison = '=' | '<' | '<=' | '>' | '>=' | '!=';

export interface DetectedExpression {
  kind: ExpressionKind;
  source: string;
  body: string;
  error?: ParseError;
  domain?: CompiledExpression;
  domainSource?: string;
  params: string[];
  compiled?: CompiledExpression;
  comparison?: Comparison;
  parametric?: { x: CompiledExpression; y: CompiledExpression; tMin: number; tMax: number };
  point?: { x: CompiledExpression; y: CompiledExpression };
  slider?: { name: string; value: number };
  functionDef?: { name: string; parameters: string[]; body: string };
  value?: number;
  list?: number[];
  label?: string;
}

export interface Point {
  x: number;
  y: number;
}

export interface Segment {
  points: Point[];
}

export interface SampleOptions {
  angleMode?: AngleMode;
  width?: number;
  height?: number;
  implicitStep?: number;
  params?: Record<string, number>;
}

export interface AnalysisPoint {
  x: number;
  y: number;
  kind: 'root' | 'extremum' | 'intersection' | 'y-intercept';
  expressionIds: string[];
  label?: string;
}

export interface RegressionResult {
  ok: boolean;
  model: string;
  expression: string;
  coefficients: number[];
  r2: number;
  predict: (x: number) => number;
  error?: string;
}

export interface SampledCurve {
  segments: Segment[];
}

export interface SampledPlot {
  curves: SampledCurve;
  points: Point[];
  value?: number;
}

export interface Rect {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

export interface ImplicitResult {
  segments: Segment[];
  cells: Rect[];
}

export interface AnalysisResult {
  roots: AnalysisPoint[];
  extrema: AnalysisPoint[];
  yIntercept: AnalysisPoint | null;
}

export type Viewport = ViewportState;
