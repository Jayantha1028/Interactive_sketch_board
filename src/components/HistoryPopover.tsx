import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { UI_COLORS } from '../constants/studioTheme';
import { useStudio } from '../context/StudioContext';

interface HistoryPopoverProps {
  onClose: () => void;
}

export const HistoryPopover: React.FC<HistoryPopoverProps> = ({ onClose }) => {
  const { undoHistory, jumpToUndoIndex, undo, redo, canUndo, canRedo, redoCount } = useStudio();

  const reversed = [...undoHistory].reverse();

  return (
    <View style={styles.panel}>
      <View style={styles.header}>
        <Text style={styles.title}>Edit History ({undoHistory.length})</Text>
        <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
          <Feather name="x" size={16} color={UI_COLORS.textSecondary} />
        </TouchableOpacity>
      </View>

      <View style={styles.quickRow}>
        <TouchableOpacity
          style={[styles.quickBtn, !canUndo && styles.disabled]}
          disabled={!canUndo}
          onPress={undo}
        >
          <Feather name="corner-up-left" size={13} color={UI_COLORS.text} />
          <Text style={styles.quickText}>Undo</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.quickBtn, !canRedo && styles.disabled]}
          disabled={!canRedo}
          onPress={redo}
        >
          <Feather name="corner-up-right" size={13} color={UI_COLORS.text} />
          <Text style={styles.quickText}>Redo ({redoCount})</Text>
        </TouchableOpacity>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.list}>
        {reversed.length === 0 ? (
          <Text style={styles.emptyText}>
            No edits yet. Every brush stroke, split erase, warp, and layer change appears here for
            1-tap rollback.
          </Text>
        ) : (
          reversed.map((entry) => (
            <TouchableOpacity
              key={`${entry.index}-${entry.timestamp}`}
              style={styles.item}
              onPress={() => {
                jumpToUndoIndex(entry.index);
                onClose();
              }}
            >
              <View style={styles.dot} />
              <View style={{ flex: 1 }}>
                <Text style={styles.itemLabel}>{entry.label}</Text>
                <Text style={styles.itemMeta}>
                  Step #{entry.index + 1} • {entry.strokeCount} strokes before edit
                </Text>
              </View>
              <Text style={styles.revertText}>Revert</Text>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  panel: {
    position: 'absolute',
    bottom: 84,
    right: 12,
    width: 268,
    maxHeight: '60%',
    backgroundColor: UI_COLORS.surface,
    borderWidth: 1,
    borderColor: UI_COLORS.borderStrong,
    borderRadius: 14,
    zIndex: 32,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.55,
    shadowRadius: 20,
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
  closeBtn: {
    padding: 4,
  },
  quickRow: {
    flexDirection: 'row',
    gap: 8,
    padding: 10,
    borderBottomWidth: 1,
    borderBottomColor: UI_COLORS.border,
    backgroundColor: UI_COLORS.surfaceElevated,
  },
  quickBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: UI_COLORS.bg,
    borderWidth: 1,
    borderColor: UI_COLORS.border,
    borderRadius: 8,
    paddingVertical: 6,
  },
  quickText: {
    fontSize: 11,
    fontWeight: '700',
    color: UI_COLORS.text,
  },
  disabled: {
    opacity: 0.35,
  },
  list: {
    padding: 10,
    gap: 6,
  },
  emptyText: {
    fontSize: 11,
    color: UI_COLORS.textMuted,
    lineHeight: 17,
    padding: 6,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: UI_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: UI_COLORS.border,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: UI_COLORS.accentBright,
  },
  itemLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: UI_COLORS.text,
  },
  itemMeta: {
    fontSize: 10,
    color: UI_COLORS.textMuted,
  },
  revertText: {
    fontSize: 10,
    fontWeight: '800',
    color: UI_COLORS.selection,
  },
});
