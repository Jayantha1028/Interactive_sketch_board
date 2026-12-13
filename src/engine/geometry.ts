import {
  Bounds,
  ControlNode,
  ShapeKind,
  StrokePoint,
  SymmetryMode,
  VectorStroke,
} from '../types/studio';

/** Euclidean distance between two 2D points. */
export function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

/** Shortest distance from point `p` to finite line segment `ab`. */
export function distToSegment(
  p: { x: number; y: number },
  a: { x: number; y: number },
  b: { x: number; y: number }
): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-8) {
    return dist(p, a);
  }
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Total arc length of a polyline. */
export function polylineLength(points: StrokePoint[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += dist(points[i - 1], points[i]);
  }
  return total;
}

/** Generate a deterministic unique local ID. */
export function createId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

/**
 * Smooths raw pointer coordinates while keeping start and end points anchored.
 * `amount` ranges from 0 (raw) to 1 (maximum smoothing).
 */
export function smoothPoints(points: StrokePoint[], amount: number): StrokePoint[] {
  if (points.length <= 2 || amount <= 0.02) {
    return points.map((p) => ({ ...p }));
  }

  const passes = Math.max(1, Math.round(amount * 4));
  const weight = 0.25 + amount * 0.25;
  let current = points.map((p) => ({ ...p }));

  for (let pass = 0; pass < passes; pass++) {
    const next: StrokePoint[] = [{ ...current[0] }];
    for (let i = 1; i < current.length - 1; i++) {
      const prev = current[i - 1];
      const curr = current[i];
      const after = current[i + 1];
      const avgX = (prev.x + after.x) * 0.5;
      const avgY = (prev.y + after.y) * 0.5;
      next.push({
        ...curr,
        x: curr.x * (1 - weight) + avgX * weight,
        y: curr.y * (1 - weight) + avgY * weight,
      });
    }
    next.push({ ...current[current.length - 1] });
    current = next;
  }

  return current;
}

/**
 * Ramer-Douglas-Peucker simplification to trim redundant dense pointer points
 * while preserving corners and curve shape.
 */
export function rdpSimplify(points: StrokePoint[], epsilon: number): StrokePoint[] {
  if (points.length <= 2 || epsilon <= 0) {
    return points.map((p) => ({ ...p }));
  }

  const first = points[0];
  const last = points[points.length - 1];
  let maxDist = -1;
  let maxIdx = 0;

  for (let i = 1; i < points.length - 1; i++) {
    const d = distToSegment(points[i], first, last);
    if (d > maxDist) {
      maxDist = d;
      maxIdx = i;
    }
  }

  if (maxDist > epsilon) {
    const left = rdpSimplify(points.slice(0, maxIdx + 1), epsilon);
    const right = rdpSimplify(points.slice(maxIdx), epsilon);
    return [...left.slice(0, -1), ...right];
  }

  return [{ ...first }, { ...last }];
}

/** Resamples a polyline at roughly `spacing` px intervals while preserving endpoints. */
export function resamplePolyline(points: StrokePoint[], spacing: number): StrokePoint[] {
  if (points.length <= 1 || spacing <= 0) {
    return points.map((p) => ({ ...p }));
  }

  const result: StrokePoint[] = [{ ...points[0] }];
  let accumulated = 0;
  let prev = points[0];

  for (let i = 1; i < points.length; i++) {
    const curr = points[i];
    let segLen = dist(prev, curr);
    while (accumulated + segLen >= spacing && segLen > 1e-6) {
      const remain = spacing - accumulated;
      const t = remain / segLen;
      const nx = prev.x + (curr.x - prev.x) * t;
      const ny = prev.y + (curr.y - prev.y) * t;
      const np: StrokePoint = {
        x: nx,
        y: ny,
        pressure:
          prev.pressure !== undefined && curr.pressure !== undefined
            ? prev.pressure + (curr.pressure - prev.pressure) * t
            : prev.pressure,
        t:
          prev.t !== undefined && curr.t !== undefined
            ? Math.round(prev.t + (curr.t - prev.t) * t)
            : prev.t,
      };
      result.push(np);
      prev = np;
      segLen = dist(prev, curr);
      accumulated = 0;
    }
    accumulated += segLen;
    prev = curr;
  }

  const last = points[points.length - 1];
  const tail = result[result.length - 1];
  if (dist(tail, last) > 0.5) {
    result.push({ ...last });
  }
  return result;
}

