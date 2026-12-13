import { StrokePoint, VectorStroke } from '../types/studio';
import { dist, resamplePolyline } from './geometry';

export interface StrokeRenderData {
  mode: 'fill' | 'stroke';
  d: string;
  strokeWidth: number;
  opacity: number;
  lineCap: 'round' | 'square' | 'butt';
  lineJoin: 'round' | 'miter' | 'bevel';
  dashArray?: string;
  fillColor?: string;
  fillOpacity?: number;
  secondaryPass?: {
    strokeWidth: number;
    opacity: number;
    dashArray?: string;
  };
}

const fmt = (n: number): string => n.toFixed(2);

/** Converts points into a smooth quadratic Bezier SVG path string. */
export function pointsToSmoothSvgPath(points: StrokePoint[], closed = false): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    const p = points[0];
    return `M ${fmt(p.x)} ${fmt(p.y)} L ${fmt(p.x + 0.1)} ${fmt(p.y + 0.1)}`;
  }

  if (points.length === 2) {
    return `M ${fmt(points[0].x)} ${fmt(points[0].y)} L ${fmt(points[1].x)} ${fmt(points[1].y)}${closed ? ' Z' : ''}`;
  }

  let d = `M ${fmt(points[0].x)} ${fmt(points[0].y)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const xc = (points[i].x + points[i + 1].x) * 0.5;
    const yc = (points[i].y + points[i + 1].y) * 0.5;
    d += ` Q ${fmt(points[i].x)} ${fmt(points[i].y)} ${fmt(xc)} ${fmt(yc)}`;
  }
  const last = points[points.length - 1];
  d += ` L ${fmt(last.x)} ${fmt(last.y)}`;
  if (closed) {
    d += ' Z';
  }
  return d;
}

/**
 * Generates a filled variable-width calligraphic/ink outline polygon around the
 * stroke spine using simulated or stylus pressure and smooth entry-exit tapering.
 */
export function buildVariableWidthBrushPath(
  points: StrokePoint[],
  baseWidth: number,
  taper: boolean
): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    const p = points[0];
    const r = Math.max(0.8, baseWidth * 0.5);
    return `M ${fmt(p.x - r)} ${fmt(p.y)} A ${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(p.x + r)} ${fmt(p.y)} A ${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(p.x - r)} ${fmt(p.y)} Z`;
  }

  const sampled = resamplePolyline(points, Math.max(3, baseWidth * 0.35));
  if (sampled.length < 2) {
    return buildVariableWidthBrushPath([sampled[0]], baseWidth, taper);
  }

  const leftSide: { x: number; y: number }[] = [];
  const rightSide: { x: number; y: number }[] = [];
  const n = sampled.length;
  let prevRadius = baseWidth * 0.5;

  for (let i = 0; i < n; i++) {
    const p = sampled[i];
    const prev = i > 0 ? sampled[i - 1] : p;
    const next = i < n - 1 ? sampled[i + 1] : p;

    let tx = next.x - prev.x;
    let ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    tx /= len;
    ty /= len;

    // Perpendicular unit normal
    const nx = -ty;
    const ny = tx;

    // Stylus hardware pressure or velocity-based width modulation
    const segStep = i > 0 ? dist(sampled[i - 1], p) : 0;
    const velocityFactor =
      p.pressure !== undefined && p.pressure > 0
        ? 0.35 + p.pressure * 0.95
        : Math.max(0.62, Math.min(1.12, 1.08 - segStep / Math.max(24, baseWidth * 3)));

    let taperFactor = 1;
    if (taper && n >= 4) {
      const progress = i / (n - 1);
      const edge = Math.min(progress, 1 - progress);
      const ramp = Math.min(1, edge / 0.14);
      taperFactor = 0.25 + 0.75 * ramp;
    }

    const targetRadius = Math.max(0.6, baseWidth * 0.5 * velocityFactor * taperFactor);
    const radius = prevRadius * 0.45 + targetRadius * 0.55;
    prevRadius = radius;

    leftSide.push({ x: p.x + nx * radius, y: p.y + ny * radius });
    rightSide.push({ x: p.x - nx * radius, y: p.y - ny * radius });
  }

  let d = `M ${fmt(leftSide[0].x)} ${fmt(leftSide[0].y)}`;
  for (let i = 1; i < leftSide.length; i++) {
    d += ` L ${fmt(leftSide[i].x)} ${fmt(leftSide[i].y)}`;
  }
  for (let i = rightSide.length - 1; i >= 0; i--) {
    d += ` L ${fmt(rightSide[i].x)} ${fmt(rightSide[i].y)}`;
  }
  d += ' Z';
  return d;
}

/**
 * Computes unified SVG render instructions shared across the interactive canvas,
 * thumbnail previews, and SVG/PNG exporters.
 */
export function buildStrokeRenderData(stroke: VectorStroke): StrokeRenderData {
  const fillColor = stroke.fillColor;
  const fillOpacity = stroke.fillOpacity ?? stroke.opacity * 0.85;

  if (stroke.brushStyle === 'brush' && !stroke.closed && stroke.points.length >= 2) {
    return {
      mode: 'fill',
      d: buildVariableWidthBrushPath(stroke.points, stroke.width, stroke.taper),
      strokeWidth: 0,
      opacity: stroke.opacity,
      lineCap: 'round',
      lineJoin: 'round',
    };
  }

  if (stroke.brushStyle === 'marker') {
    return {
      mode: 'stroke',
      d: pointsToSmoothSvgPath(stroke.points, stroke.closed),
      strokeWidth: stroke.width,
      opacity: Math.min(1, stroke.opacity * 0.58),
      lineCap: 'square',
      lineJoin: 'round',
      fillColor,
      fillOpacity,
    };
  }

  if (stroke.brushStyle === 'pencil') {
    // Dual-pass graphite look: fine dark core + soft textured outer tooth
    return {
      mode: 'stroke',
      d: pointsToSmoothSvgPath(stroke.points, stroke.closed),
      strokeWidth: Math.max(1, stroke.width * 0.52),
      opacity: Math.min(1, stroke.opacity * 0.72),
      lineCap: 'round',
      lineJoin: 'round',
      fillColor,
      fillOpacity,
      secondaryPass: {
        strokeWidth: Math.max(1.5, stroke.width * 1.1),
        opacity: Math.min(1, stroke.opacity * 0.24),
        dashArray: `${Math.max(1, stroke.width * 0.22)} ${Math.max(0.8, stroke.width * 0.28)}`,
      },
    };
  }

  if (stroke.brushStyle === 'rect' || stroke.brushStyle === 'line') {
    const pts = stroke.points;
    let d = '';
    if (pts.length >= 1) {
      d = `M ${fmt(pts[0].x)} ${fmt(pts[0].y)}`;
      for (let i = 1; i < pts.length; i++) {
        d += ` L ${fmt(pts[i].x)} ${fmt(pts[i].y)}`;
      }
      if (stroke.closed) {
        d += ' Z';
      }
    }
    return {
      mode: 'stroke',
      d,
      strokeWidth: stroke.width,
      opacity: stroke.opacity,
      lineCap: stroke.brushStyle === 'rect' ? 'square' : 'round',
      lineJoin: stroke.brushStyle === 'rect' ? 'miter' : 'round',
      fillColor,
      fillOpacity,
    };
  }

  return {
    mode: 'stroke',
    d: pointsToSmoothSvgPath(stroke.points, stroke.closed),
    strokeWidth: stroke.width,
    opacity: stroke.opacity,
    lineCap: 'round',
    lineJoin: 'round',
    fillColor,
    fillOpacity,
  };
}
