import React from 'react';
import { ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { CANVAS_THEMES, UI_COLORS } from '../constants/studioTheme';
import { useStudio } from '../context/StudioContext';
import { pickLocalImageDataUrl } from '../services/exportService';
import { CanvasTheme, GridStyle, ShapeKind, SymmetryMode } from '../types/studio';
import { HsvColorPicker } from './HsvColorPicker';
import { StudioSlider } from './StudioSlider';

interface ToolPropertiesPanelProps {
  mode: 'brush' | 'guides' | 'color';
  onClose: () => void;
}

const GRID_OPTIONS: { id: GridStyle; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'dots', label: 'Dots' },
  { id: 'square', label: 'Square' },
  { id: 'blueprint', label: 'Draft' },
  { id: 'thirds', label: 'Thirds' },
];

const SYMMETRY_OPTIONS: { id: SymmetryMode; label: string }[] = [
  { id: 'none', label: 'Off' },
  { id: 'vertical', label: 'Vertical' },
  { id: 'horizontal', label: 'Horizontal' },
  { id: 'quad', label: '4-Way' },
];

const SHAPE_OPTIONS: { id: ShapeKind; label: string }[] = [
  { id: 'line', label: 'Line' },
  { id: 'rect', label: 'Rectangle' },
  { id: 'ellipse', label: 'Ellipse' },
];