/** Converts a stroke's points into a clean straight segment between start and end. */
export function straightenPoints(points: StrokePoint[]): StrokePoint[] {
  if (points.length < 2) {
    return points.map((p) => ({ ...p }));
  }
  const start = points[0];
  const end = points[points.length - 1];
  return [
    { ...start },
    {
      x: (start.x + end.x) * 0.5,
      y: (start.y + end.y) * 0.5,
      pressure: start.pressure,
      t: start.t,
    },
    { ...end },
  ];
}

/** Generates clean points for geometric shapes (line, rectangle, ellipse). */
export function generateShapePoints(
  kind: ShapeKind,
  start: StrokePoint,
  end: StrokePoint,
  constrain = false
): { points: StrokePoint[]; closed: boolean } {
  let ex = end.x;
  let ey = end.y;

  if (constrain) {
    const dx = ex - start.x;
    const dy = ey - start.y;
    if (kind === 'line') {
      const angle = Math.atan2(dy, dx);
      const snappedAngle = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
      const len = Math.hypot(dx, dy);
      ex = start.x + Math.cos(snappedAngle) * len;
      ey = start.y + Math.sin(snappedAngle) * len;
    } else {
      const side = Math.max(Math.abs(dx), Math.abs(dy));
      ex = start.x + (dx >= 0 ? side : -side);
      ey = start.y + (dy >= 0 ? side : -side);
    }
  }

  if (kind === 'line') {
    return {
      closed: false,
      points: [
        { x: start.x, y: start.y },
        { x: (start.x + ex) * 0.5, y: (start.y + ey) * 0.5 },
        { x: ex, y: ey },
      ],
    };
  }

  const minX = Math.min(start.x, ex);
  const maxX = Math.max(start.x, ex);
  const minY = Math.min(start.y, ey);
  const maxY = Math.max(start.y, ey);

  if (kind === 'rect') {
    return {
      closed: true,
      points: [
        { x: minX, y: minY },
        { x: maxX, y: minY },
        { x: maxX, y: maxY },
        { x: minX, y: maxY },
        { x: minX, y: minY },
      ],
    };
  }

  // Ellipse sampled into 36 clean segments
  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const rx = Math.max(2, (maxX - minX) * 0.5);
  const ry = Math.max(2, (maxY - minY) * 0.5);
  const steps = 36;
  const pts: StrokePoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * Math.PI * 2;
    pts.push({
      x: cx + Math.cos(theta) * rx,
      y: cy + Math.sin(theta) * ry,
    });
  }
  return { closed: true, points: pts };
}

/**
 * Attempts to recognize whether a drawn freehand stroke represents a straight line,
 * circle/ellipse, or rectangle. Returns snapped geometry or `null` if freehand.
 */
