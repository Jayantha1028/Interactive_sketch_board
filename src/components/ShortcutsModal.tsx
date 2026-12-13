import React from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { UI_COLORS } from '../constants/studioTheme';

interface ShortcutsModalProps {
  visible: boolean;
  onClose: () => void;
}

const TOOL_SHORTCUTS = [
  { key: 'B', desc: 'Calligraphic Variable-Width Brush' },
  { key: 'N', desc: 'Technical Uniform Pen' },
  { key: 'P', desc: 'Textured Graphite Pencil' },
  { key: 'M', desc: 'Semi-Transparent Chisel Marker' },
  { key: 'L', desc: 'Geometric Shape (Line / Rect / Ellipse)' },
  { key: 'G', desc: 'Vector Bucket Fill / Recolor' },
  { key: 'E', desc: 'Eraser (Split Segment or Whole Stroke)' },
  { key: 'V', desc: 'Select, Move, Scale & Rotate (Box or Lasso)' },
  { key: 'A', desc: 'Node Warp — Bend Existing Curves Smoothly' },
  { key: 'I', desc: 'Eyedropper Color Picker' },
  { key: 'H / Space', desc: 'Pan Viewport' },
];

const WORKFLOW_SHORTCUTS = [
  { key: 'Cmd/Ctrl + C', desc: 'Copy Selected Strokes (Cross-Layer & Cross-Sheet)' },
  { key: 'Cmd/Ctrl + X', desc: 'Cut Selected Strokes to Clipboard' },
  { key: 'Cmd/Ctrl + V', desc: 'Paste Copied Strokes onto Active Layer' },
  { key: 'Cmd/Ctrl + Shift + V', desc: 'Paste in Place (Exact Original Coordinates)' },
  { key: 'Cmd/Ctrl + D', desc: 'Duplicate Selection Immediately' },
  { key: 'Cmd/Ctrl + Z', desc: 'Undo Last Action' },
  { key: 'Cmd/Ctrl + Shift + Z', desc: 'Redo Action' },
  { key: 'Cmd/Ctrl + A', desc: 'Select All Strokes on Active Layer' },
  { key: 'Cmd/Ctrl + Shift + L', desc: 'Lock Encrypted Vault Immediately' },
  { key: 'F', desc: 'Flip Canvas View Horizontally (Anatomy Check)' },
  { key: '[ / ]', desc: 'Decrease / Increase Brush Size' },
  { key: 'Shift + Drag', desc: 'Constrain Lines/Shapes or Multi-Select' },
  { key: '2-Finger Tap / Pinch', desc: 'Touch: 2-Finger Tap Undo • 3-Finger Tap Redo • Pinch Zoom' },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ visible, onClose }) => {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Feather name="help-circle" size={18} color={UI_COLORS.accentBright} />
              <Text style={styles.title}>Studio Shortcuts & Gestures</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Feather name="x" size={18} color={UI_COLORS.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            <Text style={styles.sectionTitle}>Drawing & Correction Tools</Text>
            {TOOL_SHORTCUTS.map((item) => (
              <View key={item.key} style={styles.row}>
                <View style={styles.keyPill}>
                  <Text style={styles.keyText}>{item.key}</Text>
                </View>
                <Text style={styles.descText}>{item.desc}</Text>
              </View>
            ))}

            <Text style={[styles.sectionTitle, { marginTop: 10 }]}>
              Correction, Viewport & IP Security
            </Text>
            {WORKFLOW_SHORTCUTS.map((item) => (
              <View key={item.key} style={styles.row}>
                <View style={styles.keyPill}>
                  <Text style={styles.keyText}>{item.key}</Text>
                </View>
                <Text style={styles.descText}>{item.desc}</Text>
              </View>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(7, 9, 14, 0.78)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 540,
    maxHeight: '85%',
    backgroundColor: UI_COLORS.surface,
    borderWidth: 1,
    borderColor: UI_COLORS.borderStrong,
    borderRadius: 16,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: UI_COLORS.border,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
    color: UI_COLORS.text,
  },
  closeBtn: {
    padding: 4,
  },
  body: {
    padding: 16,
    gap: 8,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: UI_COLORS.teal,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
    marginBottom: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(39, 49, 66, 0.5)',
  },
  keyPill: {
    minWidth: 112,
    backgroundColor: UI_COLORS.bg,
    borderWidth: 1,
    borderColor: UI_COLORS.borderStrong,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    alignItems: 'center',
  },
  keyText: {
    fontSize: 11,
    fontWeight: '800',
    color: UI_COLORS.accentBright,
  },
  descText: {
    flex: 1,
    fontSize: 12,
    color: UI_COLORS.textSecondary,
  },
});
