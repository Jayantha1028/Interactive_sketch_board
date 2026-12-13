import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { UI_COLORS } from '../constants/studioTheme';
import { useStudio } from '../context/StudioContext';

interface TopBarProps {
  showProperties: boolean;
  onToggleProperties: () => void;
  showLayers: boolean;
  onToggleLayers: () => void;
  showCanvasSettings: boolean;
  onToggleCanvasSettings: () => void;
  onOpenTemplates: () => void;
  onOpenHelp: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  showProperties,
  onToggleProperties,
  showLayers,
  onToggleLayers,
  showCanvasSettings,
  onToggleCanvasSettings,
  onOpenTemplates,
  onOpenHelp,
}) => {
  const { width } = useWindowDimensions();
  const isCompact = width < 860;
  const showAirgapLabel = width >= 1120;
  const showZoomControls = width >= 640;

  const {
    activeProject,
    updateProjectSettings,
    vaultMeta,
    lockVault,
    canUndo,
    canRedo,
    undoCount,
    redoCount,
    undo,
    redo,
    zoom,
    setZoom,
    resetViewport,
  } = useStudio();

  const [editingTitle, setEditingTitle] = useState(false);

  return (
    <View style={styles.bar}>
      {/* Left: Vault Gallery + Editable Title */}
      <View style={styles.leftGroup}>
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => router.push('/vault')}
          accessibilityLabel="Open Project Vault"
        >
          <Feather name="folder" size={16} color={UI_COLORS.text} />
          {!isCompact && <Text style={styles.btnLabel}>Vault</Text>}
        </TouchableOpacity>

        {activeProject &&
          (editingTitle ? (
            <TextInput
              style={styles.titleInput}
              value={activeProject.title}
              onChangeText={(txt) => updateProjectSettings({ title: txt })}
              onBlur={() => setEditingTitle(false)}
              onSubmitEditing={() => setEditingTitle(false)}
              autoFocus
              maxLength={48}
            />
          ) : (
            <TouchableOpacity
              style={styles.titlePill}
              onPress={() => setEditingTitle(true)}
            >
              <Text style={styles.titleText} numberOfLines={1}>
                {activeProject.title}
              </Text>
              <Feather name="edit-2" size={11} color={UI_COLORS.textMuted} />
            </TouchableOpacity>
          ))}

        {width >= 480 && (
          <View style={styles.airgapBadge}>
            <Feather
              name={vaultMeta.lockEnabled ? 'lock' : 'shield'}
              size={12}
              color={UI_COLORS.teal}
            />
            {showAirgapLabel && (
              <Text style={styles.airgapText}>
                {vaultMeta.lockEnabled ? 'AES-256 Local' : 'Local Only • Zero Cloud'}
              </Text>
            )}
          </View>
        )}
      </View>

      {/* Center: Undo / Redo + Zoom */}
      <View style={styles.centerGroup}>
        <View style={styles.segmented}>
          <TouchableOpacity
            style={[styles.segBtn, !canUndo && styles.disabledBtn]}
            disabled={!canUndo}
            onPress={undo}
          >
            <Feather name="corner-up-left" size={15} color={UI_COLORS.text} />
            {!isCompact && undoCount > 0 && <Text style={styles.countText}>{undoCount}</Text>}
          </TouchableOpacity>
          <View style={styles.divider} />
          <TouchableOpacity
            style={[styles.segBtn, !canRedo && styles.disabledBtn]}
            disabled={!canRedo}
            onPress={redo}
          >
            <Feather name="corner-up-right" size={15} color={UI_COLORS.text} />
            {!isCompact && redoCount > 0 && <Text style={styles.countText}>{redoCount}</Text>}
          </TouchableOpacity>
        </View>

        {showZoomControls && (
          <View style={styles.segmented}>
            <TouchableOpacity
              style={styles.segBtn}
              onPress={() => setZoom((z) => Math.max(0.25, Number((z - 0.15).toFixed(2))))}
            >
              <Feather name="minus" size={14} color={UI_COLORS.textSecondary} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.zoomReadout} onPress={resetViewport}>
              <Text style={styles.zoomText}>{Math.round(zoom * 100)}%</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.segBtn}
              onPress={() => setZoom((z) => Math.min(5, Number((z + 0.15).toFixed(2))))}
            >
              <Feather name="plus" size={14} color={UI_COLORS.textSecondary} />
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Right: Tool Inspector, Canvas Guides, Layers, Lock, Export & IP */}
      <View style={styles.rightGroup}>
        <TouchableOpacity
          style={[styles.iconBtn, showProperties && styles.activeBtn]}
          onPress={onToggleProperties}
        >
          <Feather
            name="sliders"
            size={15}
            color={showProperties ? UI_COLORS.accentBright : UI_COLORS.text}
          />
          {!isCompact && <Text style={styles.btnLabel}>Brush</Text>}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.iconBtn, showCanvasSettings && styles.activeBtn]}
          onPress={onToggleCanvasSettings}
        >
          <MaterialCommunityIcons
            name="grid"
            size={16}
            color={showCanvasSettings ? UI_COLORS.accentBright : UI_COLORS.text}
          />
          {!isCompact && <Text style={styles.btnLabel}>Guides</Text>}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.iconBtn}
          onPress={onOpenTemplates}
          accessibilityLabel="Drawing Templates"
        >
          <Feather name="layout" size={15} color={UI_COLORS.text} />
          {!isCompact && <Text style={styles.btnLabel}>Templates</Text>}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.iconBtn, showLayers && styles.activeBtn]}
          onPress={onToggleLayers}
        >
          <Feather
            name="layers"
            size={15}
            color={showLayers ? UI_COLORS.accentBright : UI_COLORS.text}
          />
          {!isCompact && (
            <Text style={styles.btnLabel}>
              Layers ({activeProject?.layers.length ?? 1})
            </Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.iconBtn}
          onPress={onOpenHelp}
          accessibilityLabel="Shortcuts and Gestures Guide"
        >
          <Feather name="help-circle" size={15} color={UI_COLORS.textSecondary} />
        </TouchableOpacity>

        {vaultMeta.lockEnabled && (
          <TouchableOpacity
            style={styles.lockBtn}
            onPress={lockVault}
            accessibilityLabel="Lock Vault"
          >
            <Feather name="lock" size={14} color={UI_COLORS.amber} />
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={() => router.push('/provenance')}
        >
          <Feather name="shield" size={14} color="#FFFFFF" />
          <Text style={styles.primaryBtnText}>{isCompact ? 'IP' : 'IP & Export'}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  bar: {
    height: 52,
    backgroundColor: UI_COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: UI_COLORS.border,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    zIndex: 20,
  },
  leftGroup: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    overflow: 'hidden',
  },
  centerGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  rightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  iconBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: UI_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: UI_COLORS.border,
  },
  activeBtn: {
    borderColor: UI_COLORS.accent,
    backgroundColor: UI_COLORS.accentSoft,
  },
  btnLabel: {
    color: UI_COLORS.text,
    fontSize: 12,
    fontWeight: '600',
  },
  titlePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 6,
    paddingVertical: 5,
    borderRadius: 8,
    flexShrink: 1,
    minWidth: 48,
    maxWidth: 190,
  },
  titleText: {
    color: UI_COLORS.text,
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1,
  },
  titleInput: {
    backgroundColor: UI_COLORS.bg,
    color: UI_COLORS.text,
    borderWidth: 1,
    borderColor: UI_COLORS.accent,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    fontSize: 13,
    fontWeight: '700',
    minWidth: 140,
  },
  airgapBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: UI_COLORS.tealSoft,
    borderWidth: 1,
    borderColor: 'rgba(20, 184, 166, 0.35)',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  airgapText: {
    color: '#5EEAD4',
    fontSize: 10,
    fontWeight: '700',
  },
  segmented: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: UI_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: UI_COLORS.border,
    borderRadius: 8,
    overflow: 'hidden',
  },
  segBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  disabledBtn: {
    opacity: 0.35,
  },
  divider: {
    width: 1,
    height: 18,
    backgroundColor: UI_COLORS.border,
  },
  countText: {
    fontSize: 10,
    fontWeight: '700',
    color: UI_COLORS.textMuted,
  },
  zoomReadout: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: UI_COLORS.border,
  },
  zoomText: {
    fontSize: 11,
    fontWeight: '700',
    color: UI_COLORS.text,
    fontVariant: ['tabular-nums'],
  },
  lockBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: UI_COLORS.amberSoft,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: UI_COLORS.accent,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
});