export function detectAndSnapShape(points: StrokePoint[]): {
  brushStyle: 'line' | 'rect' | 'ellipse';
  points: StrokePoint[];
  closed: boolean;
} | null {
  if (points.length < 3) return null;

  const totalLen = polylineLength(points);
  if (totalLen < 20) return null;

  const start = points[0];
  const end = points[points.length - 1];
  const chord = dist(start, end);
  const bounds = getPointsBounds(points, 0);
  const diag = Math.hypot(bounds.width, bounds.height);

  // 1. Straight line check: end-to-end distance matches path length closely
  if (chord > 20 && totalLen / chord < 1.1) {
    return {
      brushStyle: 'line',
      points: straightenPoints(points),
      closed: false,
    };
  }

  // 2. Closed shape check (circle/ellipse or rectangle)
  const closeThreshold = Math.max(30, diag * 0.28);
  if (diag > 24 && chord <= closeThreshold) {
    const cx = bounds.cx;
    const cy = bounds.cy;
    let rx = Math.max(4, bounds.width * 0.5);
    let ry = Math.max(4, bounds.height * 0.5);

    // Measure radial consistency against inscribed ellipse vs bounding box edges
    let ellipseErrSum = 0;
    let boxErrSum = 0;
    for (const p of points) {
      const normR = Math.hypot((p.x - cx) / rx, (p.y - cy) / ry);
      ellipseErrSum += Math.abs(normR - 1);

      const dLeft = Math.abs(p.x - bounds.minX);
      const dRight = Math.abs(p.x - bounds.maxX);
      const dTop = Math.abs(p.y - bounds.minY);
      const dBot = Math.abs(p.y - bounds.maxY);
      boxErrSum += Math.min(dLeft, dRight, dTop, dBot) / Math.max(10, diag * 0.5);
    }

    const avgEllipseErr = ellipseErrSum / points.length;
    const avgBoxErr = boxErrSum / points.length;

    if (avgEllipseErr < 0.22 && avgEllipseErr <= avgBoxErr * 1.15) {
      // Snap near-circles to true circles
      if (Math.abs(rx - ry) / Math.max(rx, ry) < 0.16) {
        const r = (rx + ry) * 0.5;
        rx = r;
        ry = r;
      }
      const snapped = generateShapePoints(
        'ellipse',
        { x: cx - rx, y: cy - ry },
        { x: cx + rx, y: cy + ry }
      );
      return {
        brushStyle: 'ellipse',
        points: snapped.points,
        closed: true,
      };
    }

    if (avgBoxErr < 0.22) {
      const snapped = generateShapePoints(
        'rect',
        { x: bounds.minX, y: bounds.minY },
        { x: bounds.maxX, y: bounds.maxY }
      );
      return {
        brushStyle: 'rect',
        points: snapped.points,
        closed: true,
      };
    }
  }

  return null;
}

/** Snaps a point to the nearest grid intersection. */
export function snapPointToGrid(point: StrokePoint, gridSize: number): StrokePoint {
  if (gridSize <= 1) return point;
  return {
    ...point,
    x: Math.round(point.x / gridSize) * gridSize,
    y: Math.round(point.y / gridSize) * gridSize,
  };
}

/** Computes bounding box for a point array with optional padding. */
export function getPointsBounds(points: { x: number; y: number }[], padding = 0): Bounds {
  if (points.length === 0) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0, cx: 0, cy: 0 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  minX -= padding;
  minY -= padding;
  maxX += padding;
  maxY += padding;
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
    cx: (minX + maxX) * 0.5,
    cy: (minY + maxY) * 0.5,
  };
}

/** Computes combined bounding box across a list of strokes. */
export function getStrokesBounds(strokes: VectorStroke[]): Bounds | null {
  if (strokes.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const stroke of strokes) {
    const pad = Math.max(2, stroke.width * 0.5);
    const b = getPointsBounds(stroke.points, pad);
    if (b.minX < minX) minX = b.minX;
    if (b.minY < minY) minY = b.minY;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.maxY > maxY) maxY = b.maxY;
  }

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
    cx: (minX + maxX) * 0.5,
    cy: (minY + maxY) * 0.5,
  };
}

/** Returns true if `pt` hits `stroke` within `tolerance + stroke.width / 2`. */
export function hitTestStroke(
  pt: { x: number; y: number },
  stroke: VectorStroke,
  tolerance = 10
): boolean {
  if (stroke.points.length === 0) return false;
  const threshold = Math.max(tolerance, stroke.width * 0.55 + 6);
  const b = getPointsBounds(stroke.points, threshold);
  if (pt.x < b.minX || pt.x > b.maxX || pt.y < b.minY || pt.y > b.maxY) {
    return false;
  }

  if (stroke.points.length === 1) {
    return dist(pt, stroke.points[0]) <= threshold;
  }

  for (let i = 1; i < stroke.points.length; i++) {
    if (distToSegment(pt, stroke.points[i - 1], stroke.points[i]) <= threshold) {
      return true;
    }
  }
  return false;
}

