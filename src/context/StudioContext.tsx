import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Platform } from 'react-native';
import { CANVAS_PRESETS, CANVAS_THEMES } from '../constants/studioTheme';
import { ARTIST_TEMPLATES } from '../data/artistTemplates';
import {
  cloneStrokesForPaste,
  closeStrokeLoop,
  createId,
  detectAndSnapShape,
  flipStrokes,
  rdpSimplify,
  smoothPoints,
  straightenPoints,
} from '../engine/geometry';
import {
  appendProvenanceCheckpoint,
  initializeProjectProvenance,
} from '../services/provenanceService';
import {
  deleteProject,
  disableVaultPassphrase,
  enableVaultPassphrase,
  getActiveProjectId,
  getVaultMeta,
  importEncryptedVaultBundle,
  listProjectSummaries,
  listUnlockedProjectSummaries,
  loadProject,
  saveProject,
  setActiveProjectId,
  setVaultAutoLockMinutes,
  unlockVaultWithPassphrase,
  VaultMeta,
} from '../services/vaultStorage';
import {
  BrushStyle,
  CanvasPreset,
  EraserMode,
  HistoryEntrySummary,
  Layer,
  ProjectDocument,
  ProjectSummary,
  ReferenceImageOverlay,
  SelectionMode,
  ShapeKind,
  ToolType,
  VectorStroke,
} from '../types/studio';

interface HistorySnapshot {
  label: string;
  timestamp: number;
  layers: Layer[];
  strokes: VectorStroke[];
  activeLayerId: string;
}

const MAX_HISTORY = 120;

async function buildBlankDocument(
  preset: CanvasPreset = CANVAS_PRESETS[0],
  title = 'Untitled Studio Sheet',
  authorAlias = 'Local Artist'
): Promise<ProjectDocument> {
  const now = new Date().toISOString();
  const baseLayerId = createId('layer');
  const draft: ProjectDocument = {
    id: createId('proj'),
    version: 1,
    title,
    authorAlias,
    width: preset.width,
    height: preset.height,
    theme: preset.theme,
    gridStyle: 'dots',
    symmetry: 'none',
    snapToGrid: false,
    gridSize: 25,
    layers: [
      {
        id: baseLayerId,
        name: 'Sketch Layer 1',
        visible: true,
        locked: false,
        opacity: 1,
      },
    ],
    strokes: [],
    activeLayerId: baseLayerId,
    createdAt: now,
    updatedAt: now,
    provenance: {
      genesisHash: '',
      checkpoints: [],
    },
  };
  return initializeProjectProvenance(draft);
}

interface StudioContextValue {
  isReady: boolean;
  vaultMeta: VaultMeta;
  isVaultLocked: boolean;
  vaultKey: Uint8Array | null;
  projects: ProjectSummary[];
  activeProject: ProjectDocument | null;
  statusBanner: string | null;
  showNotice: (message: string) => void;

  // Vault security
  setupVaultPassphrase: (passphrase: string) => Promise<void>;
  unlockVault: (passphrase: string) => Promise<void>;
  lockVault: () => void;
  disableVaultLock: () => Promise<void>;
  updateAutoLockMinutes: (minutes: 0 | 5 | 15 | 30) => Promise<void>;
  touchActivity: () => void;

  // Project management
  createNewProject: (preset: CanvasPreset, title?: string, authorAlias?: string) => Promise<void>;
  createProjectFromTemplate: (
    preset: CanvasPreset,
    templateId: string,
    title?: string,
    authorAlias?: string
  ) => Promise<void>;
  applyTemplateToCanvas: (templateId: string, mode: 'locked-guide' | 'editable') => void;
  openProject: (id: string) => Promise<void>;
  duplicateProjectById: (id: string) => Promise<void>;
  deleteProjectById: (id: string) => Promise<void>;
  importBundleToVault: (rawJson: string, passphrase: string) => Promise<void>;
  updateProjectSettings: (
    patch: Partial<
      Pick<
        ProjectDocument,
        'title' | 'authorAlias' | 'theme' | 'gridStyle' | 'symmetry' | 'snapToGrid' | 'gridSize'
      >
    >
  ) => void;
  stampCheckpoint: (label: string) => Promise<void>;

  // Tool state
  activeTool: ToolType;
  setActiveTool: (tool: ToolType) => void;
  previousDrawingTool: ToolType;
  selectionMode: SelectionMode;
  setSelectionMode: (mode: SelectionMode) => void;
  warpRadius: number;
  setWarpRadius: (radius: number) => void;
  shapeKind: ShapeKind;
  setShapeKind: (kind: ShapeKind) => void;
  shapeFilled: boolean;
  setShapeFilled: (filled: boolean) => void;
  fillOpacity: number;
  setFillOpacity: (opacity: number) => void;
  eraserMode: EraserMode;
  setEraserMode: (mode: EraserMode) => void;
  eraserRadius: number;
  setEraserRadius: (radius: number) => void;
  strokeColor: string;
  setStrokeColor: (hex: string) => void;
  recentColors: string[];
  strokeWidth: number;
  setStrokeWidth: (w: number) => void;
  strokeOpacity: number;
  setStrokeOpacity: (opacity: number) => void;
  smoothing: number;
  setSmoothing: (val: number) => void;
  taper: boolean;
  setTaper: (taper: boolean) => void;
  autoShapeSnap: boolean;
  setAutoShapeSnap: (snap: boolean) => void;

  // Viewport & Reference Overlay
  zoom: number;
  setZoom: (z: number | ((prev: number) => number)) => void;
  pan: { x: number; y: number };
  setPan: (
    p:
      | { x: number; y: number }
      | ((prev: { x: number; y: number }) => { x: number; y: number })
  ) => void;
  mirrorView: boolean;
  setMirrorView: (flip: boolean | ((prev: boolean) => boolean)) => void;
  resetViewport: () => void;
  referenceImage: ReferenceImageOverlay | null;
  setReferenceImage: (
    ref:
      | ReferenceImageOverlay
      | null
      | ((prev: ReferenceImageOverlay | null) => ReferenceImageOverlay | null)
  ) => void;

  // History & Canvas Mutations
  canUndo: boolean;
  canRedo: boolean;
  undoCount: number;
  redoCount: number;
  undoHistory: HistoryEntrySummary[];
  undo: () => void;
  redo: () => void;
  jumpToUndoIndex: (index: number) => void;
  commitCanvasChange: (
    nextStrokes: VectorStroke[],
    nextLayers?: Layer[],
    nextActiveLayerId?: string,
    baselineStrokes?: VectorStroke[],
    actionLabel?: string
  ) => void;
  previewStrokesLive: (nextStrokes: VectorStroke[]) => void;

