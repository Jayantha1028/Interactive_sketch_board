import React from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { UI_COLORS } from '../constants/studioTheme';
import { useStudio } from '../context/StudioContext';
import { ToolType } from '../types/studio';

interface ToolItem {
  id: ToolType;
  label: string;
  shortcut: string;
  icon: (color: string) => React.ReactNode;
}

const TOOLS: ToolItem[] = [
  {
    id: 'select',
    label: 'Select',
    shortcut: 'V',
    icon: (c) => <Feather name="mouse-pointer" size={17} color={c} />,
  },
  {
    id: 'nodeEdit',
    label: 'Warp',
    shortcut: 'A',
    icon: (c) => <MaterialCommunityIcons name="vector-curve" size={18} color={c} />,
  },
  {
    id: 'brush',
    label: 'Brush',
    shortcut: 'B',
    icon: (c) => <MaterialCommunityIcons name="brush" size={17} color={c} />,
  },
  {
    id: 'pen',
    label: 'Pen',
    shortcut: 'N',
    icon: (c) => <Feather name="pen-tool" size={17} color={c} />,
  },
  {
    id: 'pencil',
    label: 'Pencil',
    shortcut: 'P',
    icon: (c) => <MaterialCommunityIcons name="pencil-outline" size={18} color={c} />,
  },
  {
    id: 'marker',
    label: 'Marker',
    shortcut: 'M',
    icon: (c) => <MaterialCommunityIcons name="marker" size={17} color={c} />,
  },
  {
    id: 'shape',
    label: 'Shape',
    shortcut: 'L',
    icon: (c) => <MaterialCommunityIcons name="shape-outline" size={18} color={c} />,
  },
  {
    id: 'fill',
    label: 'Fill',
    shortcut: 'G',
    icon: (c) => <MaterialCommunityIcons name="format-color-fill" size={18} color={c} />,
  },
  {
    id: 'eraser',
    label: 'Eraser',
    shortcut: 'E',
    icon: (c) => <MaterialCommunityIcons name="eraser" size={18} color={c} />,
  },
  {
    id: 'eyedropper',
    label: 'Pick',
    shortcut: 'I',
    icon: (c) => <MaterialCommunityIcons name="eyedropper" size={17} color={c} />,
  },
  {
    id: 'pan',
    label: 'Pan',
    shortcut: 'H',
    icon: (c) => <MaterialCommunityIcons name="hand-back-right-outline" size={17} color={c} />,
  },
];

interface ToolRailProps {
  onOpenColorPicker: () => void;
}

export const ToolRail: React.FC<ToolRailProps> = ({ onOpenColorPicker }) => {
  const { width } = useWindowDimensions();
  const isCompact = width < 760;
  const { activeTool, setActiveTool, strokeColor } = useStudio();

  return (
    <View style={[styles.rail, isCompact ? styles.railHorizontal : styles.railVertical]}>
      <ScrollView
        horizontal={isCompact}
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          isCompact ? styles.scrollRow : styles.scrollCol,
        ]}
      >
        {TOOLS.map((tool) => {
          const active = activeTool === tool.id;
          const color = active ? '#FFFFFF' : UI_COLORS.textSecondary;
          return (
            <TouchableOpacity
              key={tool.id}
              style={[styles.toolBtn, active && styles.toolBtnActive]}
              onPress={() => setActiveTool(tool.id)}
              accessibilityLabel={`${tool.label} (${tool.shortcut})`}
            >
              {tool.icon(color)}
              <Text style={[styles.toolLabel, active && styles.toolLabelActive]}>
                {tool.label}
              </Text>
            </TouchableOpacity>
          );
        })}

        <View style={isCompact ? styles.sepVertical : styles.sepHorizontal} />

        {/* Quick Color Swatch Button */}
        <TouchableOpacity
          style={styles.colorSwatchBtn}
          onPress={onOpenColorPicker}
          accessibilityLabel="Open Color Picker"
        >
          <View style={[styles.colorWell, { backgroundColor: strokeColor }]} />
          <Text style={styles.toolLabel}>Color</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  rail: {
    backgroundColor: UI_COLORS.surface,
    borderColor: UI_COLORS.border,
    zIndex: 15,
  },
  railVertical: {
    width: 62,
    borderRightWidth: 1,
    paddingVertical: 8,
  },
  railHorizontal: {
    height: 62,
    borderTopWidth: 1,
    paddingHorizontal: 8,
  },
  scrollContent: {
    alignItems: 'center',
    gap: 6,
  },
  scrollCol: {
    flexDirection: 'column',
    paddingHorizontal: 6,
  },
  scrollRow: {
    flexDirection: 'row',
    paddingVertical: 6,
  },
  toolBtn: {
    width: 48,
    height: 46,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  toolBtnActive: {
    backgroundColor: UI_COLORS.accent,
    borderColor: UI_COLORS.accentBright,
  },
  toolLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: UI_COLORS.textMuted,
  },
  toolLabelActive: {
    color: '#FFFFFF',
  },
  sepHorizontal: {
    width: 36,
    height: 1,
    backgroundColor: UI_COLORS.border,
    marginVertical: 2,
  },
  sepVertical: {
    width: 1,
    height: 34,
    backgroundColor: UI_COLORS.border,
    marginHorizontal: 2,
  },
  colorSwatchBtn: {
    width: 48,
    height: 46,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    backgroundColor: UI_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: UI_COLORS.border,
  },
  colorWell: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
});