/** Finds all strokes intersecting a selection rectangle. */
export function strokesInRect(
  strokes: VectorStroke[],
  rect: { minX: number; minY: number; maxX: number; maxY: number },
  selectableLayerIds: Set<string>
): VectorStroke[] {
  return strokes.filter((s) => {
    if (!selectableLayerIds.has(s.layerId)) return false;
    return s.points.some(
      (p) => p.x >= rect.minX && p.x <= rect.maxX && p.y >= rect.minY && p.y <= rect.maxY
    );
  });
}

/** Standard ray-casting point-in-polygon test. */
export function pointInPolygon(
  pt: { x: number; y: number },
  polygon: { x: number; y: number }[]
): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;

    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/** Finds all strokes whose points fall inside a freehand lasso polygon. */
export function strokesInLasso(
  strokes: VectorStroke[],
  lassoPolygon: { x: number; y: number }[],
  selectableLayerIds: Set<string>
): VectorStroke[] {
  if (lassoPolygon.length < 3) return [];
  const lassoBounds = getPointsBounds(lassoPolygon, 2);
  return strokes.filter((s) => {
    if (!selectableLayerIds.has(s.layerId)) return false;
    const sb = getPointsBounds(s.points, s.width * 0.5);
    if (
      sb.maxX < lassoBounds.minX ||
      sb.minX > lassoBounds.maxX ||
      sb.maxY < lassoBounds.minY ||
      sb.minY > lassoBounds.maxY
    ) {
      return false;
    }
    return s.points.some((p) => pointInPolygon(p, lassoPolygon));
  });
}

/** Finds the top-most closed (or near-closed) stroke enclosing `pt`. */
export function hitTestClosedRegion(
  pt: { x: number; y: number },
  strokes: VectorStroke[],
  selectableLayerIds: Set<string>
): VectorStroke | null {
  for (let i = strokes.length - 1; i >= 0; i--) {
    const s = strokes[i];
    if (!selectableLayerIds.has(s.layerId) || s.points.length < 3) continue;
    const isNearClosed =
      Boolean(s.closed) ||
      dist(s.points[0], s.points[s.points.length - 1]) <= Math.max(24, s.width * 2);
    if (!isNearClosed) continue;
    if (pointInPolygon(pt, s.points)) {
      return s;
    }
  }
  return null;
}

/** Mirrors selected strokes horizontally or vertically around their combined center. */
export function flipStrokes(
  strokes: VectorStroke[],
  selectedIds: Set<string>,
  axis: 'x' | 'y'
): VectorStroke[] {
  const selected = strokes.filter((s) => selectedIds.has(s.id));
  const bounds = getStrokesBounds(selected);
  if (!bounds) return strokes;
  const now = Date.now();
  return strokes.map((s) => {
    if (!selectedIds.has(s.id)) return s;
    return {
      ...s,
      updatedAt: now,
      points: s.points.map((p) => ({
        ...p,
        x: axis === 'x' ? bounds.cx * 2 - p.x : p.x,
        y: axis === 'y' ? bounds.cy * 2 - p.y : p.y,
      })),
    };
  });
}

/** Smoothly closes an open vector stroke into a fillable closed loop. */
export function closeStrokeLoop(stroke: VectorStroke): VectorStroke {
  if (stroke.points.length < 3) return stroke;
  const first = stroke.points[0];
  const last = stroke.points[stroke.points.length - 1];
  const pts =
    dist(first, last) < 2
      ? stroke.points
      : [...stroke.points, { ...first }];
  return {
    ...stroke,
    points: pts,
    closed: true,
    updatedAt: Date.now(),
  };
}

/**
 * Clones a list of copied strokes with fresh IDs, reassigned `targetLayerId`,
 * and an optional `(dx, dy)` stagger offset for clean non-overlapping Paste.
 */
export function cloneStrokesForPaste(
  clipboard: VectorStroke[],
  targetLayerId: string,
  offsetX = 24,
  offsetY = 24
): VectorStroke[] {
  const now = Date.now();
  return clipboard.map((s) => ({
    ...s,
    id: createId('stroke'),
    layerId: targetLayerId,
    createdAt: now,
    updatedAt: now,
    points: s.points.map((p) => ({
      ...p,
      x: p.x + offsetX,
      y: p.y + offsetY,
    })),
  }));
}