  // Selection & Correction
  selectedStrokeIds: string[];
  setSelectedStrokeIds: (ids: string[]) => void;
  clearSelection: () => void;
  selectAllInActiveLayer: () => void;
  applyStyleToSelected: (
    patch: Partial<Pick<VectorStroke, 'color' | 'width' | 'opacity' | 'brushStyle' | 'fillColor' | 'fillOpacity'>>
  ) => void;
  smoothSelectedStrokes: () => void;
  straightenSelectedStrokes: () => void;
  snapSelectedToShapes: () => void;
  flipSelectedStrokes: (axis: 'x' | 'y') => void;
  closeSelectedLoops: () => void;
  toggleFillSelectedStrokes: () => void;
  duplicateSelectedStrokes: () => void;
  clipboardCount: number;
  copySelectedStrokes: () => Promise<void>;
  cutSelectedStrokes: () => Promise<void>;
  pasteStrokes: (inPlace?: boolean) => Promise<void>;
  deleteSelectedStrokes: () => void;
  moveSelectedToLayer: (layerId: string) => void;
  reorderSelectedStrokes: (direction: 'front' | 'back') => void;

  // Layers
  setActiveLayerId: (id: string) => void;
  addLayer: () => void;
  renameLayer: (id: string, name: string) => void;
  toggleLayerVisible: (id: string) => void;
  toggleLayerLocked: (id: string) => void;
  setLayerOpacity: (id: string, opacity: number) => void;
  moveLayer: (id: string, direction: 'up' | 'down') => void;
  duplicateLayer: (id: string) => void;
  mergeLayerDown: (id: string) => void;
  clearActiveLayer: () => void;
  deleteLayer: (id: string) => void;
}

const StudioContext = createContext<StudioContextValue | null>(null);

