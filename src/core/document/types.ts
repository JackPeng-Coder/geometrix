export type WorkspaceId = 'graph' | 'geometry' | 'three' | 'cas';
export type ThemeMode = 'light' | 'dark';
export type AngleMode = 'rad' | 'deg';
export type Language = 'en' | 'zh';
export type GridMode = 'cartesian' | 'polar' | 'none';

export interface ViewportState {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

export interface SliderConfig {
  name: string;
  value: number;
  min: number;
  max: number;
  step: number;
  animate: boolean;
  speed: number;
  loop: boolean;
}

export interface GraphExpression {
  id: string;
  source: string;
  color: string;
  hidden: boolean;
  label?: string;
  slider?: SliderConfig;
}

export interface DataPoint {
  id: string;
  x: number;
  y: number;
}

export type RegressionModel =
  'linear' | 'quadratic' | 'cubic' | 'exponential' | 'logarithmic' | 'power' | 'sinusoidal';

export interface RegressionConfig {
  model: RegressionModel;
  enabled: boolean;
  showResiduals: boolean;
}

export type GeometryType =
  | 'point'
  | 'segment'
  | 'line'
  | 'ray'
  | 'circle'
  | 'circumcircle'
  | 'arc'
  | 'sector'
  | 'ellipse'
  | 'parabola'
  | 'hyperbola'
  | 'circularSegment'
  | 'vector'
  | 'vectorOperation'
  | 'locus'
  | 'trace'
  | 'text'
  | 'polygon'
  | 'midpoint'
  | 'intersection'
  | 'glider'
  | 'reflection'
  | 'translation'
  | 'rotation'
  | 'dilation'
  | 'perpendicular'
  | 'parallel'
  | 'perpendicularBisector'
  | 'angleBisector'
  | 'angle'
  | 'distance'
  | 'area';

export interface GeometryStyle {
  color: string;
  hidden: boolean;
  label: boolean;
  fill: boolean;
  width: number;
}

export interface GeometryObject {
  id: string;
  type: GeometryType;
  name: string;
  parents: string[];
  attrs: Record<string, number | string | boolean>;
  style: GeometryStyle;
}

export interface GeometryMacro {
  id: string;
  name: string;
  uses: number;
  inputs: string[];
  objects: GeometryObject[];
}

export interface GeometryBackgroundImage {
  dataUrl: string;
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
}

export interface SurfaceDefinition {
  id: string;
  source: string;
  color: string;
  hidden: boolean;
}

export interface CurveDefinition {
  id: string;
  source: string;
  color: string;
  hidden: boolean;
  tMin: number;
  tMax: number;
  trace: boolean;
}

export interface ThreeAnimationSettings {
  duration: number;
  speed: number;
  loop: boolean;
}

export interface ParametricSurfaceDefinition {
  id: string;
  source: string;
  color: string;
  hidden: boolean;
  uMin: number;
  uMax: number;
  vMin: number;
  vMax: number;
}

export interface ImplicitSurfaceDefinition {
  id: string;
  source: string;
  color: string;
  hidden: boolean;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  zMin: number;
  zMax: number;
}

export interface CasEntry {
  id: string;
  operation: string;
  input: string;
  output: string;
  latex: string;
  steps?: string[];
  ok: boolean;
  error?: string;
  time: number;
}

export interface DocumentSettings {
  theme: ThemeMode;
  angleMode: AngleMode;
  language: Language;
  presentation: boolean;
  highContrast: boolean;
}

export interface GraphDocument {
  expressions: GraphExpression[];
  viewport: ViewportState;
  grid: GridMode;
  data: DataPoint[];
  regression: RegressionConfig;
}

export interface GeometryDocument {
  objects: GeometryObject[];
  macros: GeometryMacro[];
  backgroundImage: GeometryBackgroundImage | null;
  viewport: ViewportState;
  showGrid: boolean;
}

export type ThreeGeometryType = 'point' | 'segment' | 'line' | 'vector' | 'polygon';
export type ThreePoint = [number, number, number];

export interface ThreeGeometryObject {
  id: string;
  type: ThreeGeometryType;
  name: string;
  color: string;
  hidden: boolean;
  points: ThreePoint[];
}

export interface ThreeTransform {
  translate: ThreePoint;
  rotate: ThreePoint;
  scale: number;
}

export interface ThreeDocument {
  surfaces: SurfaceDefinition[];
  parametricSurfaces: ParametricSurfaceDefinition[];
  implicitSurfaces: ImplicitSurfaceDefinition[];
  curves: CurveDefinition[];
  objects: ThreeGeometryObject[];
  transform: ThreeTransform;
  animation: ThreeAnimationSettings;
  resolution: number;
  opacity: number;
  wireframe: boolean;
  zScale: number;
  zRange: [number, number] | null;
}

export interface CasDocument {
  history: CasEntry[];
}

export interface GeometrixDocument {
  version: 1;
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  graph: GraphDocument;
  geometry: GeometryDocument;
  three: ThreeDocument;
  cas: CasDocument;
  settings: DocumentSettings;
}

export const DOCUMENT_VERSION = 1;

export const PALETTE = [
  '#D24A2B',
  '#2D5DA8',
  '#6F7F3F',
  '#9B4F96',
  '#B8892B',
  '#1F8A8A',
  '#C2547C',
  '#5B5A94',
] as const;

export type PaletteColor = (typeof PALETTE)[number];