/** Translates selected strokes by `(dx, dy)`. */
export function translateStrokes(
  strokes: VectorStroke[],
  selectedIds: Set<string>,
  dx: number,
  dy: number
): VectorStroke[] {
  const now = Date.now();
  return strokes.map((s) =>
    selectedIds.has(s.id)
      ? {
          ...s,
          updatedAt: now,
          points: s.points.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy })),
        }
      : s
  );
}

/** Scales selected strokes around `(originX, originY)`. */
export function scaleStrokes(
  strokes: VectorStroke[],
  selectedIds: Set<string>,
  originX: number,
  originY: number,
  scaleX: number,
  scaleY: number
): VectorStroke[] {
  const sx = Math.abs(scaleX) < 0.05 ? (scaleX >= 0 ? 0.05 : -0.05) : scaleX;
  const sy = Math.abs(scaleY) < 0.05 ? (scaleY >= 0 ? 0.05 : -0.05) : scaleY;
  const widthScale = (Math.abs(sx) + Math.abs(sy)) * 0.5;
  const now = Date.now();

  return strokes.map((s) =>
    selectedIds.has(s.id)
      ? {
          ...s,
          updatedAt: now,
          width: Math.max(1, Math.min(96, s.width * widthScale)),
          points: s.points.map((p) => ({
            ...p,
            x: originX + (p.x - originX) * sx,
            y: originY + (p.y - originY) * sy,
          })),
        }
      : s
  );
}

/** Rotates selected strokes around `(originX, originY)` by `angleRad` radians. */
export function rotateStrokes(
  strokes: VectorStroke[],
  selectedIds: Set<string>,
  originX: number,
  originY: number,
  angleRad: number
): VectorStroke[] {
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  const now = Date.now();

  return strokes.map((s) =>
    selectedIds.has(s.id)
      ? {
          ...s,
          updatedAt: now,
          points: s.points.map((p) => {
            const dx = p.x - originX;
            const dy = p.y - originY;
            return {
              ...p,
              x: originX + dx * cos - dy * sin,
              y: originY + dx * sin + dy * cos,
            };
          }),
        }
      : s
  );
}

/**
 * Extracts evenly spaced editable control nodes along a stroke so artists can
 * push/pull specific sections of an existing curve without redrawing.
 */
export function extractControlNodes(points: StrokePoint[], maxNodes = 9): ControlNode[] {
  if (points.length === 0) return [];
  if (points.length <= maxNodes) {
    return points.map((p, idx) => ({ pointIndex: idx, x: p.x, y: p.y }));
  }

  const nodes: ControlNode[] = [];
  const step = (points.length - 1) / (maxNodes - 1);
  const seen = new Set<number>();

  for (let i = 0; i < maxNodes; i++) {
    const idx = i === maxNodes - 1 ? points.length - 1 : Math.round(i * step);
    if (!seen.has(idx)) {
      seen.add(idx);
      nodes.push({ pointIndex: idx, x: points[idx].x, y: points[idx].y });
    }
  }
  return nodes;
}

/**
 * Smoothly deforms points near `nodePointIndex` toward `(targetX, targetY)`
 * using a cosine bell falloff across the stroke span.
 */
export function deformStrokeAtNode(
  points: StrokePoint[],
  nodePointIndex: number,
  targetX: number,
  targetY: number,
  influenceSpanRatio = 0.32
): StrokePoint[] {
  if (points.length === 0 || nodePointIndex < 0 || nodePointIndex >= points.length) {
    return points;
  }

  const anchor = points[nodePointIndex];
  const dx = targetX - anchor.x;
  const dy = targetY - anchor.y;

  if (points.length === 1) {
    return [{ ...anchor, x: targetX, y: targetY }];
  }

  // Build cumulative arc length for smooth spatial influence
  const arc: number[] = [0];
  for (let i = 1; i < points.length; i++) {
    arc.push(arc[i - 1] + dist(points[i - 1], points[i]));
  }
  const totalArc = Math.max(1, arc[arc.length - 1]);
  const radius = Math.max(28, totalArc * influenceSpanRatio);
  const anchorArc = arc[nodePointIndex];

  return points.map((p, idx) => {
    const dArc = Math.abs(arc[idx] - anchorArc);
    if (dArc >= radius) {
      return { ...p };
    }
    const weight = 0.5 * (1 + Math.cos((Math.PI * dArc) / radius));
    return {
      ...p,
      x: p.x + dx * weight,
      y: p.y + dy * weight,
    };
  });
}