export const StudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isReady, setIsReady] = useState(false);
  const [vaultMeta, setVaultMeta] = useState<VaultMeta>({ lockEnabled: false, autoLockMinutes: 0 });
  const [vaultKey, setVaultKey] = useState<Uint8Array | null>(null);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [activeProject, setActiveProject] = useState<ProjectDocument | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const [undoStack, setUndoStack] = useState<HistorySnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<HistorySnapshot[]>([]);
  const [selectedStrokeIds, setSelectedStrokeIds] = useState<string[]>([]);
  const [clipboardStrokes, setClipboardStrokes] = useState<VectorStroke[]>([]);
  const pasteStepRef = useRef<number>(1);

  // Tool State
  const [activeTool, setActiveToolState] = useState<ToolType>('brush');
  const [previousDrawingTool, setPreviousDrawingTool] = useState<ToolType>('brush');
  const [selectionMode, setSelectionMode] = useState<SelectionMode>('box');
  const [warpRadius, setWarpRadius] = useState<number>(0.32);
  const [shapeKind, setShapeKind] = useState<ShapeKind>('line');
  const [shapeFilled, setShapeFilled] = useState<boolean>(false);
  const [fillOpacity, setFillOpacity] = useState<number>(0.85);
  const [eraserMode, setEraserMode] = useState<EraserMode>('split');
  const [eraserRadius, setEraserRadius] = useState<number>(18);
  const [strokeColor, setStrokeColorState] = useState<string>('#F8FAFC');
  const [recentColors, setRecentColors] = useState<string[]>([
    '#F8FAFC',
    '#38BDF8',
    '#F43F5E',
    '#FACC15',
    '#22C55E',
    '#818CF8',
  ]);
  const [strokeWidth, setStrokeWidth] = useState<number>(5);
  const [strokeOpacity, setStrokeOpacity] = useState<number>(1);
  const [smoothing, setSmoothing] = useState<number>(0.45);
  const [taper, setTaper] = useState<boolean>(true);
  const [autoShapeSnap, setAutoShapeSnap] = useState<boolean>(false);

  // Viewport & Reference Overlay
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [mirrorView, setMirrorView] = useState<boolean>(false);
  const [referenceImage, setReferenceImage] = useState<ReferenceImageOverlay | null>(null);

  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showNotice = useCallback((message: string) => {
    setStatusBanner(message);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => {
      setStatusBanner(null);
    }, 2800);
  }, []);

  const triggerHaptic = useCallback((style: 'light' | 'medium' = 'light') => {
    if (Platform.OS === 'web') return;
    import('expo-haptics')
      .then((Haptics) => {
        if (style === 'medium') {
          return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        }
        return Haptics.selectionAsync();
      })
      .catch(() => {});
  }, []);

  const setActiveTool = useCallback((next: ToolType) => {
    if (
      next === 'pen' ||
      next === 'brush' ||
      next === 'pencil' ||
      next === 'marker' ||
      next === 'shape' ||
      next === 'fill'
    ) {
      setPreviousDrawingTool(next);
    }
    if (next !== 'select' && next !== 'nodeEdit') {
      setSelectedStrokeIds([]);
    }
    setActiveToolState(next);
  }, []);

  const setStrokeColor = useCallback((hex: string) => {
    const upper = hex.toUpperCase();
    setStrokeColorState(upper);
    setRecentColors((prev) => [upper, ...prev.filter((c) => c !== upper)].slice(0, 10));
  }, []);

  const resetViewport = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const lockVault = useCallback(() => {
    if (!vaultMeta.lockEnabled) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    setVaultKey(null);
    setActiveProject(null);
    setUndoStack([]);
    setRedoStack([]);
    setSelectedStrokeIds([]);
    listProjectSummaries().then((list) => {
      setProjects(
        list.map((p) => ({ ...p, title: 'Protected Artwork', previewStrokes: [] }))
      );
    });
  }, [vaultMeta.lockEnabled]);

  const touchActivity = useCallback(() => {
    if (idleTimerRef.current) {
      clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    const mins = vaultMeta.autoLockMinutes ?? 0;
    if (vaultMeta.lockEnabled && vaultKey && mins > 0) {
      idleTimerRef.current = setTimeout(() => {
        lockVault();
      }, mins * 60 * 1000);
    }
  }, [lockVault, vaultKey, vaultMeta.autoLockMinutes, vaultMeta.lockEnabled]);

  useEffect(() => {
    touchActivity();
    return () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    };
  }, [touchActivity]);

  const schedulePersist = useCallback((doc: ProjectDocument, key: Uint8Array | null) => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(async () => {
      try {
        await saveProject(doc, key);
        await setActiveProjectId(doc.id);
        const refreshed = await listUnlockedProjectSummaries(key);
        setProjects(refreshed);
      } catch (err) {
        console.warn('Local vault autosave error:', err);
      }
    }, 220);
  }, []);

  // Initial local bootstrap
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const meta = await getVaultMeta();
        if (!mounted) return;
        setVaultMeta(meta);

        const summaries = await listProjectSummaries();
        if (!mounted) return;

        if (meta.lockEnabled) {
          setProjects(summaries);
          setIsReady(true);
          return;
        }

        const activeId = await getActiveProjectId();
        let loaded: ProjectDocument | null = null;
        if (activeId) {
          loaded = await loadProject(activeId, null);
        }
        if (!loaded && summaries.length > 0) {
          loaded = await loadProject(summaries[0].id, null);
        }
        if (!loaded) {
          loaded = await buildBlankDocument(CANVAS_PRESETS[0], 'Untitled Studio Sheet');
          await saveProject(loaded, null);
          await setActiveProjectId(loaded.id);
        }

        if (!mounted) return;
        setActiveProject(loaded);
        setStrokeColorState(CANVAS_THEMES[loaded.theme].defaultInk);
        setProjects(await listUnlockedProjectSummaries(null));
        setIsReady(true);
      } catch (err) {
        console.warn('Vault initialization error:', err);
        const fallback = await buildBlankDocument();
        if (mounted) {
          setActiveProject(fallback);
          setIsReady(true);
        }
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  const isVaultLocked = vaultMeta.lockEnabled && vaultKey === null;

  const setupVaultPassphrase = useCallback(
    async (passphrase: string) => {
      const key = await enableVaultPassphrase(passphrase);
      setVaultKey(key);
      const nextMeta = await getVaultMeta();
      setVaultMeta(nextMeta);
      if (activeProject) {
        await saveProject(activeProject, key);
      }
      setProjects(await listUnlockedProjectSummaries(key));
      showNotice('Vault encrypted locally with AES-256-GCM');
    },
    [activeProject, showNotice]
  );

  const unlockVault = useCallback(
    async (passphrase: string) => {
      const key = await unlockVaultWithPassphrase(passphrase);
      setVaultKey(key);
      const unlockedList = await listUnlockedProjectSummaries(key);
      setProjects(unlockedList);

      const activeId = await getActiveProjectId();
      let doc: ProjectDocument | null = null;
      if (activeId) {
        doc = await loadProject(activeId, key);
      }
      if (!doc && unlockedList.length > 0) {
        doc = await loadProject(unlockedList[0].id, key);
      }
      if (!doc) {
        doc = await buildBlankDocument(CANVAS_PRESETS[0], 'Untitled Studio Sheet');
        await saveProject(doc, key);
        await setActiveProjectId(doc.id);
        setProjects(await listUnlockedProjectSummaries(key));
      }

      setActiveProject(doc);
      setUndoStack([]);
      setRedoStack([]);
      setSelectedStrokeIds([]);
      setStrokeColorState(CANVAS_THEMES[doc.theme].defaultInk);
      showNotice('Vault unlocked locally');
    },
    [showNotice]
  );

  const disableVaultLock = useCallback(async () => {
    if (!vaultKey) {
      throw new Error('Unlock vault before disabling passphrase lock');
    }
    await disableVaultPassphrase(vaultKey);
    setVaultKey(null);
    setVaultMeta({ lockEnabled: false, autoLockMinutes: 0 });
    if (activeProject) {
      await saveProject(activeProject, null);
    }
    setProjects(await listUnlockedProjectSummaries(null));
    showNotice('Vault passphrase lock removed');
  }, [activeProject, showNotice, vaultKey]);

  const updateAutoLockMinutes = useCallback(
    async (minutes: 0 | 5 | 15 | 30) => {
      const next = await setVaultAutoLockMinutes(minutes);
      setVaultMeta(next);
      showNotice(
        minutes === 0 ? 'Auto-lock disabled' : `Auto-lock set to ${minutes} min of inactivity`
      );
    },
    [showNotice]
  );

  const createNewProject = useCallback(
    async (preset: CanvasPreset, title?: string, authorAlias?: string) => {
      const doc = await buildBlankDocument(
        preset,
        title?.trim() || `${preset.name} Sheet`,
        authorAlias?.trim() || activeProject?.authorAlias || 'Local Artist'
      );
      const key = vaultMeta.lockEnabled ? vaultKey : null;
      await saveProject(doc, key);
      await setActiveProjectId(doc.id);
      setActiveProject(doc);
      setUndoStack([]);
      setRedoStack([]);
      setSelectedStrokeIds([]);
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setMirrorView(false);
      setStrokeColorState(CANVAS_THEMES[doc.theme].defaultInk);
      setProjects(await listUnlockedProjectSummaries(key));
      showNotice(`Created "${doc.title}" locally`);
    },
    [activeProject?.authorAlias, showNotice, vaultKey, vaultMeta.lockEnabled]
  );

  const createProjectFromTemplate = useCallback(
    async (preset: CanvasPreset, templateId: string, title?: string, authorAlias?: string) => {
      const tpl = ARTIST_TEMPLATES.find((t) => t.id === templateId);
      if (!tpl) {
        await createNewProject(preset, title, authorAlias);
        return;
      }

      const now = new Date().toISOString();
      const guideLayerId = createId('layer');
      const sketchLayerId = createId('layer');
      const guideStrokes = tpl.buildStrokes(
        preset.width,
        preset.height,
        guideLayerId,
        tpl.recommendedColor
      );

      const draft: ProjectDocument = {
        id: createId('proj'),
        version: 1,
        title: title?.trim() || `${tpl.name} Sheet`,
        authorAlias: authorAlias?.trim() || activeProject?.authorAlias || 'Local Artist',
        width: preset.width,
        height: preset.height,
        theme: preset.theme,
        gridStyle: 'dots',
        symmetry: 'none',
        snapToGrid: false,
        gridSize: 25,
        layers: [
          {
            id: guideLayerId,
            name: `Guide: ${tpl.name}`,
            visible: true,
            locked: true,
            opacity: 0.48,
          },
          {
            id: sketchLayerId,
            name: 'Sketch Layer 1',
            visible: true,
            locked: false,
            opacity: 1,
          },
        ],
        strokes: guideStrokes,
        activeLayerId: sketchLayerId,
        createdAt: now,
        updatedAt: now,
        provenance: { genesisHash: '', checkpoints: [] },
      };

      const doc = await initializeProjectProvenance(draft);
      const key = vaultMeta.lockEnabled ? vaultKey : null;
      await saveProject(doc, key);
      await setActiveProjectId(doc.id);
      setActiveProject(doc);
      setUndoStack([]);
      setRedoStack([]);
      setSelectedStrokeIds([]);
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setMirrorView(false);
      setStrokeColorState(CANVAS_THEMES[doc.theme].defaultInk);
      setProjects(await listUnlockedProjectSummaries(key));
      showNotice(`Started "${doc.title}" with ${tpl.name} guide`);
    },
    [activeProject?.authorAlias, createNewProject, showNotice, vaultKey, vaultMeta.lockEnabled]
  );

  const openProject = useCallback(
    async (id: string) => {
      const key = vaultMeta.lockEnabled ? vaultKey : null;
      const doc = await loadProject(id, key);
      if (!doc) {
        showNotice('Unlock vault to open encrypted project');
        return;
      }
      await setActiveProjectId(doc.id);
      setActiveProject(doc);
      setUndoStack([]);
      setRedoStack([]);
      setSelectedStrokeIds([]);
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setMirrorView(false);
      setStrokeColorState(CANVAS_THEMES[doc.theme].defaultInk);
    },
    [showNotice, vaultKey, vaultMeta.lockEnabled]
  );

  const duplicateProjectById = useCallback(
    async (id: string) => {
      const key = vaultMeta.lockEnabled ? vaultKey : null;
      const source = await loadProject(id, key);
      if (!source) return;
      const now = new Date().toISOString();
      const copyBase: ProjectDocument = {
        ...source,
        id: createId('proj'),
        title: `${source.title} (Copy)`,
        createdAt: now,
        updatedAt: now,
      };
      const copy = await initializeProjectProvenance(copyBase);
      await saveProject(copy, key);
      setProjects(await listUnlockedProjectSummaries(key));
      showNotice(`Duplicated "${source.title}"`);
    },
    [showNotice, vaultKey, vaultMeta.lockEnabled]
  );

  const deleteProjectById = useCallback(
    async (id: string) => {
      const key = vaultMeta.lockEnabled ? vaultKey : null;
      await deleteProject(id);
      const remaining = await listUnlockedProjectSummaries(key);
      setProjects(remaining);

      if (activeProject?.id === id) {
        if (remaining.length > 0) {
          const next = await loadProject(remaining[0].id, key);
          if (next) {
            await setActiveProjectId(next.id);
            setActiveProject(next);
            setUndoStack([]);
            setRedoStack([]);
            setSelectedStrokeIds([]);
            return;
          }
        }
        const blank = await buildBlankDocument();
        await saveProject(blank, key);
        await setActiveProjectId(blank.id);
        setActiveProject(blank);
        setUndoStack([]);
        setRedoStack([]);
        setSelectedStrokeIds([]);
        setProjects(await listUnlockedProjectSummaries(key));
      }
    },
    [activeProject?.id, vaultKey, vaultMeta.lockEnabled]
  );

  const importBundleToVault = useCallback(
    async (rawJson: string, passphrase: string) => {
      const imported = await importEncryptedVaultBundle(rawJson, passphrase);
      const reassigned: ProjectDocument = {
        ...imported,
        id: createId('proj'),
        updatedAt: new Date().toISOString(),
      };
      const key = vaultMeta.lockEnabled ? vaultKey : null;
      await saveProject(reassigned, key);
      await setActiveProjectId(reassigned.id);
      setActiveProject(reassigned);
      setUndoStack([]);
      setRedoStack([]);
      setSelectedStrokeIds([]);
      setProjects(await listUnlockedProjectSummaries(key));
      showNotice(`Imported "${reassigned.title}" into local vault`);
    },
    [showNotice, vaultKey, vaultMeta.lockEnabled]
  );

  const updateProjectSettings = useCallback(
    (
      patch: Partial<
        Pick<
          ProjectDocument,
          'title' | 'authorAlias' | 'theme' | 'gridStyle' | 'symmetry' | 'snapToGrid' | 'gridSize'
        >
      >
    ) => {
      touchActivity();
      setActiveProject((prev) => {
        if (!prev) return prev;
        const next: ProjectDocument = {
          ...prev,
          ...patch,
          updatedAt: new Date().toISOString(),
        };
        const key = vaultMeta.lockEnabled ? vaultKey : null;
        schedulePersist(next, key);
        return next;
      });
    },
    [schedulePersist, touchActivity, vaultKey, vaultMeta.lockEnabled]
  );

  const stampCheckpoint = useCallback(
    async (label: string) => {
      if (!activeProject) return;
      const updated = await appendProvenanceCheckpoint(
        activeProject,
        label.trim() || 'Artist Checkpoint'
      );
      const key = vaultMeta.lockEnabled ? vaultKey : null;
      setActiveProject(updated);
      await saveProject(updated, key);
      setProjects(await listUnlockedProjectSummaries(key));
      triggerHaptic('medium');
      showNotice('Provenance SHA-256 checkpoint stamped locally');
    },
    [activeProject, showNotice, triggerHaptic, vaultKey, vaultMeta.lockEnabled]
  );

  const previewStrokesLive = useCallback((nextStrokes: VectorStroke[]) => {
    setActiveProject((prev) => (prev ? { ...prev, strokes: nextStrokes } : prev));
  }, []);

  const commitCanvasChange = useCallback(
    (
      nextStrokes: VectorStroke[],
      nextLayers?: Layer[],
      nextActiveLayerId?: string,
      baselineStrokes?: VectorStroke[],
      actionLabel = 'Edit Canvas'
    ) => {
      touchActivity();
      setActiveProject((prev) => {
        if (!prev) return prev;
        const snapshot: HistorySnapshot = {
          label: actionLabel,
          timestamp: Date.now(),
          layers: prev.layers,
          strokes: baselineStrokes ?? prev.strokes,
          activeLayerId: prev.activeLayerId,
        };
        setUndoStack((hist) => [...hist.slice(-(MAX_HISTORY - 1)), snapshot]);
        setRedoStack([]);

        const updated: ProjectDocument = {
          ...prev,
          strokes: nextStrokes,
          layers: nextLayers ?? prev.layers,
          activeLayerId: nextActiveLayerId ?? prev.activeLayerId,
          updatedAt: new Date().toISOString(),
        };
        const key = vaultMeta.lockEnabled ? vaultKey : null;
        schedulePersist(updated, key);
        return updated;
      });
    },
    [schedulePersist, touchActivity, vaultKey, vaultMeta.lockEnabled]
  );

  const undo = useCallback(() => {
    touchActivity();
    setUndoStack((prevUndo) => {
      if (prevUndo.length === 0 || !activeProject) return prevUndo;
      const last = prevUndo[prevUndo.length - 1];
      const currentSnap: HistorySnapshot = {
        label: last.label,
        timestamp: Date.now(),
        layers: activeProject.layers,
        strokes: activeProject.strokes,
        activeLayerId: activeProject.activeLayerId,
      };
      setRedoStack((r) => [...r.slice(-(MAX_HISTORY - 1)), currentSnap]);

      const restored: ProjectDocument = {
        ...activeProject,
        layers: last.layers,
        strokes: last.strokes,
        activeLayerId: last.activeLayerId,
        updatedAt: new Date().toISOString(),
      };
      setActiveProject(restored);
      setSelectedStrokeIds([]);
      const key = vaultMeta.lockEnabled ? vaultKey : null;
      schedulePersist(restored, key);
      triggerHaptic('light');
      return prevUndo.slice(0, -1);
    });
  }, [activeProject, schedulePersist, touchActivity, triggerHaptic, vaultKey, vaultMeta.lockEnabled]);

  const redo = useCallback(() => {
    touchActivity();
    setRedoStack((prevRedo) => {
      if (prevRedo.length === 0 || !activeProject) return prevRedo;
      const next = prevRedo[prevRedo.length - 1];
      const currentSnap: HistorySnapshot = {
        label: next.label,
        timestamp: Date.now(),
        layers: activeProject.layers,
        strokes: activeProject.strokes,
        activeLayerId: activeProject.activeLayerId,
      };
      setUndoStack((u) => [...u.slice(-(MAX_HISTORY - 1)), currentSnap]);

      const restored: ProjectDocument = {
        ...activeProject,
        layers: next.layers,
        strokes: next.strokes,
        activeLayerId: next.activeLayerId,
        updatedAt: new Date().toISOString(),
      };
      setActiveProject(restored);
      setSelectedStrokeIds([]);
      const key = vaultMeta.lockEnabled ? vaultKey : null;
      schedulePersist(restored, key);
      triggerHaptic('light');
      return prevRedo.slice(0, -1);
    });
  }, [activeProject, schedulePersist, touchActivity, triggerHaptic, vaultKey, vaultMeta.lockEnabled]);

  const jumpToUndoIndex = useCallback(
    (targetIndex: number) => {
      if (!activeProject || targetIndex < 0 || targetIndex >= undoStack.length) return;
      const target = undoStack[targetIndex];
      const discardedForward = undoStack.slice(targetIndex + 1);
      const currentSnap: HistorySnapshot = {
        label: target.label,
        timestamp: Date.now(),
        layers: activeProject.layers,
        strokes: activeProject.strokes,
        activeLayerId: activeProject.activeLayerId,
      };

      const nextRedo = [
        ...redoStack,
        currentSnap,
        ...discardedForward.reverse(),
      ].slice(-MAX_HISTORY);

      setUndoStack(undoStack.slice(0, targetIndex));
      setRedoStack(nextRedo);

      const restored: ProjectDocument = {
        ...activeProject,
        layers: target.layers,
        strokes: target.strokes,
        activeLayerId: target.activeLayerId,
        updatedAt: new Date().toISOString(),
      };
      setActiveProject(restored);
      setSelectedStrokeIds([]);
      const key = vaultMeta.lockEnabled ? vaultKey : null;
      schedulePersist(restored, key);
      showNotice(`Reverted before "${target.label}"`);
    },
    [activeProject, redoStack, schedulePersist, showNotice, undoStack, vaultKey, vaultMeta.lockEnabled]
  );

  const undoHistory = useMemo<HistoryEntrySummary[]>(
    () =>
      undoStack.map((snap, idx) => ({
        index: idx,
        label: snap.label,
        strokeCount: snap.strokes.length,
        timestamp: snap.timestamp,
      })),
    [undoStack]
  );

  const clearSelection = useCallback(() => setSelectedStrokeIds([]), []);

  const selectAllInActiveLayer = useCallback(() => {
    if (!activeProject) return;
    const activeLayer = activeProject.layers.find((l) => l.id === activeProject.activeLayerId);
    if (!activeLayer || !activeLayer.visible || activeLayer.locked) {
      showNotice('Active layer is locked or hidden');
      return;
    }
    const ids = activeProject.strokes
      .filter((s) => s.layerId === activeLayer.id)
      .map((s) => s.id);
    setSelectedStrokeIds(ids);
    if (ids.length > 0) {
      setActiveToolState('select');
    }
  }, [activeProject, showNotice]);

  // Direct Correction Actions on Selected Strokes
  const applyStyleToSelected = useCallback(
    (
      patch: Partial<
        Pick<VectorStroke, 'color' | 'width' | 'opacity' | 'brushStyle' | 'fillColor' | 'fillOpacity'>
      >
    ) => {
      if (!activeProject || selectedStrokeIds.length === 0) return;
      const idSet = new Set(selectedStrokeIds);
      const now = Date.now();
      const nextStrokes = activeProject.strokes.map((s) =>
        idSet.has(s.id) ? { ...s, ...patch, updatedAt: now } : s
      );
      commitCanvasChange(nextStrokes, undefined, undefined, undefined, 'Restyle Selection');
    },
    [activeProject, commitCanvasChange, selectedStrokeIds]
  );

  const smoothSelectedStrokes = useCallback(() => {
    if (!activeProject || selectedStrokeIds.length === 0) return;
    const idSet = new Set(selectedStrokeIds);
    const now = Date.now();
    const nextStrokes = activeProject.strokes.map((s) => {
      if (!idSet.has(s.id) || s.points.length < 3) return s;
      const smoothed = rdpSimplify(smoothPoints(s.points, 0.8), 0.85);
      return { ...s, points: smoothed, updatedAt: now };
    });
    commitCanvasChange(nextStrokes, undefined, undefined, undefined, 'Smooth Curves');
    showNotice('Smoothed selected curves');
  }, [activeProject, commitCanvasChange, selectedStrokeIds, showNotice]);

  const straightenSelectedStrokes = useCallback(() => {
    if (!activeProject || selectedStrokeIds.length === 0) return;
    const idSet = new Set(selectedStrokeIds);
    const now = Date.now();
    const nextStrokes = activeProject.strokes.map((s) => {
      if (!idSet.has(s.id) || s.points.length < 2) return s;
      return {
        ...s,
        points: straightenPoints(s.points),
        closed: false,
        fillColor: undefined,
        brushStyle: 'line' as BrushStyle,
        updatedAt: now,
      };
    });
    commitCanvasChange(nextStrokes, undefined, undefined, undefined, 'Straighten Lines');
    showNotice('Straightened selected strokes');
  }, [activeProject, commitCanvasChange, selectedStrokeIds, showNotice]);

  const snapSelectedToShapes = useCallback(() => {
    if (!activeProject || selectedStrokeIds.length === 0) return;
    const idSet = new Set(selectedStrokeIds);
    const now = Date.now();
    let snappedCount = 0;
    const nextStrokes = activeProject.strokes.map((s) => {
      if (!idSet.has(s.id)) return s;
      const detected = detectAndSnapShape(s.points);
      if (!detected) return s;
      snappedCount++;
      return {
        ...s,
        points: detected.points,
        closed: detected.closed,
        brushStyle: detected.brushStyle,
        updatedAt: now,
      };
    });
    if (snappedCount > 0) {
      commitCanvasChange(nextStrokes, undefined, undefined, undefined, 'Snap Geometry');
      showNotice(`Snapped ${snappedCount} stroke(s) to geometry`);
    } else {
      showNotice('Selected stroke kept as freehand curve');
    }
  }, [activeProject, commitCanvasChange, selectedStrokeIds, showNotice]);

  const flipSelectedStrokes = useCallback(
    (axis: 'x' | 'y') => {
      if (!activeProject || selectedStrokeIds.length === 0) return;
      const next = flipStrokes(activeProject.strokes, new Set(selectedStrokeIds), axis);
      commitCanvasChange(
        next,
        undefined,
        undefined,
        undefined,
        axis === 'x' ? 'Flip Horizontal' : 'Flip Vertical'
      );
    },
    [activeProject, commitCanvasChange, selectedStrokeIds]
  );

  const closeSelectedLoops = useCallback(() => {
    if (!activeProject || selectedStrokeIds.length === 0) return;
    const idSet = new Set(selectedStrokeIds);
    const next = activeProject.strokes.map((s) => (idSet.has(s.id) ? closeStrokeLoop(s) : s));
    commitCanvasChange(next, undefined, undefined, undefined, 'Close Path Loop');
    showNotice('Closed selected path(s)');
  }, [activeProject, commitCanvasChange, selectedStrokeIds, showNotice]);

  const toggleFillSelectedStrokes = useCallback(() => {
    if (!activeProject || selectedStrokeIds.length === 0) return;
    const idSet = new Set(selectedStrokeIds);
    const first = activeProject.strokes.find((s) => idSet.has(s.id));
    const shouldClear = Boolean(first?.fillColor);
    const now = Date.now();
    const next = activeProject.strokes.map((s) => {
      if (!idSet.has(s.id)) return s;
      const closedVersion = s.closed ? s : closeStrokeLoop(s);
      return {
        ...closedVersion,
        fillColor: shouldClear ? undefined : strokeColor,
        fillOpacity: shouldClear ? undefined : fillOpacity,
        updatedAt: now,
      };
    });
    commitCanvasChange(
      next,
      undefined,
      undefined,
      undefined,
      shouldClear ? 'Clear Fill' : 'Fill Shape'
    );
    showNotice(shouldClear ? 'Cleared fill' : 'Filled selection');
  }, [activeProject, commitCanvasChange, fillOpacity, selectedStrokeIds, showNotice, strokeColor]);

  const duplicateSelectedStrokes = useCallback(() => {
    if (!activeProject || selectedStrokeIds.length === 0) return;
    const idSet = new Set(selectedStrokeIds);
    const now = Date.now();
    const newIds: string[] = [];
    const clones: VectorStroke[] = [];
    for (const s of activeProject.strokes) {
      if (idSet.has(s.id)) {
        const newId = createId('stroke');
        newIds.push(newId);
        clones.push({
          ...s,
          id: newId,
          createdAt: now,
          updatedAt: now,
          points: s.points.map((p) => ({ ...p, x: p.x + 24, y: p.y + 24 })),
        });
      }
    }
    commitCanvasChange(
      [...activeProject.strokes, ...clones],
      undefined,
      undefined,
      undefined,
      'Duplicate Selection'
    );
    setSelectedStrokeIds(newIds);
    triggerHaptic('light');
  }, [activeProject, commitCanvasChange, selectedStrokeIds, triggerHaptic]);

  const copySelectedStrokes = useCallback(async () => {
    if (!activeProject || selectedStrokeIds.length === 0) return;
    const idSet = new Set(selectedStrokeIds);
    const copied = activeProject.strokes
      .filter((s) => idSet.has(s.id))
      .map((s) => ({
        ...s,
        points: s.points.map((p) => ({ ...p })),
      }));
    if (copied.length === 0) return;

    setClipboardStrokes(copied);
    pasteStepRef.current = 1;

    if (
      Platform.OS === 'web' &&
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === 'function'
    ) {
      try {
        await navigator.clipboard.writeText(
          JSON.stringify({ format: 'sketchsheet.strokes.v1', strokes: copied })
        );
      } catch {
        // Ignore clipboard permission restrictions; in-memory clipboard remains active
      }
    }

    triggerHaptic('light');
    showNotice(`Copied ${copied.length} stroke${copied.length === 1 ? '' : 's'}`);
  }, [activeProject, selectedStrokeIds, showNotice, triggerHaptic]);

  const cutSelectedStrokes = useCallback(async () => {
    if (!activeProject || selectedStrokeIds.length === 0) return;
    const idSet = new Set(selectedStrokeIds);
    const copied = activeProject.strokes
      .filter((s) => idSet.has(s.id))
      .map((s) => ({
        ...s,
        points: s.points.map((p) => ({ ...p })),
      }));
    if (copied.length === 0) return;

    setClipboardStrokes(copied);
    pasteStepRef.current = 1;

    if (
      Platform.OS === 'web' &&
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === 'function'
    ) {
      try {
        await navigator.clipboard.writeText(
          JSON.stringify({ format: 'sketchsheet.strokes.v1', strokes: copied })
        );
      } catch {
        // Fallback to in-memory clipboard
      }
    }

    const remaining = activeProject.strokes.filter((s) => !idSet.has(s.id));
    commitCanvasChange(remaining, undefined, undefined, undefined, 'Cut Selection');
    setSelectedStrokeIds([]);
    triggerHaptic('medium');
    showNotice(`Cut ${copied.length} stroke${copied.length === 1 ? '' : 's'}`);
  }, [activeProject, commitCanvasChange, selectedStrokeIds, showNotice, triggerHaptic]);

  const pasteStrokes = useCallback(
    async (inPlace = false) => {
      if (!activeProject) return;
      const activeLayer = activeProject.layers.find((l) => l.id === activeProject.activeLayerId);
      if (!activeLayer || !activeLayer.visible || activeLayer.locked) {
        showNotice(
          activeLayer?.locked ? 'Unlock active layer before pasting' : 'Unhide active layer to paste'
        );
        return;
      }

      let source = clipboardStrokes;
      if (
        source.length === 0 &&
        Platform.OS === 'web' &&
        typeof navigator !== 'undefined' &&
        navigator.clipboard &&
        typeof navigator.clipboard.readText === 'function'
      ) {
        try {
          const text = await navigator.clipboard.readText();
          const parsed = JSON.parse(text) as { format?: string; strokes?: VectorStroke[] };
          if (parsed?.format === 'sketchsheet.strokes.v1' && Array.isArray(parsed.strokes)) {
            source = parsed.strokes;
            setClipboardStrokes(source);
          }
        } catch {
          // Ignore unreadable or non-SketchSheet clipboard contents
        }
      }

      if (source.length === 0) {
        showNotice('Clipboard is empty — copy a stroke first');
        return;
      }

      const offset = inPlace ? 0 : 24 * pasteStepRef.current;
      if (!inPlace) {
        pasteStepRef.current = Math.min(8, pasteStepRef.current + 1);
      }

      const pasted = cloneStrokesForPaste(source, activeLayer.id, offset, offset);
      const pastedIds = pasted.map((s) => s.id);

      commitCanvasChange(
        [...activeProject.strokes, ...pasted],
        undefined,
        undefined,
        undefined,
        inPlace ? 'Paste in Place' : 'Paste Strokes'
      );
      setSelectedStrokeIds(pastedIds);
      setActiveToolState('select');
      triggerHaptic('light');
      showNotice(
        `Pasted ${pasted.length} stroke${pasted.length === 1 ? '' : 's'}${inPlace ? ' in place' : ''}`
      );
    },
    [activeProject, clipboardStrokes, commitCanvasChange, showNotice, triggerHaptic]
  );

  const applyTemplateToCanvas = useCallback(
    (templateId: string, mode: 'locked-guide' | 'editable') => {
      if (!activeProject) return;
      const tpl = ARTIST_TEMPLATES.find((t) => t.id === templateId);
      if (!tpl) return;

      if (mode === 'locked-guide') {
        const guideLayerId = createId('layer');
        const guideLayer: Layer = {
          id: guideLayerId,
          name: `Guide: ${tpl.name}`,
          visible: true,
          locked: true,
          opacity: 0.48,
        };
        const tplStrokes = tpl.buildStrokes(
          activeProject.width,
          activeProject.height,
          guideLayerId,
          tpl.recommendedColor
        );
        // Insert guide layer underneath active drawing layer
        const nextLayers = [guideLayer, ...activeProject.layers];
        commitCanvasChange(
          [...tplStrokes, ...activeProject.strokes],
          nextLayers,
          activeProject.activeLayerId,
          undefined,
          `Template: ${tpl.name}`
        );
        showNotice(`Added locked "${tpl.name}" trace guide layer`);
        return;
      }

      const activeLayer = activeProject.layers.find((l) => l.id === activeProject.activeLayerId);
      if (!activeLayer || !activeLayer.visible || activeLayer.locked) {
        showNotice('Unlock and show active layer to insert editable template');
        return;
      }

      const tplStrokes = tpl.buildStrokes(
        activeProject.width,
        activeProject.height,
        activeLayer.id,
        tpl.recommendedColor
      );
      commitCanvasChange(
        [...activeProject.strokes, ...tplStrokes],
        undefined,
        undefined,
        undefined,
        `Insert ${tpl.name}`
      );
      setSelectedStrokeIds(tplStrokes.map((s) => s.id));
      setActiveToolState('select');
      showNotice(`Inserted editable "${tpl.name}" template`);
    },
    [activeProject, commitCanvasChange, showNotice]
  );

  const deleteSelectedStrokes = useCallback(() => {
    if (!activeProject || selectedStrokeIds.length === 0) return;
    const idSet = new Set(selectedStrokeIds);
    const nextStrokes = activeProject.strokes.filter((s) => !idSet.has(s.id));
    commitCanvasChange(nextStrokes, undefined, undefined, undefined, 'Delete Selection');
    setSelectedStrokeIds([]);
    triggerHaptic('medium');
  }, [activeProject, commitCanvasChange, selectedStrokeIds, triggerHaptic]);

  const moveSelectedToLayer = useCallback(
    (layerId: string) => {
      if (!activeProject || selectedStrokeIds.length === 0) return;
      const idSet = new Set(selectedStrokeIds);
      const now = Date.now();
      const nextStrokes = activeProject.strokes.map((s) =>
        idSet.has(s.id) ? { ...s, layerId, updatedAt: now } : s
      );
      commitCanvasChange(nextStrokes, undefined, undefined, undefined, 'Move to Layer');
      showNotice('Moved selection to layer');
    },
    [activeProject, commitCanvasChange, selectedStrokeIds, showNotice]
  );

  const reorderSelectedStrokes = useCallback(
    (direction: 'front' | 'back') => {
      if (!activeProject || selectedStrokeIds.length === 0) return;
      const idSet = new Set(selectedStrokeIds);
      const selected = activeProject.strokes.filter((s) => idSet.has(s.id));
      const others = activeProject.strokes.filter((s) => !idSet.has(s.id));
      const next = direction === 'front' ? [...others, ...selected] : [...selected, ...others];
      commitCanvasChange(
        next,
        undefined,
        undefined,
        undefined,
        direction === 'front' ? 'Bring to Front' : 'Send to Back'
      );
    },
    [activeProject, commitCanvasChange, selectedStrokeIds]
  );

  // Layer Management
  const setActiveLayerId = useCallback(
    (id: string) => {
      setActiveProject((prev) => {
        if (!prev) return prev;
        const next = { ...prev, activeLayerId: id };
        const key = vaultMeta.lockEnabled ? vaultKey : null;
        schedulePersist(next, key);
        return next;
      });
    },
    [schedulePersist, vaultKey, vaultMeta.lockEnabled]
  );

  const addLayer = useCallback(() => {
    if (!activeProject) return;
    const newLayer: Layer = {
      id: createId('layer'),
      name: `Layer ${activeProject.layers.length + 1}`,
      visible: true,
      locked: false,
      opacity: 1,
    };
    const nextLayers = [...activeProject.layers, newLayer];
    commitCanvasChange(activeProject.strokes, nextLayers, newLayer.id, undefined, 'Add Layer');
  }, [activeProject, commitCanvasChange]);

  const renameLayer = useCallback(
    (id: string, name: string) => {
      if (!activeProject) return;
      const trimmed = name.trim();
      if (!trimmed) return;
      const nextLayers = activeProject.layers.map((l) => (l.id === id ? { ...l, name: trimmed } : l));
      commitCanvasChange(activeProject.strokes, nextLayers, undefined, undefined, 'Rename Layer');
    },
    [activeProject, commitCanvasChange]
  );

  const toggleLayerVisible = useCallback(
    (id: string) => {
      if (!activeProject) return;
      const nextLayers = activeProject.layers.map((l) =>
        l.id === id ? { ...l, visible: !l.visible } : l
      );
      commitCanvasChange(activeProject.strokes, nextLayers, undefined, undefined, 'Toggle Layer');
    },
    [activeProject, commitCanvasChange]
  );

  const toggleLayerLocked = useCallback(
    (id: string) => {
      if (!activeProject) return;
      const nextLayers = activeProject.layers.map((l) =>
        l.id === id ? { ...l, locked: !l.locked } : l
      );
      commitCanvasChange(activeProject.strokes, nextLayers, undefined, undefined, 'Lock Layer');
    },
    [activeProject, commitCanvasChange]
  );

  const setLayerOpacity = useCallback(
    (id: string, opacity: number) => {
      if (!activeProject) return;
      const clamped = Math.max(0.05, Math.min(1, opacity));
      const nextLayers = activeProject.layers.map((l) =>
        l.id === id ? { ...l, opacity: clamped } : l
      );
      commitCanvasChange(activeProject.strokes, nextLayers, undefined, undefined, 'Layer Opacity');
    },
    [activeProject, commitCanvasChange]
  );

  const moveLayer = useCallback(
    (id: string, direction: 'up' | 'down') => {
      if (!activeProject) return;
      const idx = activeProject.layers.findIndex((l) => l.id === id);
      if (idx === -1) return;
      const targetIdx = direction === 'up' ? idx + 1 : idx - 1;
      if (targetIdx < 0 || targetIdx >= activeProject.layers.length) return;
      const nextLayers = [...activeProject.layers];
      const [item] = nextLayers.splice(idx, 1);
      nextLayers.splice(targetIdx, 0, item);
      commitCanvasChange(activeProject.strokes, nextLayers, undefined, undefined, 'Reorder Layer');
    },
    [activeProject, commitCanvasChange]
  );

  const duplicateLayer = useCallback(
    (id: string) => {
      if (!activeProject) return;
      const src = activeProject.layers.find((l) => l.id === id);
      if (!src) return;
      const newLayerId = createId('layer');
      const newLayer: Layer = {
        ...src,
        id: newLayerId,
        name: `${src.name} Copy`,
        locked: false,
      };
      const now = Date.now();
      const copiedStrokes = activeProject.strokes
        .filter((s) => s.layerId === id)
        .map((s) => ({
          ...s,
          id: createId('stroke'),
          layerId: newLayerId,
          createdAt: now,
          updatedAt: now,
        }));
      const idx = activeProject.layers.findIndex((l) => l.id === id);
      const nextLayers = [...activeProject.layers];
      nextLayers.splice(idx + 1, 0, newLayer);
      commitCanvasChange(
        [...activeProject.strokes, ...copiedStrokes],
        nextLayers,
        newLayerId,
        undefined,
        'Duplicate Layer'
      );
    },
    [activeProject, commitCanvasChange]
  );

  const mergeLayerDown = useCallback(
    (id: string) => {
      if (!activeProject) return;
      const idx = activeProject.layers.findIndex((l) => l.id === id);
      if (idx <= 0) return;
      const lowerLayer = activeProject.layers[idx - 1];
      if (lowerLayer.locked) {
        showNotice('Cannot merge into a locked layer');
        return;
      }
      const nextStrokes = activeProject.strokes.map((s) =>
        s.layerId === id ? { ...s, layerId: lowerLayer.id } : s
      );
      const nextLayers = activeProject.layers.filter((l) => l.id !== id);
      commitCanvasChange(nextStrokes, nextLayers, lowerLayer.id, undefined, 'Merge Layer Down');
      showNotice(`Merged into ${lowerLayer.name}`);
    },
    [activeProject, commitCanvasChange, showNotice]
  );

  const clearActiveLayer = useCallback(() => {
    if (!activeProject) return;
    const layer = activeProject.layers.find((l) => l.id === activeProject.activeLayerId);
    if (!layer || layer.locked) {
      showNotice('Active layer is locked');
      return;
    }
    const nextStrokes = activeProject.strokes.filter((s) => s.layerId !== layer.id);
    if (nextStrokes.length === activeProject.strokes.length) return;
    setSelectedStrokeIds([]);
    commitCanvasChange(nextStrokes, undefined, undefined, undefined, `Clear ${layer.name}`);
    showNotice(`Cleared ${layer.name} (Cmd+Z to undo)`);
  }, [activeProject, commitCanvasChange, showNotice]);

  const deleteLayer = useCallback(
    (id: string) => {
      if (!activeProject || activeProject.layers.length <= 1) {
        showNotice('At least one layer is required');
        return;
      }
      const nextLayers = activeProject.layers.filter((l) => l.id !== id);
      const nextStrokes = activeProject.strokes.filter((s) => s.layerId !== id);
      const nextActive =
        activeProject.activeLayerId === id
          ? nextLayers[nextLayers.length - 1].id
          : activeProject.activeLayerId;
      setSelectedStrokeIds([]);
      commitCanvasChange(nextStrokes, nextLayers, nextActive, undefined, 'Delete Layer');
    },
    [activeProject, commitCanvasChange, showNotice]
  );

  const value = useMemo<StudioContextValue>(
    () => ({
      isReady,
      vaultMeta,
      isVaultLocked,
      vaultKey,
      projects,
      activeProject,
      statusBanner,
      showNotice,
      setupVaultPassphrase,
      unlockVault,
      lockVault,
      disableVaultLock,
      updateAutoLockMinutes,
      touchActivity,
      createNewProject,
      createProjectFromTemplate,
      applyTemplateToCanvas,
      openProject,
      duplicateProjectById,
      deleteProjectById,
      importBundleToVault,
      updateProjectSettings,
      stampCheckpoint,
      activeTool,
      setActiveTool,
      previousDrawingTool,
      selectionMode,
      setSelectionMode,
      warpRadius,
      setWarpRadius,
      shapeKind,
      setShapeKind,
      shapeFilled,
      setShapeFilled,
      fillOpacity,
      setFillOpacity,
      eraserMode,
      setEraserMode,
      eraserRadius,
      setEraserRadius,
      strokeColor,
      setStrokeColor,
      recentColors,
      strokeWidth,
      setStrokeWidth,
      strokeOpacity,
      setStrokeOpacity,
      smoothing,
      setSmoothing,
      taper,
      setTaper,
      autoShapeSnap,
      setAutoShapeSnap,
      zoom,
      setZoom,
      pan,
      setPan,
      mirrorView,
      setMirrorView,
      resetViewport,
      referenceImage,
      setReferenceImage,
      canUndo: undoStack.length > 0,
      canRedo: redoStack.length > 0,
      undoCount: undoStack.length,
      redoCount: redoStack.length,
      undoHistory,
      undo,
      redo,
      jumpToUndoIndex,
      commitCanvasChange,
      previewStrokesLive,
      selectedStrokeIds,
      setSelectedStrokeIds,
      clearSelection,
      selectAllInActiveLayer,
      applyStyleToSelected,
      smoothSelectedStrokes,
      straightenSelectedStrokes,
      snapSelectedToShapes,
      flipSelectedStrokes,
      closeSelectedLoops,
      toggleFillSelectedStrokes,
      duplicateSelectedStrokes,
      clipboardCount: clipboardStrokes.length,
      copySelectedStrokes,
      cutSelectedStrokes,
      pasteStrokes,
      deleteSelectedStrokes,
      moveSelectedToLayer,
      reorderSelectedStrokes,
      setActiveLayerId,
      addLayer,
      renameLayer,
      toggleLayerVisible,
      toggleLayerLocked,
      setLayerOpacity,
      moveLayer,
      duplicateLayer,
      mergeLayerDown,
      clearActiveLayer,
      deleteLayer,
    }),
    [
      activeProject,
      activeTool,
      addLayer,
      applyStyleToSelected,
      applyTemplateToCanvas,
      autoShapeSnap,
      clearActiveLayer,
      clearSelection,
      clipboardStrokes.length,
      closeSelectedLoops,
      commitCanvasChange,
      copySelectedStrokes,
      createNewProject,
      createProjectFromTemplate,
      cutSelectedStrokes,
      deleteLayer,
      deleteProjectById,
      deleteSelectedStrokes,
      disableVaultLock,
      duplicateLayer,
      duplicateProjectById,
      duplicateSelectedStrokes,
      eraserMode,
      eraserRadius,
      fillOpacity,
      flipSelectedStrokes,
      importBundleToVault,
      isReady,
      isVaultLocked,
      jumpToUndoIndex,
      lockVault,
      mergeLayerDown,
      mirrorView,
      moveLayer,
      moveSelectedToLayer,
      openProject,
      pan,
      pasteStrokes,
      previewStrokesLive,
      previousDrawingTool,
      projects,
      recentColors,
      redo,
      redoStack.length,
      referenceImage,
      renameLayer,
      reorderSelectedStrokes,
      resetViewport,
      selectAllInActiveLayer,
      selectedStrokeIds,
      selectionMode,
      setActiveLayerId,
      setActiveTool,
      setLayerOpacity,
      setStrokeColor,
      setupVaultPassphrase,
      shapeFilled,
      shapeKind,
      showNotice,
      smoothSelectedStrokes,
      smoothing,
      snapSelectedToShapes,
      stampCheckpoint,
      statusBanner,
      straightenSelectedStrokes,
      strokeColor,
      strokeOpacity,
      strokeWidth,
      taper,
      toggleFillSelectedStrokes,
      toggleLayerLocked,
      toggleLayerVisible,
      touchActivity,
      undo,
      undoHistory,
      undoStack.length,
      unlockVault,
      updateAutoLockMinutes,
      updateProjectSettings,
      vaultKey,
      vaultMeta,
      warpRadius,
      zoom,
    ]
  );

  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
};

export function useStudio(): StudioContextValue {
  const ctx = useContext(StudioContext);
  if (!ctx) {
    throw new Error('useStudio must be used inside StudioProvider');
  }
  return ctx;
}
