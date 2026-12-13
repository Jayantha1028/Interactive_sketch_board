export interface StrokePoint {
  x: number;
  y: number;
  pressure?: number;
  t?: number;
}

export type BrushStyle = 'pen' | 'brush' | 'pencil' | 'marker' | 'line' | 'rect' | 'ellipse';

export type ShapeKind = 'line' | 'rect' | 'ellipse';

export type ToolType =
  | 'select'
  | 'nodeEdit'
  | 'pen'
  | 'brush'
  | 'pencil'
  | 'marker'
  | 'shape'
  | 'fill'
  | 'eraser'
  | 'eyedropper'
  | 'pan';

export type SelectionMode = 'box' | 'lasso';

export type EraserMode = 'split' | 'stroke';

export type SymmetryMode = 'none' | 'vertical' | 'horizontal' | 'quad';

export type GridStyle = 'none' | 'dots' | 'square' | 'blueprint' | 'thirds';

export type CanvasTheme = 'studio-dark' | 'archival-light' | 'warm-paper' | 'blueprint';

export interface VectorStroke {
  id: string;
  layerId: string;
  points: StrokePoint[];
  color: string;
  width: number;
  opacity: number;
  brushStyle: BrushStyle;
  smoothing: number;
  taper: boolean;
  closed?: boolean;
  fillColor?: string;
  fillOpacity?: number;
  createdAt: number;
  updatedAt: number;
}

export interface ReferenceImageOverlay {
  uri: string;
  name: string;
  opacity: number;
  visible: boolean;
  flipX: boolean;
}

export interface HistoryEntrySummary {
  index: number;
  label: string;
  strokeCount: number;
  timestamp: number;
}

export interface Layer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  opacity: number;
}

export interface ProvenanceCheckpoint {
  id: string;
  timestamp: string;
  label: string;
  strokeCount: number;
  layerCount: number;
  contentHash: string;
  prevChainHash: string;
  chainHash: string;
}

export interface ProjectProvenance {
  genesisHash: string;
  checkpoints: ProvenanceCheckpoint[];
}

export interface ProjectDocument {
  id: string;
  version: 1;
  title: string;
  authorAlias: string;
  width: number;
  height: number;
  theme: CanvasTheme;
  gridStyle: GridStyle;
  symmetry: SymmetryMode;
  snapToGrid: boolean;
  gridSize: number;
  layers: Layer[];
  strokes: VectorStroke[];
  activeLayerId: string;
  createdAt: string;
  updatedAt: string;
  provenance: ProjectProvenance;
}

export interface ProjectSummary {
  id: string;
  title: string;
  width: number;
  height: number;
  theme: CanvasTheme;
  strokeCount: number;
  layerCount: number;
  createdAt: string;
  updatedAt: string;
  latestChainHash: string;
  encrypted: boolean;
  previewStrokes: {
    points: { x: number; y: number }[];
    color: string;
    width: number;
  }[];
}

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
}

export interface ControlNode {
  pointIndex: number;
  x: number;
  y: number;
}

export interface CanvasPreset {
  id: string;
  name: string;
  width: number;
  height: number;
  description: string;
  theme: CanvasTheme;
}

export interface ProvenanceCertificate {
  schema: 'sketchsheet.provenance.v1';
  exportedAt: string;
  projectId: string;
  title: string;
  authorAlias: string;
  dimensions: { width: number; height: number };
  createdAt: string;
  updatedAt: string;
  genesisHash: string;
  currentContentHash: string;
  latestChainHash: string;
  strokeCount: number;
  layerCount: number;
  checkpoints: ProvenanceCheckpoint[];
}
