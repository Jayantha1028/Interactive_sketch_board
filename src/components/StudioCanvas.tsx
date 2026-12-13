import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  GestureResponderEvent,
  Image,
  LayoutChangeEvent,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, {
  Circle,
  Defs,
  G,
  Line,
  Path,
  Pattern,
  Polygon,
  Rect,
} from 'react-native-svg';
import { CANVAS_THEMES, UI_COLORS } from '../constants/studioTheme';
import { useStudio } from '../context/StudioContext';
import { buildStrokeRenderData, pointsToSmoothSvgPath } from '../engine/brushPath';
import {
  createId,
  deformStrokeAtNode,
  detectAndSnapShape,
  dist,
  extractControlNodes,
  generateMirroredStrokes,
  generateShapePoints,
  getStrokesBounds,
  hitTestClosedRegion,
  hitTestStroke,
  rdpSimplify,
  rotateStrokes,
  scaleStrokes,
  smoothPoints,
  snapPointToGrid,
  splitStrokeByEraser,
  strokesInLasso,
  strokesInRect,
  translateStrokes,
} from '../engine/geometry';
import { Bounds, BrushStyle, StrokePoint, VectorStroke } from '../types/studio';

type DragMode =
  | { type: 'none' }
  | { type: 'draw'; points: StrokePoint[] }
  | { type: 'shape'; start: StrokePoint; end: StrokePoint }
  | { type: 'pan'; startScreen: { x: number; y: number }; startPan: { x: number; y: number } }
  | {
      type: 'pinch';
      startDist: number;
      startZoom: number;
      startMid: { x: number; y: number };
      startPan: { x: number; y: number };
      maxTouches: number;
      startTime: number;
      moved: boolean;
    }
  | {
      type: 'moveSelection';
      startCanvas: StrokePoint;
      baseStrokes: VectorStroke[];
      movingIds: string[];
      moved: boolean;
      latestStrokes?: VectorStroke[];
    }
  | {
      type: 'scaleSelection';
      handle: 'tl' | 'tr' | 'bl' | 'br';
      anchor: { x: number; y: number };
      baseBounds: Bounds;
      baseStrokes: VectorStroke[];
      latestStrokes?: VectorStroke[];
    }
  | {
      type: 'rotateSelection';
      center: { x: number; y: number };
      startAngle: number;
      baseStrokes: VectorStroke[];
      latestStrokes?: VectorStroke[];
    }
  | {
      type: 'marquee';
      startCanvas: StrokePoint;
      currentCanvas: StrokePoint;
    }
  | {
      type: 'lasso';
      points: StrokePoint[];
    }
  | {
      type: 'nodeDrag';
      strokeId: string;
      pointIndex: number;
      baseStrokes: VectorStroke[];
      latestStrokes?: VectorStroke[];
    }
  | {
      type: 'erase';
      baseStrokes: VectorStroke[];
      workingStrokes: VectorStroke[];
      changed: boolean;
    }
  | { type: 'eyedropper' };