/**
 * Precision partial vector stroke eraser:
 * Slices `stroke` wherever it intersects the circular eraser disc, removing only
 * the erased portions and returning the surviving editable sub-strokes.
 */
export function splitStrokeByEraser(
  stroke: VectorStroke,
  eraserCenter: { x: number; y: number },
  eraserRadius: number
): { changed: boolean; strokes: VectorStroke[] } {
  if (stroke.points.length === 0) {
    return { changed: false, strokes: [] };
  }

  const effectiveRadius = eraserRadius + stroke.width * 0.25;
  const bounds = getPointsBounds(stroke.points, effectiveRadius + 4);
  if (
    eraserCenter.x < bounds.minX ||
    eraserCenter.x > bounds.maxX ||
    eraserCenter.y < bounds.minY ||
    eraserCenter.y > bounds.maxY
  ) {
    return { changed: false, strokes: [stroke] };
  }

  if (stroke.points.length === 1) {
    if (dist(stroke.points[0], eraserCenter) <= effectiveRadius) {
      return { changed: true, strokes: [] };
    }
    return { changed: false, strokes: [stroke] };
  }

  // Densify points before slicing so long straight edges split accurately
  const dense = resamplePolyline(stroke.points, Math.max(3, effectiveRadius * 0.3));
  const segments: StrokePoint[][] = [];
  let currentSegment: StrokePoint[] = [];
  let anyErased = false;

  for (const pt of dense) {
    const inside = dist(pt, eraserCenter) <= effectiveRadius;
    if (inside) {
      anyErased = true;
      if (currentSegment.length >= 2) {
        segments.push(currentSegment);
      }
      currentSegment = [];
    } else {
      currentSegment.push(pt);
    }
  }
  if (currentSegment.length >= 2) {
    segments.push(currentSegment);
  }

  if (!anyErased) {
    return { changed: false, strokes: [stroke] };
  }

  if (segments.length === 0) {
    return { changed: true, strokes: [] };
  }

  const now = Date.now();
  const nextStrokes: VectorStroke[] = segments.map((pts, idx) => ({
    ...stroke,
    id: idx === 0 && segments.length === 1 ? stroke.id : createId('stroke'),
    points: rdpSimplify(pts, 0.75),
    closed: false,
    brushStyle:
      stroke.brushStyle === 'rect' || stroke.brushStyle === 'ellipse' ? 'pen' : stroke.brushStyle,
    updatedAt: now,
  }));

  return { changed: true, strokes: nextStrokes };
}

/** Generates symmetry-mirrored clone strokes around the canvas centerlines. */
export function generateMirroredStrokes(
  stroke: VectorStroke,
  symmetry: SymmetryMode,
  canvasWidth: number,
  canvasHeight: number
): VectorStroke[] {
  if (symmetry === 'none') return [];

  const flipX = (pts: StrokePoint[]): StrokePoint[] =>
    pts.map((p) => ({ ...p, x: canvasWidth - p.x }));
  const flipY = (pts: StrokePoint[]): StrokePoint[] =>
    pts.map((p) => ({ ...p, y: canvasHeight - p.y }));
  const flipXY = (pts: StrokePoint[]): StrokePoint[] =>
    pts.map((p) => ({ ...p, x: canvasWidth - p.x, y: canvasHeight - p.y }));

  const clones: VectorStroke[] = [];
  if (symmetry === 'vertical' || symmetry === 'quad') {
    clones.push({ ...stroke, id: createId('stroke'), points: flipX(stroke.points) });
  }
  if (symmetry === 'horizontal' || symmetry === 'quad') {
    clones.push({ ...stroke, id: createId('stroke'), points: flipY(stroke.points) });
  }
  if (symmetry === 'quad') {
    clones.push({ ...stroke, id: createId('stroke'), points: flipXY(stroke.points) });
  }

  return clones;
}
