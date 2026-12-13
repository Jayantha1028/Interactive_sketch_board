import React, { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { UI_COLORS } from '../constants/studioTheme';
import { useStudio } from '../context/StudioContext';
import { StudioSlider } from './StudioSlider';

interface LayersPanelProps {
  onClose: () => void;
}

export const LayersPanel: React.FC<LayersPanelProps> = ({ onClose }) => {
  const {
    activeProject,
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
  } = useStudio();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  if (!activeProject) return null;

  // Render top-most layer first (Procreate / Illustrator order)
  const displayLayers = [...activeProject.layers].reverse();
  const activeLayer = activeProject.layers.find((l) => l.id === activeProject.activeLayerId);

  return (
    <View style={styles.panel}>
      <View style={styles.header}>
        <Text style={styles.title}>Layers ({activeProject.layers.length})</Text>
        <View style={styles.headerActions}>
          <TouchableOpacity onPress={addLayer} style={styles.addBtn}>
            <Feather name="plus" size={14} color="#FFFFFF" />
            <Text style={styles.addBtnText}>Add</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Feather name="x" size={16} color={UI_COLORS.textSecondary} />
          </TouchableOpacity>
        </View>
      </View>

      {activeLayer && (
        <View style={styles.opacitySection}>
          <StudioSlider
            label={`Active Layer Opacity (${activeLayer.name})`}
            value={Math.round(activeLayer.opacity * 100)}
            min={5}
            max={100}
            step={5}
            formatValue={(v) => `${v}%`}
            onChange={(v) => setLayerOpacity(activeLayer.id, v / 100)}
          />
        </View>
      )}

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.list}>
        {displayLayers.map((layer) => {
          const isActive = layer.id === activeProject.activeLayerId;
          const strokeCount = activeProject.strokes.filter((s) => s.layerId === layer.id).length;
          const origIdx = activeProject.layers.findIndex((l) => l.id === layer.id);
          const canMoveUp = origIdx < activeProject.layers.length - 1;
          const canMoveDown = origIdx > 0;

          return (
            <TouchableOpacity
              key={layer.id}
              style={[styles.layerCard, isActive && styles.layerCardActive]}
              onPress={() => setActiveLayerId(layer.id)}
              activeOpacity={0.85}
            >
              <View style={styles.layerMainRow}>
                <TouchableOpacity
                  style={styles.iconToggle}
                  onPress={() => toggleLayerVisible(layer.id)}
                >
                  <Feather
                    name={layer.visible ? 'eye' : 'eye-off'}
                    size={14}
                    color={layer.visible ? UI_COLORS.text : UI_COLORS.textMuted}
                  />
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.iconToggle}
                  onPress={() => toggleLayerLocked(layer.id)}
                >
                  <Feather
                    name={layer.locked ? 'lock' : 'unlock'}
                    size={14}
                    color={layer.locked ? UI_COLORS.amber : UI_COLORS.textMuted}
                  />
                </TouchableOpacity>

                <View style={styles.nameBlock}>
                  {editingId === layer.id ? (
                    <TextInput
                      style={styles.nameInput}
                      value={draftName}
                      onChangeText={setDraftName}
                      onBlur={() => {
                        renameLayer(layer.id, draftName);
                        setEditingId(null);
                      }}
                      onSubmitEditing={() => {
                        renameLayer(layer.id, draftName);
                        setEditingId(null);
                      }}
                      autoFocus
                    />
                  ) : (
                    <TouchableOpacity
                      onLongPress={() => {
                        setEditingId(layer.id);
                        setDraftName(layer.name);
                      }}
                      onPress={() => setActiveLayerId(layer.id)}
                    >
                      <Text style={styles.layerName} numberOfLines={1}>
                        {layer.name}
                      </Text>
                      <Text style={styles.layerMeta}>
                        {strokeCount} stroke{strokeCount === 1 ? '' : 's'} •{' '}
                        {Math.round(layer.opacity * 100)}%
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>

                <TouchableOpacity
                  style={styles.iconToggle}
                  onPress={() => {
                    setEditingId(layer.id);
                    setDraftName(layer.name);
                  }}
                >
                  <Feather name="edit-2" size={12} color={UI_COLORS.textMuted} />
                </TouchableOpacity>
              </View>

              {isActive && (
                <View style={styles.layerActionsRow}>
                  <TouchableOpacity
                    style={[styles.miniBtn, !canMoveUp && styles.disabled]}
                    disabled={!canMoveUp}
                    onPress={() => moveLayer(layer.id, 'up')}
                  >
                    <Feather name="arrow-up" size={12} color={UI_COLORS.textSecondary} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.miniBtn, !canMoveDown && styles.disabled]}
                    disabled={!canMoveDown}
                    onPress={() => moveLayer(layer.id, 'down')}
                  >
                    <Feather name="arrow-down" size={12} color={UI_COLORS.textSecondary} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.miniBtn}
                    onPress={() => duplicateLayer(layer.id)}
                  >
                    <Text style={styles.miniBtnText}>Dup</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.miniBtn, !canMoveDown && styles.disabled]}
                    disabled={!canMoveDown}
                    onPress={() => mergeLayerDown(layer.id)}
                  >
                    <Text style={styles.miniBtnText}>Merge</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.miniBtn} onPress={clearActiveLayer}>
                    <Text style={styles.miniBtnText}>Clear</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.miniBtn,
                      styles.deleteBtn,
                      activeProject.layers.length <= 1 && styles.disabled,
                    ]}
                    disabled={activeProject.layers.length <= 1}
                    onPress={() => deleteLayer(layer.id)}
                  >
                    <Feather name="trash-2" size={12} color="#FCA5A5" />
                  </TouchableOpacity>
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  panel: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 268,
    maxHeight: '84%',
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
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: UI_COLORS.border,
  },
  title: {
    fontSize: 13,
    fontWeight: '800',
    color: UI_COLORS.text,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: UI_COLORS.accent,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 7,
  },
  addBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  closeBtn: {
    padding: 4,
  },
  opacitySection: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: UI_COLORS.border,
    backgroundColor: UI_COLORS.surfaceElevated,
  },
  list: {
    padding: 10,
    gap: 8,
  },
  layerCard: {
    backgroundColor: UI_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: UI_COLORS.border,
    borderRadius: 10,
    padding: 9,
    gap: 8,
  },
  layerCardActive: {
    borderColor: UI_COLORS.accent,
    backgroundColor: 'rgba(99, 102, 241, 0.12)',
  },
  layerMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconToggle: {
    padding: 4,
    borderRadius: 6,
    backgroundColor: UI_COLORS.bg,
  },
  nameBlock: {
    flex: 1,
  },
  layerName: {
    fontSize: 12,
    fontWeight: '700',
    color: UI_COLORS.text,
  },
  layerMeta: {
    fontSize: 10,
    color: UI_COLORS.textMuted,
  },
  nameInput: {
    backgroundColor: UI_COLORS.bg,
    color: UI_COLORS.text,
    borderWidth: 1,
    borderColor: UI_COLORS.accent,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 3,
    fontSize: 12,
    fontWeight: '700',
  },
  layerActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 5,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: UI_COLORS.border,
  },
  miniBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: UI_COLORS.bg,
    borderWidth: 1,
    borderColor: UI_COLORS.border,
  },
  deleteBtn: {
    backgroundColor: UI_COLORS.dangerSoft,
    borderColor: 'rgba(239, 68, 68, 0.35)',
  },
  miniBtnText: {
    fontSize: 10,
    fontWeight: '700',
    color: UI_COLORS.textSecondary,
  },
  disabled: {
    opacity: 0.3,
  },
});