export const StudioCanvas: React.FC = () => {
  const {
    activeProject,
    activeTool,
    setActiveTool,
    previousDrawingTool,
    selectionMode,
    warpRadius,
    shapeKind,
    shapeFilled,
    fillOpacity,
    eraserMode,
    eraserRadius,
    strokeColor,
    setStrokeColor,
    strokeWidth,
    strokeOpacity,
    smoothing,
    taper,
    autoShapeSnap,
    zoom,
    setZoom,
    pan,
    setPan,
    mirrorView,
    referenceImage,
    undo,
    redo,
    commitCanvasChange,
    previewStrokesLive,
    selectedStrokeIds,
    setSelectedStrokeIds,
    showNotice,
    touchActivity,
  } = useStudio();

  const containerRef = useRef<React.ComponentRef<typeof View>>(null);
  const [viewport, setViewport] = useState({ width: 800, height: 600 });
  const containerOriginRef = useRef({ x: 0, y: 0 });
  const stylusPressureRef = useRef<number | undefined>(undefined);
  const [spacePressed, setSpacePressed] = useState(false);
  const [shiftPressed, setShiftPressed] = useState(false);

  const [liveDraftStroke, setLiveDraftStroke] = useState<VectorStroke | null>(null);
  const [marqueeRect, setMarqueeRect] = useState<{
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  } | null>(null);
  const [lassoPoints, setLassoPoints] = useState<StrokePoint[]>([]);
  const [cursorCanvas, setCursorCanvas] = useState<{ x: number; y: number } | null>(null);
  const [eyedropPreview, setEyedropPreview] = useState<{
    x: number;
    y: number;
    color: string;
  } | null>(null);

  const dragRef = useRef<DragMode>({ type: 'none' });

  const docWidth = activeProject?.width ?? 1400;
  const docHeight = activeProject?.height ?? 1050;

  const baseScale = useMemo(() => {
    const padW = Math.max(120, viewport.width - 36);
    const padH = Math.max(120, viewport.height - 36);
    return Math.max(0.05, Math.min(padW / docWidth, padH / docHeight));
  }, [docHeight, docWidth, viewport.height, viewport.width]);

  const effectiveScale = baseScale * zoom;
  const artOriginX = (viewport.width - docWidth * effectiveScale) * 0.5 + pan.x;
  const artOriginY = (viewport.height - docHeight * effectiveScale) * 0.5 + pan.y;

  const stateRef = useRef({
    activeProject,
    activeTool,
    previousDrawingTool,
    selectionMode,
    warpRadius,
    shapeKind,
    shapeFilled,
    fillOpacity,
    eraserMode,
    eraserRadius,
    strokeColor,
    strokeWidth,
    strokeOpacity,
    smoothing,
    taper,
    autoShapeSnap,
    selectedStrokeIds,
    zoom,
    pan,
    mirrorView,
    effectiveScale,
    artOriginX,
    artOriginY,
    spacePressed,
    shiftPressed,
  });

  useEffect(() => {
    stateRef.current = {
      activeProject,
      activeTool,
      previousDrawingTool,
      selectionMode,
      warpRadius,
      shapeKind,
      shapeFilled,
      fillOpacity,
      eraserMode,
      eraserRadius,
      strokeColor,
      strokeWidth,
      strokeOpacity,
      smoothing,
      taper,
      autoShapeSnap,
      selectedStrokeIds,
      zoom,
      pan,
      mirrorView,
      effectiveScale,
      artOriginX,
      artOriginY,
      spacePressed,
      shiftPressed,
    };
  });

  const handleLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width > 0 && height > 0) {
      setViewport({ width, height });
    }
    if (Platform.OS === 'web' && containerRef.current) {
      const el = containerRef.current as unknown as HTMLElement;
      if (typeof el.getBoundingClientRect === 'function') {
        const rect = el.getBoundingClientRect();
        containerOriginRef.current = { x: rect.left, y: rect.top };
        return;
      }
    }
    containerRef.current?.measureInWindow((x: number, y: number) => {
      containerOriginRef.current = { x, y };
    });
  };

  // Web wheel zoom, Space/Shift modifiers, stylus pressure capture, and hover reticle
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const node = containerRef.current as unknown as HTMLElement | null;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.code === 'Space') setSpacePressed(true);
      if (e.key === 'Shift') setShiftPressed(true);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
      if (e.key === 'Shift') setShiftPressed(false);
    };

    const onWheel = (e: WheelEvent) => {
      if (!node) return;
      e.preventDefault();
      const rect = node.getBoundingClientRect();
      containerOriginRef.current = { x: rect.left, y: rect.top };

      const s = stateRef.current;
      const factor = e.deltaY < 0 ? 1.09 : 1 / 1.09;
      const nextZoom = Math.max(0.25, Math.min(5, s.zoom * factor));
      const ratio = nextZoom / s.zoom;
      const vx = e.clientX - rect.left;
      const vy = e.clientY - rect.top;

      const docW = s.activeProject?.width ?? 1400;
      const docH = s.activeProject?.height ?? 1050;
      const nextEff = baseScale * nextZoom;
      const nextCenterOriginX = (viewport.width - docW * nextEff) * 0.5;
      const nextCenterOriginY = (viewport.height - docH * nextEff) * 0.5;

      const nextOriginX = vx - (vx - s.artOriginX) * ratio;
      const nextOriginY = vy - (vy - s.artOriginY) * ratio;

      setZoom(nextZoom);
      setPan({
        x: nextOriginX - nextCenterOriginX,
        y: nextOriginY - nextCenterOriginY,
      });
    };

    const onPointerEvent = (e: PointerEvent) => {
      if (e.pointerType === 'pen' && e.pressure > 0) {
        stylusPressureRef.current = e.pressure;
      } else {
        stylusPressureRef.current = undefined;
      }

      if (!node) return;
      const rect = node.getBoundingClientRect();
      const s = stateRef.current;
      const showCursor =
        s.activeTool === 'eraser' ||
        s.activeTool === 'brush' ||
        s.activeTool === 'pen' ||
        s.activeTool === 'pencil' ||
        s.activeTool === 'marker';
      if (showCursor) {
        let cx = (e.clientX - rect.left - s.artOriginX) / s.effectiveScale;
        const cy = (e.clientY - rect.top - s.artOriginY) / s.effectiveScale;
        if (s.mirrorView && s.activeProject) {
          cx = s.activeProject.width - cx;
        }
        setCursorCanvas({ x: cx, y: cy });
      } else {
        setCursorCanvas(null);
      }
    };

    const onMouseLeave = () => setCursorCanvas(null);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    node?.addEventListener('wheel', onWheel, { passive: false });
    node?.addEventListener('pointerdown', onPointerEvent);
    node?.addEventListener('pointermove', onPointerEvent);
    node?.addEventListener('mouseleave', onMouseLeave);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      node?.removeEventListener('wheel', onWheel);
      node?.removeEventListener('pointerdown', onPointerEvent);
      node?.removeEventListener('pointermove', onPointerEvent);
      node?.removeEventListener('mouseleave', onMouseLeave);
    };
  }, [baseScale, setPan, setZoom, viewport.height, viewport.width]);

  const layerStateSets = useMemo(() => {
    const visible = new Set<string>();
    const editable = new Set<string>();
    for (const l of activeProject?.layers ?? []) {
      if (l.visible) visible.add(l.id);
      if (l.visible && !l.locked) editable.add(l.id);
    }
    return { visible, editable };
  }, [activeProject?.layers]);

  const selectedStrokes = useMemo(() => {
    if (!activeProject || selectedStrokeIds.length === 0) return [];
    const idSet = new Set(selectedStrokeIds);
    return activeProject.strokes.filter((s) => idSet.has(s.id));
  }, [activeProject, selectedStrokeIds]);

  const selectionBounds = useMemo(() => getStrokesBounds(selectedStrokes), [selectedStrokes]);

  const activeNodeStroke = useMemo(() => {
    if (activeTool !== 'nodeEdit' || !activeProject || selectedStrokeIds.length === 0) {
      return null;
    }
    return activeProject.strokes.find((s) => s.id === selectedStrokeIds[0]) ?? null;
  }, [activeProject, activeTool, selectedStrokeIds]);

  const controlNodes = useMemo(
    () => (activeNodeStroke ? extractControlNodes(activeNodeStroke.points, 10) : []),
    [activeNodeStroke]
  );

  const visibleLayers = useMemo(
    () => (activeProject?.layers ?? []).filter((l) => l.visible),
    [activeProject?.layers]
  );

  const strokesByLayer = useMemo(() => {
    const map = new Map<string, VectorStroke[]>();
    for (const s of activeProject?.strokes ?? []) {
      const list = map.get(s.layerId);
      if (list) list.push(s);
      else map.set(s.layerId, [s]);
    }
    return map;
  }, [activeProject?.strokes]);

  const refreshOrigin = () => {
    if (Platform.OS === 'web' && containerRef.current) {
      const el = containerRef.current as unknown as HTMLElement;
      if (typeof el.getBoundingClientRect === 'function') {
        const rect = el.getBoundingClientRect();
        containerOriginRef.current = { x: rect.left, y: rect.top };
        return;
      }
    }
    containerRef.current?.measureInWindow((x: number, y: number) => {
      containerOriginRef.current = { x, y };
    });
  };

  const toCanvasPoint = (e: GestureResponderEvent): StrokePoint => {
    refreshOrigin();
    const s = stateRef.current;
    const vx = e.nativeEvent.pageX - containerOriginRef.current.x;
    const vy = e.nativeEvent.pageY - containerOriginRef.current.y;
    let x = (vx - s.artOriginX) / s.effectiveScale;
    const y = (vy - s.artOriginY) / s.effectiveScale;
    if (s.mirrorView && s.activeProject) {
      x = s.activeProject.width - x;
    }
    return { x, y, pressure: stylusPressureRef.current, t: Date.now() };
  };

  const toViewportPoint = (e: GestureResponderEvent) => {
    refreshOrigin();
    return {
      x: e.nativeEvent.pageX - containerOriginRef.current.x,
      y: e.nativeEvent.pageY - containerOriginRef.current.y,
    };
  };

  const handleResponderGrant = (e: GestureResponderEvent) => {
    touchActivity();
    const s = stateRef.current;
    const proj = s.activeProject;
    if (!proj) return;

    // Multi-touch 2-finger pinch/pan OR 2/3-finger tap Undo/Redo
    const touches = e.nativeEvent.touches;
    if (touches && touches.length >= 2) {
      const t0 = touches[0];
      const t1 = touches[1];
      const d = Math.hypot(t1.pageX - t0.pageX, t1.pageY - t0.pageY);
      const mid = {
        x: (t0.pageX + t1.pageX) * 0.5,
        y: (t0.pageY + t1.pageY) * 0.5,
      };
      dragRef.current = {
        type: 'pinch',
        startDist: Math.max(10, d),
        startZoom: s.zoom,
        startMid: mid,
        startPan: s.pan,
        maxTouches: touches.length,
        startTime: Date.now(),
        moved: false,
      };
      return;
    }

    const vp = toViewportPoint(e);
    const pt = toCanvasPoint(e);

    if (s.activeTool === 'pan' || s.spacePressed) {
      dragRef.current = {
        type: 'pan',
        startScreen: vp,
        startPan: s.pan,
      };
      return;
    }

    const editableLayers = new Set(
      proj.layers.filter((l) => l.visible && !l.locked).map((l) => l.id)
    );
    const visibleLayerSet = new Set(proj.layers.filter((l) => l.visible).map((l) => l.id));

    // Eyedropper
    if (s.activeTool === 'eyedropper') {
      dragRef.current = { type: 'eyedropper' };
      const hit = [...proj.strokes]
        .reverse()
        .find((st) => visibleLayerSet.has(st.layerId) && hitTestStroke(pt, st, 14 / s.effectiveScale));
      if (hit) {
        const pickedHex = hit.fillColor ?? hit.color;
        setStrokeColor(pickedHex);
        setEyedropPreview({ x: pt.x, y: pt.y, color: pickedHex });
      }
      return;
    }

    // Vector Bucket Fill Tool
    if (s.activeTool === 'fill') {
      const regionHit = hitTestClosedRegion(pt, proj.strokes, editableLayers);
      if (regionHit) {
        const now = Date.now();
        const sameColor =
          regionHit.fillColor?.toUpperCase() === s.strokeColor.toUpperCase() &&
          Math.abs((regionHit.fillOpacity ?? 1) - s.fillOpacity) < 0.05;
        const nextStrokes = proj.strokes.map((st) =>
          st.id === regionHit.id
            ? {
                ...st,
                closed: true,
                fillColor: sameColor ? undefined : s.strokeColor,
                fillOpacity: sameColor ? undefined : s.fillOpacity,
                updatedAt: now,
              }
            : st
        );
        commitCanvasChange(
          nextStrokes,
          undefined,
          undefined,
          undefined,
          sameColor ? 'Clear Fill' : 'Bucket Fill'
        );
        return;
      }

      const edgeHit = [...proj.strokes]
        .reverse()
        .find((st) => editableLayers.has(st.layerId) && hitTestStroke(pt, st, 14 / s.effectiveScale));
      if (edgeHit) {
        const now = Date.now();
        const nextStrokes = proj.strokes.map((st) =>
          st.id === edgeHit.id
            ? {
                ...st,
                color: s.strokeColor,
                updatedAt: now,
              }
            : st
        );
        commitCanvasChange(nextStrokes, undefined, undefined, undefined, 'Recolor Stroke');
      } else {
        showNotice('Tap inside a closed shape or on a stroke to fill');
      }
      return;
    }

    // Eraser (Split or Whole Stroke)
    if (s.activeTool === 'eraser') {
      setCursorCanvas({ x: pt.x, y: pt.y });
      const radius = s.eraserRadius / Math.max(0.4, s.effectiveScale);
      let changed = false;
      const nextStrokes: VectorStroke[] = [];
      for (const st of proj.strokes) {
        if (!editableLayers.has(st.layerId)) {
          nextStrokes.push(st);
          continue;
        }
        if (s.eraserMode === 'stroke') {
          if (hitTestStroke(pt, st, radius)) {
            changed = true;
          } else {
            nextStrokes.push(st);
          }
        } else {
          const split = splitStrokeByEraser(st, pt, radius);
          if (split.changed) changed = true;
          nextStrokes.push(...split.strokes);
        }
      }
      dragRef.current = {
        type: 'erase',
        baseStrokes: proj.strokes,
        workingStrokes: nextStrokes,
        changed,
      };
      if (changed) {
        previewStrokesLive(nextStrokes);
      }
      return;
    }

    // Node Warp Edit tool
    if (s.activeTool === 'nodeEdit') {
      const activeId = s.selectedStrokeIds[0];
      const activeStroke = proj.strokes.find((st) => st.id === activeId);
      if (activeStroke && editableLayers.has(activeStroke.layerId)) {
        const nodes = extractControlNodes(activeStroke.points, 10);
        const hitNode = nodes.find(
          (n) => dist(pt, n) <= 16 / Math.max(0.5, s.effectiveScale)
        );
        if (hitNode) {
          dragRef.current = {
            type: 'nodeDrag',
            strokeId: activeStroke.id,
            pointIndex: hitNode.pointIndex,
            baseStrokes: proj.strokes,
          };
          return;
        }
      }

      const picked = [...proj.strokes]
        .reverse()
        .find((st) => editableLayers.has(st.layerId) && hitTestStroke(pt, st, 14 / s.effectiveScale));
      if (picked) {
        setSelectedStrokeIds([picked.id]);
        const nodes = extractControlNodes(picked.points, 10);
        const hitNode = nodes.find(
          (n) => dist(pt, n) <= 16 / Math.max(0.5, s.effectiveScale)
        );
        if (hitNode) {
          dragRef.current = {
            type: 'nodeDrag',
            strokeId: picked.id,
            pointIndex: hitNode.pointIndex,
            baseStrokes: proj.strokes,
          };
        }
      } else {
        setSelectedStrokeIds([]);
      }
      return;
    }

    // Select & Transform tool (Tap / Box Marquee / Freehand Lasso)
    if (s.activeTool === 'select') {
      const selSet = new Set(s.selectedStrokeIds);
      const selStrokes = proj.strokes.filter((st) => selSet.has(st.id));
      const bounds = getStrokesBounds(selStrokes);
      const handleHitRadius = 18 / Math.max(0.5, s.effectiveScale);

      if (bounds) {
        const rotHandle = {
          x: bounds.cx,
          y: bounds.minY - 28 / Math.max(0.5, s.effectiveScale),
        };
        if (dist(pt, rotHandle) <= handleHitRadius) {
          dragRef.current = {
            type: 'rotateSelection',
            center: { x: bounds.cx, y: bounds.cy },
            startAngle: Math.atan2(pt.y - bounds.cy, pt.x - bounds.cx),
            baseStrokes: proj.strokes,
          };
          return;
        }

        const corners: {
          key: 'tl' | 'tr' | 'bl' | 'br';
          pt: { x: number; y: number };
          anchor: { x: number; y: number };
        }[] = [
          { key: 'tl', pt: { x: bounds.minX, y: bounds.minY }, anchor: { x: bounds.maxX, y: bounds.maxY } },
          { key: 'tr', pt: { x: bounds.maxX, y: bounds.minY }, anchor: { x: bounds.minX, y: bounds.maxY } },
          { key: 'bl', pt: { x: bounds.minX, y: bounds.maxY }, anchor: { x: bounds.maxX, y: bounds.minY } },
          { key: 'br', pt: { x: bounds.maxX, y: bounds.maxY }, anchor: { x: bounds.minX, y: bounds.minY } },
        ];

        for (const c of corners) {
          if (dist(pt, c.pt) <= handleHitRadius) {
            dragRef.current = {
              type: 'scaleSelection',
              handle: c.key,
              anchor: c.anchor,
              baseBounds: bounds,
              baseStrokes: proj.strokes,
            };
            return;
          }
        }

        if (
          pt.x >= bounds.minX - 6 &&
          pt.x <= bounds.maxX + 6 &&
          pt.y >= bounds.minY - 6 &&
          pt.y <= bounds.maxY + 6
        ) {
          dragRef.current = {
            type: 'moveSelection',
            startCanvas: pt,
            baseStrokes: proj.strokes,
            movingIds: s.selectedStrokeIds,
            moved: false,
          };
          return;
        }
      }

      const hit = [...proj.strokes]
        .reverse()
        .find((st) => editableLayers.has(st.layerId) && hitTestStroke(pt, st, 12 / s.effectiveScale));

      if (hit) {
        if (s.shiftPressed) {
          const nextIds = selSet.has(hit.id)
            ? s.selectedStrokeIds.filter((id) => id !== hit.id)
            : [...s.selectedStrokeIds, hit.id];
          setSelectedStrokeIds(nextIds);
          dragRef.current = { type: 'none' };
        } else {
          setSelectedStrokeIds([hit.id]);
          dragRef.current = {
            type: 'moveSelection',
            startCanvas: pt,
            baseStrokes: proj.strokes,
            movingIds: [hit.id],
            moved: false,
          };
        }
        return;
      }

      if (!s.shiftPressed) {
        setSelectedStrokeIds([]);
      }
      if (s.selectionMode === 'lasso') {
        dragRef.current = { type: 'lasso', points: [pt] };
        setLassoPoints([pt]);
      } else {
        dragRef.current = {
          type: 'marquee',
          startCanvas: pt,
          currentCanvas: pt,
        };
        setMarqueeRect({ minX: pt.x, minY: pt.y, maxX: pt.x, maxY: pt.y });
      }
      return;
    }

    // Drawing or Shape tools -> verify active layer is visible & unlocked
    const activeLayer = proj.layers.find((l) => l.id === proj.activeLayerId);
    if (!activeLayer || !activeLayer.visible || activeLayer.locked) {
      showNotice(activeLayer?.locked ? 'Active layer is locked' : 'Active layer is hidden');
      dragRef.current = { type: 'none' };
      return;
    }

    const snappedPt = proj.snapToGrid ? snapPointToGrid(pt, proj.gridSize) : pt;

    if (s.activeTool === 'shape') {
      dragRef.current = { type: 'shape', start: snappedPt, end: snappedPt };
      const shape = generateShapePoints(s.shapeKind, snappedPt, snappedPt, s.shiftPressed);
      setLiveDraftStroke({
        id: 'draft',
        layerId: proj.activeLayerId,
        points: shape.points,
        closed: shape.closed,
        color: s.strokeColor,
        width: s.strokeWidth,
        opacity: s.strokeOpacity,
        brushStyle: s.shapeKind,
        smoothing: 0,
        taper: false,
        fillColor: s.shapeFilled && shape.closed ? s.strokeColor : undefined,
        fillOpacity: s.shapeFilled && shape.closed ? s.fillOpacity : undefined,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
      return;
    }

    const brushStyle = (
      s.activeTool === 'pen' ||
      s.activeTool === 'brush' ||
      s.activeTool === 'pencil' ||
      s.activeTool === 'marker'
        ? s.activeTool
        : 'pen'
    ) as BrushStyle;

    dragRef.current = { type: 'draw', points: [snappedPt] };
    setLiveDraftStroke({
      id: 'draft',
      layerId: proj.activeLayerId,
      points: [snappedPt],
      color: s.strokeColor,
      width: s.strokeWidth,
      opacity: s.strokeOpacity,
      brushStyle,
      smoothing: s.smoothing,
      taper: s.taper,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
  };

  const handleResponderMove = (e: GestureResponderEvent) => {
    const s = stateRef.current;
    const proj = s.activeProject;
    if (!proj) return;

    const touches = e.nativeEvent.touches;
    if (touches && touches.length >= 2 && dragRef.current.type === 'pinch') {
      dragRef.current.maxTouches = Math.max(dragRef.current.maxTouches, touches.length);
      const t0 = touches[0];
      const t1 = touches[1];
      const d = Math.hypot(t1.pageX - t0.pageX, t1.pageY - t0.pageY);
      const mid = {
        x: (t0.pageX + t1.pageX) * 0.5,
        y: (t0.pageY + t1.pageY) * 0.5,
      };
      if (
        Math.abs(d - dragRef.current.startDist) > 12 ||
        Math.hypot(mid.x - dragRef.current.startMid.x, mid.y - dragRef.current.startMid.y) > 12
      ) {
        dragRef.current.moved = true;
      }
      const nextZoom = Math.max(
        0.25,
        Math.min(5, dragRef.current.startZoom * (d / dragRef.current.startDist))
      );
      setZoom(nextZoom);
      setPan({
        x: dragRef.current.startPan.x + (mid.x - dragRef.current.startMid.x),
        y: dragRef.current.startPan.y + (mid.y - dragRef.current.startMid.y),
      });
      return;
    }

    const drag = dragRef.current;
    if (drag.type === 'none') return;

    if (drag.type === 'pan') {
      const vp = toViewportPoint(e);
      setPan({
        x: drag.startPan.x + (vp.x - drag.startScreen.x),
        y: drag.startPan.y + (vp.y - drag.startScreen.y),
      });
      return;
    }

    const pt = toCanvasPoint(e);

    if (drag.type === 'eyedropper') {
      const visibleLayerSet = new Set(proj.layers.filter((l) => l.visible).map((l) => l.id));
      const hit = [...proj.strokes]
        .reverse()
        .find((st) => visibleLayerSet.has(st.layerId) && hitTestStroke(pt, st, 14 / s.effectiveScale));
      if (hit) {
        const pickedHex = hit.fillColor ?? hit.color;
        setStrokeColor(pickedHex);
        setEyedropPreview({ x: pt.x, y: pt.y, color: pickedHex });
      } else {
        setEyedropPreview((prev) => (prev ? { ...prev, x: pt.x, y: pt.y } : null));
      }
      return;
    }

    if (drag.type === 'erase') {
      setCursorCanvas({ x: pt.x, y: pt.y });
      const editableLayers = new Set(
        proj.layers.filter((l) => l.visible && !l.locked).map((l) => l.id)
      );
      const radius = s.eraserRadius / Math.max(0.4, s.effectiveScale);
      let stepChanged = false;
      const nextStrokes: VectorStroke[] = [];
      for (const st of drag.workingStrokes) {
        if (!editableLayers.has(st.layerId)) {
          nextStrokes.push(st);
          continue;
        }
        if (s.eraserMode === 'stroke') {
          if (hitTestStroke(pt, st, radius)) {
            stepChanged = true;
          } else {
            nextStrokes.push(st);
          }
        } else {
          const split = splitStrokeByEraser(st, pt, radius);
          if (split.changed) stepChanged = true;
          nextStrokes.push(...split.strokes);
        }
      }
      if (stepChanged) {
        drag.workingStrokes = nextStrokes;
        drag.changed = true;
        previewStrokesLive(nextStrokes);
      }
      return;
    }

    if (drag.type === 'nodeDrag') {
      const nextStrokes = drag.baseStrokes.map((st) =>
        st.id === drag.strokeId
          ? {
              ...st,
              points: deformStrokeAtNode(st.points, drag.pointIndex, pt.x, pt.y, s.warpRadius),
              updatedAt: Date.now(),
            }
          : st
      );
      drag.latestStrokes = nextStrokes;
      previewStrokesLive(nextStrokes);
      return;
    }

    if (drag.type === 'moveSelection') {
      const dx = pt.x - drag.startCanvas.x;
      const dy = pt.y - drag.startCanvas.y;
      if (Math.hypot(dx, dy) > 1) {
        drag.moved = true;
      }
      const idSet = new Set(drag.movingIds);
      const nextStrokes = translateStrokes(drag.baseStrokes, idSet, dx, dy);
      drag.latestStrokes = nextStrokes;
      previewStrokesLive(nextStrokes);
      return;
    }

    if (drag.type === 'scaleSelection') {
      const b = drag.baseBounds;
      const origW = Math.max(8, b.width);
      const origH = Math.max(8, b.height);
      const rawSx =
        drag.handle === 'tl' || drag.handle === 'bl'
          ? (drag.anchor.x - pt.x) / origW
          : (pt.x - drag.anchor.x) / origW;
      const rawSy =
        drag.handle === 'tl' || drag.handle === 'tr'
          ? (drag.anchor.y - pt.y) / origH
          : (pt.y - drag.anchor.y) / origH;

      const sx = s.shiftPressed ? Math.max(rawSx, rawSy) : rawSx;
      const sy = s.shiftPressed ? Math.max(rawSx, rawSy) : rawSy;
      const idSet = new Set(s.selectedStrokeIds);
      const nextStrokes = scaleStrokes(
        drag.baseStrokes,
        idSet,
        drag.anchor.x,
        drag.anchor.y,
        sx,
        sy
      );
      drag.latestStrokes = nextStrokes;
      previewStrokesLive(nextStrokes);
      return;
    }

    if (drag.type === 'rotateSelection') {
      const angle = Math.atan2(pt.y - drag.center.y, pt.x - drag.center.x);
      const delta = angle - drag.startAngle;
      const idSet = new Set(s.selectedStrokeIds);
      const nextStrokes = rotateStrokes(
        drag.baseStrokes,
        idSet,
        drag.center.x,
        drag.center.y,
        delta
      );
      drag.latestStrokes = nextStrokes;
      previewStrokesLive(nextStrokes);
      return;
    }

    if (drag.type === 'marquee') {
      drag.currentCanvas = pt;
      setMarqueeRect({
        minX: Math.min(drag.startCanvas.x, pt.x),
        minY: Math.min(drag.startCanvas.y, pt.y),
        maxX: Math.max(drag.startCanvas.x, pt.x),
        maxY: Math.max(drag.startCanvas.y, pt.y),
      });
      return;
    }

    if (drag.type === 'lasso') {
      const last = drag.points[drag.points.length - 1];
      if (dist(last, pt) >= 6) {
        drag.points.push(pt);
        setLassoPoints([...drag.points]);
      }
      return;
    }

    if (drag.type === 'shape') {
      const snappedPt = proj.snapToGrid ? snapPointToGrid(pt, proj.gridSize) : pt;
      drag.end = snappedPt;
      const shape = generateShapePoints(s.shapeKind, drag.start, snappedPt, s.shiftPressed);
      setLiveDraftStroke((prev) =>
        prev ? { ...prev, points: shape.points, closed: shape.closed } : null
      );
      return;
    }

    if (drag.type === 'draw') {
      const snappedPt = proj.snapToGrid ? snapPointToGrid(pt, proj.gridSize) : pt;
      const prevLast = drag.points[drag.points.length - 1];
      if (dist(prevLast, snappedPt) < 1.2) return;
      drag.points.push(snappedPt);
      const livePoints =
        s.smoothing > 0.15 && drag.points.length > 4
          ? smoothPoints(drag.points, s.smoothing * 0.65)
          : [...drag.points];
      setLiveDraftStroke((prev) => (prev ? { ...prev, points: livePoints } : null));
    }
  };

  const handleResponderRelease = () => {
    const s = stateRef.current;
    const proj = s.activeProject;
    const drag = dragRef.current;
    dragRef.current = { type: 'none' };
    setEyedropPreview(null);

    if (!proj) {
      setLiveDraftStroke(null);
      setMarqueeRect(null);
      setLassoPoints([]);
      return;
    }

    if (drag.type === 'pinch') {
      if (!drag.moved && Date.now() - drag.startTime < 280) {
        if (drag.maxTouches === 2) undo();
        else if (drag.maxTouches >= 3) redo();
      }
      return;
    }

    if (drag.type === 'eyedropper') {
      setActiveTool(s.previousDrawingTool);
      return;
    }

    if (drag.type === 'erase') {
      if (drag.changed) {
        commitCanvasChange(
          drag.workingStrokes,
          undefined,
          undefined,
          drag.baseStrokes,
          s.eraserMode === 'split' ? 'Split Erase' : 'Erase Stroke'
        );
      }
      return;
    }

    if (drag.type === 'nodeDrag') {
      if (drag.latestStrokes) {
        commitCanvasChange(drag.latestStrokes, undefined, undefined, drag.baseStrokes, 'Node Warp');
      }
      return;
    }

    if (drag.type === 'scaleSelection') {
      if (drag.latestStrokes) {
        commitCanvasChange(
          drag.latestStrokes,
          undefined,
          undefined,
          drag.baseStrokes,
          'Scale Selection'
        );
      }
      return;
    }

    if (drag.type === 'rotateSelection') {
      if (drag.latestStrokes) {
        commitCanvasChange(
          drag.latestStrokes,
          undefined,
          undefined,
          drag.baseStrokes,
          'Rotate Selection'
        );
      }
      return;
    }

    if (drag.type === 'moveSelection') {
      if (drag.moved && drag.latestStrokes) {
        commitCanvasChange(
          drag.latestStrokes,
          undefined,
          undefined,
          drag.baseStrokes,
          'Move Selection'
        );
      }
      return;
    }

    if (drag.type === 'marquee') {
      const rect = {
        minX: Math.min(drag.startCanvas.x, drag.currentCanvas.x),
        minY: Math.min(drag.startCanvas.y, drag.currentCanvas.y),
        maxX: Math.max(drag.startCanvas.x, drag.currentCanvas.x),
        maxY: Math.max(drag.startCanvas.y, drag.currentCanvas.y),
      };
      const editableLayers = new Set(
        proj.layers.filter((l) => l.visible && !l.locked).map((l) => l.id)
      );
      const found = strokesInRect(proj.strokes, rect, editableLayers).map((st) => st.id);
      if (s.shiftPressed) {
        setSelectedStrokeIds(Array.from(new Set([...s.selectedStrokeIds, ...found])));
      } else {
        setSelectedStrokeIds(found);
      }
      setMarqueeRect(null);
      return;
    }

    if (drag.type === 'lasso') {
      const editableLayers = new Set(
        proj.layers.filter((l) => l.visible && !l.locked).map((l) => l.id)
      );
      const found = strokesInLasso(proj.strokes, drag.points, editableLayers).map((st) => st.id);
      if (s.shiftPressed) {
        setSelectedStrokeIds(Array.from(new Set([...s.selectedStrokeIds, ...found])));
      } else {
        setSelectedStrokeIds(found);
      }
      setLassoPoints([]);
      return;
    }

    if (drag.type === 'shape') {
      setLiveDraftStroke(null);
      if (dist(drag.start, drag.end) < 3) return;
      const shape = generateShapePoints(s.shapeKind, drag.start, drag.end, s.shiftPressed);
      const now = Date.now();
      const newStroke: VectorStroke = {
        id: createId('stroke'),
        layerId: proj.activeLayerId,
        points: shape.points,
        closed: shape.closed,
        color: s.strokeColor,
        width: s.strokeWidth,
        opacity: s.strokeOpacity,
        brushStyle: s.shapeKind,
        smoothing: 0,
        taper: false,
        fillColor: s.shapeFilled && shape.closed ? s.strokeColor : undefined,
        fillOpacity: s.shapeFilled && shape.closed ? s.fillOpacity : undefined,
        createdAt: now,
        updatedAt: now,
      };
      const mirrors = generateMirroredStrokes(newStroke, proj.symmetry, proj.width, proj.height);
      const shapeLabel =
        s.shapeKind === 'line'
          ? 'Draw Line'
          : s.shapeKind === 'rect'
            ? 'Draw Rectangle'
            : 'Draw Ellipse';
      commitCanvasChange([...proj.strokes, newStroke, ...mirrors], undefined, undefined, undefined, shapeLabel);
      return;
    }

    if (drag.type === 'draw') {
      setLiveDraftStroke(null);
      if (drag.points.length === 0) return;

      const brushStyle = (
        s.activeTool === 'pen' ||
        s.activeTool === 'brush' ||
        s.activeTool === 'pencil' ||
        s.activeTool === 'marker'
          ? s.activeTool
          : 'pen'
      ) as BrushStyle;

      let finalPoints = smoothPoints(drag.points, s.smoothing);
      finalPoints = rdpSimplify(finalPoints, 0.45);
      let finalBrush = brushStyle;
      let closed = false;

      if (s.autoShapeSnap && finalPoints.length >= 3) {
        const snapped = detectAndSnapShape(finalPoints);
        if (snapped) {
          finalPoints = snapped.points;
          finalBrush = snapped.brushStyle;
          closed = snapped.closed;
          showNotice(`Auto-snapped to ${snapped.brushStyle}`);
        }
      }

      const now = Date.now();
      const newStroke: VectorStroke = {
        id: createId('stroke'),
        layerId: proj.activeLayerId,
        points: finalPoints,
        closed,
        color: s.strokeColor,
        width: s.strokeWidth,
        opacity: s.strokeOpacity,
        brushStyle: finalBrush,
        smoothing: s.smoothing,
        taper: s.taper,
        createdAt: now,
        updatedAt: now,
      };
      const mirrors = generateMirroredStrokes(newStroke, proj.symmetry, proj.width, proj.height);
      const label =
        finalBrush === 'brush'
          ? 'Brush Stroke'
          : finalBrush === 'pencil'
            ? 'Pencil Sketch'
            : finalBrush === 'marker'
              ? 'Marker Stroke'
              : 'Pen Stroke';
      commitCanvasChange([...proj.strokes, newStroke, ...mirrors], undefined, undefined, undefined, label);
    }
  };

  if (!activeProject) {
    return <View style={styles.workspace} />;
  }

  const theme = CANVAS_THEMES[activeProject.theme];
  const selectedIdSet = new Set(selectedStrokeIds);

  const liveMirrors =
    liveDraftStroke && activeProject.symmetry !== 'none'
      ? generateMirroredStrokes(
          liveDraftStroke,
          activeProject.symmetry,
          activeProject.width,
          activeProject.height
        )
      : [];

  const showBrushReticle =
    cursorCanvas !== null &&
    (activeTool === 'brush' ||
      activeTool === 'pen' ||
      activeTool === 'pencil' ||
      activeTool === 'marker');

  return (
    <View
      ref={containerRef}
      style={styles.workspace}
      onLayout={handleLayout}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={handleResponderGrant}
      onResponderMove={handleResponderMove}
      onResponderRelease={handleResponderRelease}
      onResponderTerminate={handleResponderRelease}
    >
      {/* Transformed Artboard positioned accurately inside viewport */}
      <View
        pointerEvents="none"
        style={[
          styles.artboardFrame,
          {
            width: docWidth * effectiveScale,
            height: docHeight * effectiveScale,
            left: artOriginX,
            top: artOriginY,
            backgroundColor: theme.background,
            transform: mirrorView ? [{ scaleX: -1 }] : undefined,
          },
        ]}
      >
        {/* Local Reference Image Overlay (never included in clean exports) */}
        {referenceImage && referenceImage.visible && (
          <Image
            source={{ uri: referenceImage.uri }}
            resizeMode="contain"
            style={[
              styles.referenceImage,
              {
                opacity: referenceImage.opacity,
                transform: referenceImage.flipX ? [{ scaleX: -1 }] : undefined,
              },
            ]}
          />
        )}

        <Svg
          width={docWidth * effectiveScale}
          height={docHeight * effectiveScale}
          viewBox={`0 0 ${docWidth} ${docHeight}`}
        >
          {/* Grids */}
          <Defs>
            <Pattern
              id="gridDots"
              width={activeProject.gridSize}
              height={activeProject.gridSize}
              patternUnits="userSpaceOnUse"
            >
              <Circle
                cx={activeProject.gridSize * 0.5}
                cy={activeProject.gridSize * 0.5}
                r={1.3}
                fill={theme.gridColor}
              />
            </Pattern>
            <Pattern
              id="gridSquare"
              width={activeProject.gridSize}
              height={activeProject.gridSize}
              patternUnits="userSpaceOnUse"
            >
              <Path
                d={`M ${activeProject.gridSize} 0 L 0 0 0 ${activeProject.gridSize}`}
                fill="none"
                stroke={theme.gridColor}
                strokeWidth={1}
              />
            </Pattern>
            <Pattern
              id="gridBlueprint"
              width={activeProject.gridSize * 4}
              height={activeProject.gridSize * 4}
              patternUnits="userSpaceOnUse"
            >
              <Rect
                width={activeProject.gridSize * 4}
                height={activeProject.gridSize * 4}
                fill="url(#gridSquare)"
              />
              <Path
                d={`M ${activeProject.gridSize * 4} 0 L 0 0 0 ${activeProject.gridSize * 4}`}
                fill="none"
                stroke={theme.majorGridColor}
                strokeWidth={1.6}
              />
            </Pattern>
          </Defs>

          {activeProject.gridStyle === 'dots' && (
            <Rect width={docWidth} height={docHeight} fill="url(#gridDots)" />
          )}
          {activeProject.gridStyle === 'square' && (
            <Rect width={docWidth} height={docHeight} fill="url(#gridSquare)" />
          )}
          {activeProject.gridStyle === 'blueprint' && (
            <Rect width={docWidth} height={docHeight} fill="url(#gridBlueprint)" />
          )}
          {activeProject.gridStyle === 'thirds' && (
            <G>
              <Line
                x1={docWidth / 3}
                y1={0}
                x2={docWidth / 3}
                y2={docHeight}
                stroke={theme.majorGridColor}
                strokeWidth={1.5}
                strokeDasharray="8 6"
              />
              <Line
                x1={(docWidth * 2) / 3}
                y1={0}
                x2={(docWidth * 2) / 3}
                y2={docHeight}
                stroke={theme.majorGridColor}
                strokeWidth={1.5}
                strokeDasharray="8 6"
              />
              <Line
                x1={0}
                y1={docHeight / 3}
                x2={docWidth}
                y2={docHeight / 3}
                stroke={theme.majorGridColor}
                strokeWidth={1.5}
                strokeDasharray="8 6"
              />
              <Line
                x1={0}
                y1={(docHeight * 2) / 3}
                x2={docWidth}
                y2={(docHeight * 2) / 3}
                stroke={theme.majorGridColor}
                strokeWidth={1.5}
                strokeDasharray="8 6"
              />
            </G>
          )}

          {/* Symmetry Axes */}
          {(activeProject.symmetry === 'vertical' || activeProject.symmetry === 'quad') && (
            <Line
              x1={docWidth * 0.5}
              y1={0}
              x2={docWidth * 0.5}
              y2={docHeight}
              stroke={theme.symmetryColor}
              strokeWidth={1.8}
              strokeDasharray="10 6"
            />
          )}
          {(activeProject.symmetry === 'horizontal' || activeProject.symmetry === 'quad') && (
            <Line
              x1={0}
              y1={docHeight * 0.5}
              x2={docWidth}
              y2={docHeight * 0.5}
              stroke={theme.symmetryColor}
              strokeWidth={1.8}
              strokeDasharray="10 6"
            />
          )}

          {/* Visible Layers and Strokes */}
          {visibleLayers.map((layer) => {
            const list = strokesByLayer.get(layer.id) ?? [];
            return (
              <G key={layer.id} opacity={layer.opacity}>
                {list.map((stroke) => {
                  const render = buildStrokeRenderData(stroke);
                  if (!render.d) return null;
                  const isSelected = selectedIdSet.has(stroke.id);
                  return (
                    <G key={stroke.id}>
                      {isSelected && (
                        <Path
                          d={render.d}
                          fill="none"
                          stroke={UI_COLORS.selection}
                          strokeWidth={Math.max(4, stroke.width + 6)}
                          strokeOpacity={0.35}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      )}
                      {render.mode === 'fill' ? (
                        <Path d={render.d} fill={stroke.color} fillOpacity={render.opacity} />
                      ) : (
                        <>
                          {render.fillColor && (
                            <Path
                              d={render.d}
                              fill={render.fillColor}
                              fillOpacity={render.fillOpacity ?? render.opacity}
                              stroke="none"
                            />
                          )}
                          {render.secondaryPass && (
                            <Path
                              d={render.d}
                              fill="none"
                              stroke={stroke.color}
                              strokeWidth={render.secondaryPass.strokeWidth}
                              strokeOpacity={render.secondaryPass.opacity}
                              strokeLinecap={render.lineCap}
                              strokeLinejoin={render.lineJoin}
                              strokeDasharray={render.secondaryPass.dashArray}
                            />
                          )}
                          <Path
                            d={render.d}
                            fill="none"
                            stroke={stroke.color}
                            strokeWidth={render.strokeWidth}
                            strokeOpacity={render.opacity}
                            strokeLinecap={render.lineCap}
                            strokeLinejoin={render.lineJoin}
                            strokeDasharray={render.dashArray}
                          />
                        </>
                      )}
                    </G>
                  );
                })}
              </G>
            );
          })}

          {/* Active Draft Stroke + Symmetry Mirrors */}
          {liveDraftStroke &&
            [liveDraftStroke, ...liveMirrors].map((draft, idx) => {
              const render = buildStrokeRenderData(draft);
              if (!render.d) return null;
              return render.mode === 'fill' ? (
                <Path
                  key={`draft-${idx}`}
                  d={render.d}
                  fill={draft.color}
                  fillOpacity={render.opacity}
                />
              ) : (
                <G key={`draft-${idx}`}>
                  {render.fillColor && (
                    <Path
                      d={render.d}
                      fill={render.fillColor}
                      fillOpacity={render.fillOpacity ?? render.opacity}
                      stroke="none"
                    />
                  )}
                  {render.secondaryPass && (
                    <Path
                      d={render.d}
                      fill="none"
                      stroke={draft.color}
                      strokeWidth={render.secondaryPass.strokeWidth}
                      strokeOpacity={render.secondaryPass.opacity}
                      strokeLinecap={render.lineCap}
                      strokeLinejoin={render.lineJoin}
                      strokeDasharray={render.secondaryPass.dashArray}
                    />
                  )}
                  <Path
                    d={render.d}
                    fill="none"
                    stroke={draft.color}
                    strokeWidth={render.strokeWidth}
                    strokeOpacity={render.opacity}
                    strokeLinecap={render.lineCap}
                    strokeLinejoin={render.lineJoin}
                    strokeDasharray={render.dashArray}
                  />
                </G>
              );
            })}

          {/* Selection Bounding Box & Transform Handles */}
          {activeTool === 'select' && selectionBounds && (
            <G>
              <Rect
                x={selectionBounds.minX}
                y={selectionBounds.minY}
                width={selectionBounds.width}
                height={selectionBounds.height}
                fill={UI_COLORS.selectionFill}
                stroke={UI_COLORS.selection}
                strokeWidth={1.6 / effectiveScale}
                strokeDasharray={`${6 / effectiveScale} ${4 / effectiveScale}`}
              />
              <Line
                x1={selectionBounds.cx}
                y1={selectionBounds.minY}
                x2={selectionBounds.cx}
                y2={selectionBounds.minY - 28 / effectiveScale}
                stroke={UI_COLORS.selection}
                strokeWidth={1.6 / effectiveScale}
              />
              <Circle
                cx={selectionBounds.cx}
                cy={selectionBounds.minY - 28 / effectiveScale}
                r={6.5 / effectiveScale}
                fill="#0B0E14"
                stroke={UI_COLORS.selection}
                strokeWidth={2 / effectiveScale}
              />
              {[
                { x: selectionBounds.minX, y: selectionBounds.minY },
                { x: selectionBounds.maxX, y: selectionBounds.minY },
                { x: selectionBounds.minX, y: selectionBounds.maxY },
                { x: selectionBounds.maxX, y: selectionBounds.maxY },
              ].map((corner, idx) => (
                <Rect
                  key={`handle-${idx}`}
                  x={corner.x - 5.5 / effectiveScale}
                  y={corner.y - 5.5 / effectiveScale}
                  width={11 / effectiveScale}
                  height={11 / effectiveScale}
                  rx={2 / effectiveScale}
                  fill="#FFFFFF"
                  stroke={UI_COLORS.selection}
                  strokeWidth={2 / effectiveScale}
                />
              ))}
            </G>
          )}

          {/* Node Warp Edit Control Handles */}
          {activeTool === 'nodeEdit' && activeNodeStroke && (
            <G>
              <Path
                d={pointsToSmoothSvgPath(activeNodeStroke.points, activeNodeStroke.closed)}
                fill="none"
                stroke={UI_COLORS.selection}
                strokeWidth={1.5 / effectiveScale}
                strokeDasharray={`${4 / effectiveScale} ${4 / effectiveScale}`}
              />
              {controlNodes.map((n) => (
                <Circle
                  key={`node-${n.pointIndex}`}
                  cx={n.x}
                  cy={n.y}
                  r={6.5 / effectiveScale}
                  fill="#0B0E14"
                  stroke={UI_COLORS.selection}
                  strokeWidth={2.2 / effectiveScale}
                />
              ))}
            </G>
          )}

          {/* Box Selection Marquee */}
          {marqueeRect && (
            <Rect
              x={marqueeRect.minX}
              y={marqueeRect.minY}
              width={Math.max(1, marqueeRect.maxX - marqueeRect.minX)}
              height={Math.max(1, marqueeRect.maxY - marqueeRect.minY)}
              fill={UI_COLORS.selectionFill}
              stroke={UI_COLORS.selection}
              strokeWidth={1.5 / effectiveScale}
              strokeDasharray={`${5 / effectiveScale} ${3 / effectiveScale}`}
            />
          )}

          {/* Freehand Lasso Selection Polygon */}
          {lassoPoints.length >= 2 && (
            <Polygon
              points={lassoPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
              fill={UI_COLORS.selectionFill}
              stroke={UI_COLORS.selection}
              strokeWidth={1.6 / effectiveScale}
              strokeDasharray={`${5 / effectiveScale} ${3 / effectiveScale}`}
            />
          )}

          {/* Precision Eraser Radius Cursor */}
          {activeTool === 'eraser' && cursorCanvas && (
            <Circle
              cx={cursorCanvas.x}
              cy={cursorCanvas.y}
              r={eraserRadius / Math.max(0.4, effectiveScale)}
              fill="rgba(239, 68, 68, 0.12)"
              stroke="#EF4444"
              strokeWidth={1.6 / effectiveScale}
              strokeDasharray={`${4 / effectiveScale} ${3 / effectiveScale}`}
            />
          )}

          {/* Live Brush Diameter Reticle */}
          {showBrushReticle && cursorCanvas && (
            <Circle
              cx={cursorCanvas.x}
              cy={cursorCanvas.y}
              r={Math.max(2, strokeWidth * 0.5)}
              fill="none"
              stroke={strokeColor}
              strokeOpacity={0.7}
              strokeWidth={1.2 / effectiveScale}
            />
          )}

          {/* Eyedropper Loupe */}
          {eyedropPreview && (
            <Circle
              cx={eyedropPreview.x}
              cy={eyedropPreview.y - 28 / effectiveScale}
              r={14 / effectiveScale}
              fill={eyedropPreview.color}
              stroke="#FFFFFF"
              strokeWidth={2.5 / effectiveScale}
            />
          )}
        </Svg>
      </View>

      {/* Canvas Hint Badge (bottom-left) */}
      <View pointerEvents="none" style={styles.hintPill}>
        <Text style={styles.hintText}>
          {activeProject.width}×{activeProject.height}
          {mirrorView ? ' • MIRRORED VIEW' : ''} •{' '}
          {activeTool === 'eraser'
            ? eraserMode === 'split'
              ? 'Eraser: Precision Segment Split'
              : 'Eraser: Whole Stroke'
            : activeTool === 'fill'
              ? 'Bucket Fill: Tap inside closed shape or loop'
              : activeTool === 'nodeEdit'
                ? 'Node Warp: Tap a stroke, drag cyan nodes to bend'
                : activeTool === 'select'
                  ? selectedStrokeIds.length > 0
                    ? `${selectedStrokeIds.length} selected — drag, scale, rotate, flip, or recolor`
                    : selectionMode === 'lasso'
                      ? 'Lasso Select: Circle strokes to edit'
                      : 'Tap stroke or drag box to edit'
                  : layerStateSets.editable.has(activeProject.activeLayerId)
                    ? `Layer: ${activeProject.layers.find((l) => l.id === activeProject.activeLayerId)?.name ?? ''}`
                    : 'Active layer locked or hidden'}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  workspace: {
    flex: 1,
    backgroundColor: '#07090E',
    overflow: 'hidden',
    position: 'relative',
  },
  artboardFrame: {
    position: 'absolute',
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#2A3548',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.55,
    shadowRadius: 28,
    elevation: 12,
    overflow: 'hidden',
  },
  referenceImage: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
  },
  hintPill: {
    position: 'absolute',
    bottom: 10,
    left: 12,
    backgroundColor: 'rgba(19, 24, 34, 0.85)',
    borderWidth: 1,
    borderColor: UI_COLORS.border,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  hintText: {
    color: UI_COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
});
