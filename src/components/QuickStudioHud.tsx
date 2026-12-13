import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { UI_COLORS } from '../constants/studioTheme';
import { useStudio } from '../context/StudioContext';

interface QuickStudioHudProps {
  showHistory: boolean;
  onToggleHistory: () => void;
}

export const QuickStudioHud: React.FC<QuickStudioHudProps> = ({
  showHistory,
  onToggleHistory,
}) => {
  const {
    activeTool,
    selectionMode,
    setSelectionMode,
    selectAllInActiveLayer,
    warpRadius,
    setWarpRadius,
    eraserMode,
    setEraserMode,
    eraserRadius,
    setEraserRadius,
    shapeKind,
    setShapeKind,
    shapeFilled,
    setShapeFilled,
    fillOpacity,
    setFillOpacity,
    strokeWidth,
    setStrokeWidth,
    strokeOpacity,
    setStrokeOpacity,
    autoShapeSnap,
    setAutoShapeSnap,
    mirrorView,
    setMirrorView,
    resetViewport,
    undoCount,
    clipboardCount,
    pasteStrokes,
  } = useStudio();

  const isDrawingBrush =
    activeTool === 'brush' ||
    activeTool === 'pen' ||
    activeTool === 'pencil' ||
    activeTool === 'marker';

  return (
    <View style={styles.hudContainer} pointerEvents="box-none">
      <View style={styles.pill}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.pillScroll}
        >
        {/* Contextual Tool Controls */}
        {activeTool === 'select' && (
          <>
            <TouchableOpacity
              style={[styles.chip, selectionMode === 'box' && styles.chipActive]}
              onPress={() => setSelectionMode('box')}
            >
              <Feather
                name="square"
                size={12}
                color={selectionMode === 'box' ? '#FFFFFF' : UI_COLORS.textSecondary}
              />
              <Text style={[styles.chipText, selectionMode === 'box' && styles.chipTextActive]}>
                Box
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.chip, selectionMode === 'lasso' && styles.chipActive]}
              onPress={() => setSelectionMode('lasso')}
            >
              <MaterialCommunityIcons
                name="lasso"
                size={13}
                color={selectionMode === 'lasso' ? '#FFFFFF' : UI_COLORS.textSecondary}
              />
              <Text style={[styles.chipText, selectionMode === 'lasso' && styles.chipTextActive]}>
                Lasso
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.chip} onPress={selectAllInActiveLayer}>
              <Text style={styles.chipText}>All</Text>
            </TouchableOpacity>
          </>
        )}

        {activeTool === 'nodeEdit' && (
          <>
            <Text style={styles.hudLabel}>Warp:</Text>
            {[
              { label: 'Pinpoint', val: 0.16 },
              { label: 'Balanced', val: 0.32 },
              { label: 'Wide', val: 0.56 },
            ].map((opt) => {
              const active = Math.abs(warpRadius - opt.val) < 0.05;
              return (
                <TouchableOpacity
                  key={opt.label}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => setWarpRadius(opt.val)}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </>
        )}

        {activeTool === 'eraser' && (
          <>
            <TouchableOpacity
              style={[styles.chip, eraserMode === 'split' && styles.chipActive]}
              onPress={() => setEraserMode('split')}
            >
              <Text style={[styles.chipText, eraserMode === 'split' && styles.chipTextActive]}>
                Split
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.chip, eraserMode === 'stroke' && styles.chipActive]}
              onPress={() => setEraserMode('stroke')}
            >
              <Text style={[styles.chipText, eraserMode === 'stroke' && styles.chipTextActive]}>
                Whole
              </Text>
            </TouchableOpacity>
            <View style={styles.stepper}>
              <TouchableOpacity
                style={styles.stepBtn}
                onPress={() => setEraserRadius(Math.max(6, eraserRadius - 4))}
              >
                <Feather name="minus" size={12} color={UI_COLORS.text} />
              </TouchableOpacity>
              <Text style={styles.stepVal}>{eraserRadius}px</Text>
              <TouchableOpacity
                style={styles.stepBtn}
                onPress={() => setEraserRadius(Math.min(60, eraserRadius + 4))}
              >
                <Feather name="plus" size={12} color={UI_COLORS.text} />
              </TouchableOpacity>
            </View>
          </>
        )}

        {activeTool === 'shape' && (
          <>
            {(['line', 'rect', 'ellipse'] as const).map((kind) => (
              <TouchableOpacity
                key={kind}
                style={[styles.chip, shapeKind === kind && styles.chipActive]}
                onPress={() => setShapeKind(kind)}
              >
                <Text style={[styles.chipText, shapeKind === kind && styles.chipTextActive]}>
                  {kind === 'line' ? 'Line' : kind === 'rect' ? 'Rect' : 'Ellipse'}
                </Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity
              style={[styles.chip, shapeFilled && styles.chipTeal]}
              onPress={() => setShapeFilled(!shapeFilled)}
            >
              <Text style={[styles.chipText, shapeFilled && styles.chipTextActive]}>Fill</Text>
            </TouchableOpacity>
          </>
        )}

        {activeTool === 'fill' && (
          <View style={styles.stepper}>
            <TouchableOpacity
              style={styles.stepBtn}
              onPress={() => setFillOpacity(Math.max(0.15, Number((fillOpacity - 0.15).toFixed(2))))}
            >
              <Feather name="minus" size={12} color={UI_COLORS.text} />
            </TouchableOpacity>
            <Text style={styles.stepVal}>Fill {Math.round(fillOpacity * 100)}%</Text>
            <TouchableOpacity
              style={styles.stepBtn}
              onPress={() => setFillOpacity(Math.min(1, Number((fillOpacity + 0.15).toFixed(2))))}
            >
              <Feather name="plus" size={12} color={UI_COLORS.text} />
            </TouchableOpacity>
          </View>
        )}

        {isDrawingBrush && (
          <>
            <View style={styles.stepper}>
              <TouchableOpacity
                style={styles.stepBtn}
                onPress={() => setStrokeWidth(Math.max(1, strokeWidth - 2))}
              >
                <Feather name="minus" size={12} color={UI_COLORS.text} />
              </TouchableOpacity>
              <Text style={styles.stepVal}>{strokeWidth}px</Text>
              <TouchableOpacity
                style={styles.stepBtn}
                onPress={() => setStrokeWidth(Math.min(48, strokeWidth + 2))}
              >
                <Feather name="plus" size={12} color={UI_COLORS.text} />
              </TouchableOpacity>
            </View>
            <View style={styles.stepper}>
              <TouchableOpacity
                style={styles.stepBtn}
                onPress={() =>
                  setStrokeOpacity(Math.max(0.1, Number((strokeOpacity - 0.15).toFixed(2))))
                }
              >
                <Feather name="minus" size={12} color={UI_COLORS.text} />
              </TouchableOpacity>
              <Text style={styles.stepVal}>{Math.round(strokeOpacity * 100)}%</Text>
              <TouchableOpacity
                style={styles.stepBtn}
                onPress={() =>
                  setStrokeOpacity(Math.min(1, Number((strokeOpacity + 0.15).toFixed(2))))
                }
              >
                <Feather name="plus" size={12} color={UI_COLORS.text} />
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              style={[styles.chip, autoShapeSnap && styles.chipTeal]}
              onPress={() => setAutoShapeSnap(!autoShapeSnap)}
            >
              <Text style={[styles.chipText, autoShapeSnap && styles.chipTextActive]}>
                Snap
              </Text>
            </TouchableOpacity>
          </>
        )}

        <View style={styles.divider} />

        {clipboardCount > 0 && (
          <TouchableOpacity
            style={[styles.chip, styles.chipTeal]}
            onPress={() => pasteStrokes(false)}
            accessibilityLabel="Paste Copied Strokes"
          >
            <Feather name="clipboard" size={12} color="#FFFFFF" />
            <Text style={[styles.chipText, styles.chipTextActive]}>
              Paste ({clipboardCount})
            </Text>
          </TouchableOpacity>
        )}

        {/* View & History Quick Actions */}
        <TouchableOpacity
          style={[styles.chip, mirrorView && styles.chipTeal]}
          onPress={() => setMirrorView((m) => !m)}
          accessibilityLabel="Mirror Canvas View Horizontally"
        >
          <MaterialCommunityIcons
            name="flip-horizontal"
            size={13}
            color={mirrorView ? '#FFFFFF' : UI_COLORS.textSecondary}
          />
          <Text style={[styles.chipText, mirrorView && styles.chipTextActive]}>Flip View</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.chip} onPress={resetViewport}>
          <Feather name="maximize-2" size={12} color={UI_COLORS.textSecondary} />
          <Text style={styles.chipText}>Fit</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.chip, showHistory && styles.chipActive]}
          onPress={onToggleHistory}
        >
          <Feather
            name="clock"
            size={12}
            color={showHistory ? '#FFFFFF' : UI_COLORS.textSecondary}
          />
          <Text style={[styles.chipText, showHistory && styles.chipTextActive]}>
            History{undoCount > 0 ? ` (${undoCount})` : ''}
          </Text>
        </TouchableOpacity>
        </ScrollView>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  hudContainer: {
    position: 'absolute',
    bottom: 38,
    left: 12,
    right: 12,
    alignItems: 'center',
    zIndex: 18,
  },
  pill: {
    backgroundColor: 'rgba(19, 24, 34, 0.92)',
    borderWidth: 1,
    borderColor: UI_COLORS.borderStrong,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 5,
    maxWidth: '100%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 8,
  },
  pillScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  hudLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: UI_COLORS.textMuted,
    marginRight: 2,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 7,
    backgroundColor: UI_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: UI_COLORS.border,
  },
  chipActive: {
    backgroundColor: UI_COLORS.accent,
    borderColor: UI_COLORS.accentBright,
  },
  chipTeal: {
    backgroundColor: 'rgba(20, 184, 166, 0.28)',
    borderColor: UI_COLORS.teal,
  },
  chipText: {
    fontSize: 11,
    fontWeight: '700',
    color: UI_COLORS.textSecondary,
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: UI_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: UI_COLORS.border,
    borderRadius: 7,
  },
  stepBtn: {
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  stepVal: {
    fontSize: 11,
    fontWeight: '700',
    color: UI_COLORS.text,
    paddingHorizontal: 4,
    fontVariant: ['tabular-nums'],
  },
  divider: {
    width: 1,
    height: 16,
    backgroundColor: UI_COLORS.border,
    marginHorizontal: 2,
  },
});
