import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HistoryPopover } from '../components/HistoryPopover';
import { LayersPanel } from '../components/LayersPanel';
import { QuickStudioHud } from '../components/QuickStudioHud';
import { SelectionBar } from '../components/SelectionBar';
import { ShortcutsModal } from '../components/ShortcutsModal';
import { StudioCanvas } from '../components/StudioCanvas';
import { TemplatesModal } from '../components/TemplatesModal';
import { ToolPropertiesPanel } from '../components/ToolPropertiesPanel';
import { ToolRail } from '../components/ToolRail';
import { TopBar } from '../components/TopBar';
import { VaultLockGate } from '../components/VaultLockGate';
import { UI_COLORS } from '../constants/studioTheme';
import { useStudio } from '../context/StudioContext';

type InspectorTab = 'none' | 'brush' | 'guides' | 'color';

export default function StudioScreen() {
  const { width } = useWindowDimensions();
  const isCompact = width < 760;

  const {
    isReady,
    statusBanner,
    setActiveTool,
    undo,
    redo,
    selectAllInActiveLayer,
    copySelectedStrokes,
    cutSelectedStrokes,
    pasteStrokes,
    duplicateSelectedStrokes,
    deleteSelectedStrokes,
    clearSelection,
    strokeWidth,
    setStrokeWidth,
    selectedStrokeIds,
    setMirrorView,
    lockVault,
  } = useStudio();

  const [inspector, setInspector] = useState<InspectorTab>('none');
  const [showLayers, setShowLayers] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  // Desktop/Tablet keyboard shortcuts on Web
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }

      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return;
      }

      if (mod && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        selectAllInActiveLayer();
        return;
      }

      if (mod && e.key.toLowerCase() === 'c') {
        if (selectedStrokeIds.length > 0) {
          e.preventDefault();
          copySelectedStrokes();
        }
        return;
      }

      if (mod && e.key.toLowerCase() === 'x') {
        if (selectedStrokeIds.length > 0) {
          e.preventDefault();
          cutSelectedStrokes();
        }
        return;
      }

      if (mod && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        pasteStrokes(e.shiftKey);
        return;
      }

      if (mod && e.key.toLowerCase() === 'd') {
        if (selectedStrokeIds.length > 0) {
          e.preventDefault();
          duplicateSelectedStrokes();
        }
        return;
      }

      if (mod && e.shiftKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        lockVault();
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedStrokeIds.length > 0) {
          e.preventDefault();
          deleteSelectedStrokes();
        }
        return;
      }

      if (e.key === 'Escape') {
        clearSelection();
        setInspector('none');
        setShowLayers(false);
        setShowHistory(false);
        setShowTemplates(false);
        setShowHelp(false);
        return;
      }

      if (e.key === '[') {
        setStrokeWidth(Math.max(1, strokeWidth - 2));
        return;
      }
      if (e.key === ']') {
        setStrokeWidth(Math.min(48, strokeWidth + 2));
        return;
      }

      if (e.key === '?') {
        setShowHelp((v) => !v);
        return;
      }

      if (mod) return;
      switch (e.key.toLowerCase()) {
        case 'v':
          setActiveTool('select');
          break;
        case 'a':
          setActiveTool('nodeEdit');
          break;
        case 'b':
          setActiveTool('brush');
          break;
        case 'n':
          setActiveTool('pen');
          break;
        case 'p':
          setActiveTool('pencil');
          break;
        case 'm':
          setActiveTool('marker');
          break;
        case 'l':
          setActiveTool('shape');
          break;
        case 'g':
          setActiveTool('fill');
          break;
        case 'e':
          setActiveTool('eraser');
          break;
        case 'i':
          setActiveTool('eyedropper');
          break;
        case 'h':
          setActiveTool('pan');
          break;
        case 'f':
          setMirrorView((m) => !m);
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    clearSelection,
    copySelectedStrokes,
    cutSelectedStrokes,
    deleteSelectedStrokes,
    duplicateSelectedStrokes,
    lockVault,
    pasteStrokes,
    redo,
    selectAllInActiveLayer,
    selectedStrokeIds.length,
    setActiveTool,
    setMirrorView,
    setStrokeWidth,
    strokeWidth,
    undo,
  ]);

  if (!isReady) {
    return (
      <SafeAreaView style={styles.loadingScreen}>
        <ActivityIndicator size="large" color={UI_COLORS.accentBright} />
        <Text style={styles.loadingText}>Initializing Private Local Studio...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right', 'bottom']}>
      <TopBar
        showProperties={inspector === 'brush'}
        onToggleProperties={() =>
          setInspector((cur) => (cur === 'brush' ? 'none' : 'brush'))
        }
        showLayers={showLayers}
        onToggleLayers={() => setShowLayers((v) => !v)}
        showCanvasSettings={inspector === 'guides'}
        onToggleCanvasSettings={() =>
          setInspector((cur) => (cur === 'guides' ? 'none' : 'guides'))
        }
        onOpenTemplates={() => setShowTemplates(true)}
        onOpenHelp={() => setShowHelp(true)}
      />

      <View style={[styles.mainArea, isCompact ? styles.colReverse : styles.rowLayout]}>
        <ToolRail
          onOpenColorPicker={() =>
            setInspector((cur) => (cur === 'color' ? 'none' : 'color'))
          }
        />

        <View style={styles.canvasHost}>
          <StudioCanvas />
          <SelectionBar />

          <QuickStudioHud
            showHistory={showHistory}
            onToggleHistory={() => setShowHistory((v) => !v)}
          />

          {inspector !== 'none' && (
            <ToolPropertiesPanel mode={inspector} onClose={() => setInspector('none')} />
          )}

          {showLayers && <LayersPanel onClose={() => setShowLayers(false)} />}

          {showHistory && <HistoryPopover onClose={() => setShowHistory(false)} />}

          {statusBanner && (
            <View pointerEvents="none" style={styles.toast}>
              <Text style={styles.toastText}>{statusBanner}</Text>
            </View>
          )}
        </View>
      </View>

      <TemplatesModal visible={showTemplates} onClose={() => setShowTemplates(false)} />
      <ShortcutsModal visible={showHelp} onClose={() => setShowHelp(false)} />
      <VaultLockGate />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  loadingScreen: {
    flex: 1,
    backgroundColor: UI_COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    color: UI_COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  container: {
    flex: 1,
    backgroundColor: UI_COLORS.bg,
  },
  mainArea: {
    flex: 1,
  },
  rowLayout: {
    flexDirection: 'row',
  },
  colReverse: {
    flexDirection: 'column-reverse',
  },
  canvasHost: {
    flex: 1,
    position: 'relative',
  },
  toast: {
    position: 'absolute',
    bottom: 84,
    left: 14,
    backgroundColor: 'rgba(19, 24, 34, 0.94)',
    borderWidth: 1,
    borderColor: UI_COLORS.teal,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
    zIndex: 40,
  },
  toastText: {
    color: '#5EEAD4',
    fontSize: 12,
    fontWeight: '700',
  },
});