export const ToolPropertiesPanel: React.FC<ToolPropertiesPanelProps> = ({ mode, onClose }) => {
  const {
    activeProject,
    updateProjectSettings,
    activeTool,
    shapeKind,
    setShapeKind,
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
    fillOpacity,
    setFillOpacity,
    referenceImage,
    setReferenceImage,
    showNotice,
  } = useStudio();

  if (!activeProject) return null;

  const handlePickReference = async () => {
    try {
      const picked = await pickLocalImageDataUrl();
      if (picked) {
        setReferenceImage({
          uri: picked.dataUrl,
          name: picked.name,
          opacity: 0.35,
          visible: true,
          flipX: false,
        });
        showNotice(`Loaded local reference "${picked.name}"`);
      }
    } catch {
      showNotice('Could not load local image');
    }
  };

  return (
    <View style={styles.panel}>
      <View style={styles.header}>
        <Text style={styles.title}>
          {mode === 'guides'
            ? 'Canvas & Symmetry Guides'
            : mode === 'color'
              ? 'Studio Color Picker'
              : activeTool === 'eraser'
                ? 'Precision Eraser'
                : activeTool === 'shape'
                  ? 'Geometric Shapes'
                  : 'Stroke & Brush Settings'}
        </Text>
        <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
          <Feather name="x" size={16} color={UI_COLORS.textSecondary} />
        </TouchableOpacity>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
        {mode === 'color' && (
          <HsvColorPicker
            color={strokeColor}
            recentColors={recentColors}
            onChangeColor={setStrokeColor}
          />
        )}

        {mode === 'brush' && (
          <>
            {activeTool === 'eraser' ? (
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>Eraser Mode</Text>
                <View style={styles.segmentRow}>
                  <TouchableOpacity
                    style={[styles.chip, eraserMode === 'split' && styles.chipActive]}
                    onPress={() => setEraserMode('split')}
                  >
                    <Text
                      style={[styles.chipText, eraserMode === 'split' && styles.chipTextActive]}
                    >
                      Split Segment
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.chip, eraserMode === 'stroke' && styles.chipActive]}
                    onPress={() => setEraserMode('stroke')}
                  >
                    <Text
                      style={[styles.chipText, eraserMode === 'stroke' && styles.chipTextActive]}
                    >
                      Whole Stroke
                    </Text>
                  </TouchableOpacity>
                </View>
                <Text style={styles.helperText}>
                  {eraserMode === 'split'
                    ? 'Slices away only the touched section of any vector stroke while keeping the rest editable.'
                    : 'Removes the entire stroke with a single touch or swipe.'}
                </Text>

                <StudioSlider
                  label="Eraser Radius"
                  value={eraserRadius}
                  min={6}
                  max={60}
                  step={1}
                  formatValue={(v) => `${v}px`}
                  onChange={setEraserRadius}
                  accentColor={UI_COLORS.danger}
                />
              </View>
            ) : (
              <>
                {activeTool === 'shape' && (
                  <View style={styles.section}>
                    <Text style={styles.sectionLabel}>Shape Primitive</Text>
                    <View style={styles.segmentRow}>
                      {SHAPE_OPTIONS.map((opt) => (
                        <TouchableOpacity
                          key={opt.id}
                          style={[styles.chip, shapeKind === opt.id && styles.chipActive]}
                          onPress={() => setShapeKind(opt.id)}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              shapeKind === opt.id && styles.chipTextActive,
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                )}

                <StudioSlider
                  label="Stroke Width"
                  value={strokeWidth}
                  min={1}
                  max={48}
                  step={1}
                  formatValue={(v) => `${v}px`}
                  onChange={setStrokeWidth}
                />

                <StudioSlider
                  label="Opacity"
                  value={Math.round(strokeOpacity * 100)}
                  min={10}
                  max={100}
                  step={5}
                  formatValue={(v) => `${v}%`}
                  onChange={(v) => setStrokeOpacity(v / 100)}
                />

                {activeTool !== 'shape' && (
                  <>
                    <StudioSlider
                      label="StreamLine Smoothing"
                      value={Math.round(smoothing * 100)}
                      min={0}
                      max={100}
                      step={5}
                      formatValue={(v) => `${v}%`}
                      onChange={(v) => setSmoothing(v / 100)}
                    />

                    {activeTool === 'brush' && (
                      <View style={styles.toggleRow}>
                        <View>
                          <Text style={styles.toggleTitle}>Dynamic End Taper</Text>
                          <Text style={styles.toggleSub}>Pressure & velocity ink tapering</Text>
                        </View>
                        <Switch
                          value={taper}
                          onValueChange={setTaper}
                          trackColor={{ false: UI_COLORS.bg, true: UI_COLORS.accent }}
                        />
                      </View>
                    )}

                    <View style={styles.toggleRow}>
                      <View style={{ flex: 1, paddingRight: 8 }}>
                        <Text style={styles.toggleTitle}>Auto-Snap Shapes</Text>
                        <Text style={styles.toggleSub}>
                          Auto-straighten drawn lines, circles & boxes
                        </Text>
                      </View>
                      <Switch
                        value={autoShapeSnap}
                        onValueChange={setAutoShapeSnap}
                        trackColor={{ false: UI_COLORS.bg, true: UI_COLORS.teal }}
                      />
                    </View>
                  </>
                )}

                <View style={styles.divider} />
                <HsvColorPicker
                  color={strokeColor}
                  recentColors={recentColors}
                  onChangeColor={setStrokeColor}
                />
              </>
            )}
          </>
        )}

        {mode === 'guides' && (
          <>
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>Paper Surface</Text>
              <View style={styles.wrapRow}>
                {(Object.keys(CANVAS_THEMES) as CanvasTheme[]).map((key) => {
                  const spec = CANVAS_THEMES[key];
                  const active = activeProject.theme === key;
                  return (
                    <TouchableOpacity
                      key={key}
                      style={[styles.themeChip, active && styles.chipActive]}
                      onPress={() => updateProjectSettings({ theme: key })}
                    >
                      <View
                        style={[styles.themeSwatch, { backgroundColor: spec.background }]}
                      />
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {spec.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionLabel}>Alignment Grid</Text>
              <View style={styles.wrapRow}>
                {GRID_OPTIONS.map((opt) => {
                  const active = activeProject.gridStyle === opt.id;
                  return (
                    <TouchableOpacity
                      key={opt.id}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => updateProjectSettings({ gridStyle: opt.id })}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <StudioSlider
              label="Grid Spacing"
              value={activeProject.gridSize}
              min={15}
              max={100}
              step={5}
              formatValue={(v) => `${v}px`}
              onChange={(v) => updateProjectSettings({ gridSize: v })}
            />

            <View style={styles.toggleRow}>
              <View>
                <Text style={styles.toggleTitle}>Snap Strokes to Grid</Text>
                <Text style={styles.toggleSub}>Align endpoints & points to intersections</Text>
              </View>
              <Switch
                value={activeProject.snapToGrid}
                onValueChange={(val) => updateProjectSettings({ snapToGrid: val })}
                trackColor={{ false: UI_COLORS.bg, true: UI_COLORS.accent }}
              />
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionLabel}>Live Symmetry Mirror</Text>
              <View style={styles.wrapRow}>
                {SYMMETRY_OPTIONS.map((opt) => {
                  const active = activeProject.symmetry === opt.id;
                  return (
                    <TouchableOpacity
                      key={opt.id}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => updateProjectSettings({ symmetry: opt.id })}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <View style={styles.divider} />

            {/* Local-Only Reference Image Overlay */}
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>Reference Overlay (Local • Never Exported)</Text>
              {!referenceImage ? (
                <TouchableOpacity style={styles.refLoadBtn} onPress={handlePickReference}>
                  <Feather name="image" size={14} color={UI_COLORS.text} />
                  <Text style={styles.chipTextActive}>Load Local Reference Photo</Text>
                </TouchableOpacity>
              ) : (
                <View style={styles.refBox}>
                  <Text style={styles.toggleTitle} numberOfLines={1}>
                    {referenceImage.name}
                  </Text>
                  <StudioSlider
                    label="Reference Opacity"
                    value={Math.round(referenceImage.opacity * 100)}
                    min={10}
                    max={85}
                    step={5}
                    formatValue={(v) => `${v}%`}
                    onChange={(v) =>
                      setReferenceImage((prev) =>
                        prev ? { ...prev, opacity: v / 100 } : prev
                      )
                    }
                    accentColor={UI_COLORS.teal}
                  />
                  <View style={styles.segmentRow}>
                    <TouchableOpacity
                      style={[styles.chip, referenceImage.visible && styles.chipActive]}
                      onPress={() =>
                        setReferenceImage((prev) =>
                          prev ? { ...prev, visible: !prev.visible } : prev
                        )
                      }
                    >
                      <Text style={styles.chipTextActive}>
                        {referenceImage.visible ? 'Visible' : 'Hidden'}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.chip, referenceImage.flipX && styles.chipActive]}
                      onPress={() =>
                        setReferenceImage((prev) =>
                          prev ? { ...prev, flipX: !prev.flipX } : prev
                        )
                      }
                    >
                      <Text style={styles.chipTextActive}>Flip H</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.refRemoveBtn}
                      onPress={() => setReferenceImage(null)}
                    >
                      <Text style={styles.refRemoveText}>Remove</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </View>
          </>
        )}

        {mode === 'brush' && (activeTool === 'fill' || activeTool === 'shape') && (
          <StudioSlider
            label="Fill Opacity"
            value={Math.round(fillOpacity * 100)}
            min={15}
            max={100}
            step={5}
            formatValue={(v) => `${v}%`}
            onChange={(v) => setFillOpacity(v / 100)}
            accentColor={UI_COLORS.teal}
          />
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  panel: {
    position: 'absolute',
    top: 12,
    left: 12,
    width: 264,
    maxHeight: '86%',
    backgroundColor: UI_COLORS.surface,
    borderWidth: 1,
    borderColor: UI_COLORS.borderStrong,
    borderRadius: 14,
    zIndex: 30,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.55,
    shadowRadius: 24,
    elevation: 14,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: UI_COLORS.border,
  },
  title: {
    fontSize: 13,
    fontWeight: '800',
    color: UI_COLORS.text,
  },
  closeBtn: {
    padding: 4,
    borderRadius: 6,
  },
  body: {
    padding: 14,
    gap: 14,
  },
  section: {
    gap: 7,
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: UI_COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  segmentRow: {
    flexDirection: 'row',
    gap: 6,
  },
  wrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: UI_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: UI_COLORS.border,
  },
  themeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: UI_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: UI_COLORS.border,
  },
  themeSwatch: {
    width: 14,
    height: 14,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  chipActive: {
    backgroundColor: UI_COLORS.accentSoft,
    borderColor: UI_COLORS.accent,
  },
  chipText: {
    fontSize: 11,
    fontWeight: '700',
    color: UI_COLORS.textSecondary,
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  helperText: {
    fontSize: 11,
    color: UI_COLORS.textMuted,
    lineHeight: 16,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  toggleTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: UI_COLORS.text,
  },
  toggleSub: {
    fontSize: 10,
    color: UI_COLORS.textMuted,
  },
  divider: {
    height: 1,
    backgroundColor: UI_COLORS.border,
  },
  refLoadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: UI_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: UI_COLORS.borderStrong,
    borderRadius: 8,
    paddingVertical: 9,
  },
  refBox: {
    backgroundColor: UI_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: UI_COLORS.border,
    borderRadius: 9,
    padding: 10,
    gap: 8,
  },
  refRemoveBtn: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: UI_COLORS.dangerSoft,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
  },
  refRemoveText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FCA5A5',
  },
});
