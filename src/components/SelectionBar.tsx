import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { UI_COLORS } from '../constants/studioTheme';
import { useStudio } from '../context/StudioContext';

const QUICK_RECOLORS = [
  '#FFFFFF',
  '#0F172A',
  '#38BDF8',
  '#F43F5E',
  '#FACC15',
  '#22C55E',
  '#818CF8',
];

export const SelectionBar: React.FC = () => {
  const {
    activeProject,
    selectedStrokeIds,
    setActiveTool,
    applyStyleToSelected,
    smoothSelectedStrokes,
    straightenSelectedStrokes,
    snapSelectedToShapes,
    flipSelectedStrokes,
    closeSelectedLoops,
    toggleFillSelectedStrokes,
    duplicateSelectedStrokes,
    clipboardCount,
    copySelectedStrokes,
    cutSelectedStrokes,
    pasteStrokes,
    deleteSelectedStrokes,
    reorderSelectedStrokes,
    moveSelectedToLayer,
  } = useStudio();

  const [menuMode, setMenuMode] = useState<'none' | 'more' | 'layer'>('none');

  if (selectedStrokeIds.length === 0 || !activeProject) {
    return null;
  }

  const firstStroke = activeProject.strokes.find((s) => s.id === selectedStrokeIds[0]);
  const currentWidth = firstStroke?.width ?? 4;
  const hasFill = Boolean(firstStroke?.fillColor);

  return (
    <View style={styles.wrapper} pointerEvents="box-none">
      <View style={styles.bar}>
        <View style={styles.countBadge}>
          <Text style={styles.countText}>{selectedStrokeIds.length} sel</Text>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.actionsRow}
        >
          {/* Quick Recolor Swatches */}
          <View style={styles.swatchRow}>
            {QUICK_RECOLORS.map((hex) => (
              <TouchableOpacity
                key={`sel-c-${hex}`}
                style={[styles.miniSwatch, { backgroundColor: hex }]}
                onPress={() => applyStyleToSelected({ color: hex })}
              />
            ))}
          </View>

          <View style={styles.vDivider} />

          {/* Width +/- */}
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => applyStyleToSelected({ width: Math.max(1, currentWidth - 2) })}
            accessibilityLabel="Decrease selected width"
          >
            <Feather name="minus" size={12} color={UI_COLORS.text} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => applyStyleToSelected({ width: Math.min(64, currentWidth + 2) })}
            accessibilityLabel="Increase selected width"
          >
            <Feather name="plus" size={12} color={UI_COLORS.text} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionBtn, hasFill && styles.activeChip]}
            onPress={toggleFillSelectedStrokes}
          >
            <MaterialCommunityIcons
              name="format-color-fill"
              size={13}
              color={hasFill ? '#FFFFFF' : UI_COLORS.selection}
            />
            <Text style={styles.actionText}>{hasFill ? 'Unfill' : 'Fill'}</Text>
          </TouchableOpacity>

          <View style={styles.vDivider} />

          <TouchableOpacity style={styles.actionBtn} onPress={smoothSelectedStrokes}>
            <MaterialCommunityIcons name="wave" size={13} color={UI_COLORS.selection} />
            <Text style={styles.actionText}>Smooth</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.actionBtn} onPress={straightenSelectedStrokes}>
            <MaterialCommunityIcons name="vector-line" size={13} color={UI_COLORS.selection} />
            <Text style={styles.actionText}>Straight</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.actionBtn} onPress={() => setActiveTool('nodeEdit')}>
            <MaterialCommunityIcons name="vector-curve" size={13} color={UI_COLORS.selection} />
            <Text style={styles.actionText}>Warp</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.actionBtn} onPress={() => flipSelectedStrokes('x')}>
            <MaterialCommunityIcons name="flip-horizontal" size={13} color={UI_COLORS.text} />
            <Text style={styles.actionText}>Flip</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.actionBtn} onPress={copySelectedStrokes}>
            <Feather name="copy" size={12} color={UI_COLORS.selection} />
            <Text style={styles.actionText}>Copy</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.actionBtn} onPress={cutSelectedStrokes}>
            <Feather name="scissors" size={12} color={UI_COLORS.amber} />
            <Text style={styles.actionText}>Cut</Text>
          </TouchableOpacity>

          {clipboardCount > 0 && (
            <TouchableOpacity style={styles.actionBtn} onPress={() => pasteStrokes(false)}>
              <Feather name="clipboard" size={12} color={UI_COLORS.teal} />
              <Text style={styles.actionText}>Paste</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity style={styles.actionBtn} onPress={duplicateSelectedStrokes}>
            <Feather name="plus-square" size={12} color={UI_COLORS.text} />
            <Text style={styles.actionText}>Dup</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionBtn, menuMode !== 'none' && styles.activeChip]}
            onPress={() => setMenuMode((m) => (m === 'none' ? 'more' : 'none'))}
          >
            <Feather name="more-horizontal" size={13} color={UI_COLORS.text} />
            <Text style={styles.actionText}>More</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.deleteBtn} onPress={deleteSelectedStrokes}>
            <Feather name="trash-2" size={12} color="#FCA5A5" />
            <Text style={styles.deleteText}>Del</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      {menuMode === 'more' && (
        <View style={styles.subMenu}>
          {clipboardCount > 0 && (
            <TouchableOpacity
              style={styles.subBtn}
              onPress={() => {
                pasteStrokes(true);
                setMenuMode('none');
              }}
            >
              <Feather name="clipboard" size={12} color={UI_COLORS.teal} />
              <Text style={styles.subText}>Paste in Place</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={styles.subBtn}
            onPress={() => {
              snapSelectedToShapes();
              setMenuMode('none');
            }}
          >
            <MaterialCommunityIcons name="shape-plus" size={13} color={UI_COLORS.selection} />
            <Text style={styles.subText}>Snap Shape</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.subBtn}
            onPress={() => {
              closeSelectedLoops();
              setMenuMode('none');
            }}
          >
            <MaterialCommunityIcons name="vector-polygon" size={13} color={UI_COLORS.selection} />
            <Text style={styles.subText}>Close Loop</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.subBtn}
            onPress={() => {
              flipSelectedStrokes('y');
              setMenuMode('none');
            }}
          >
            <MaterialCommunityIcons name="flip-vertical" size={13} color={UI_COLORS.text} />
            <Text style={styles.subText}>Flip V</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.subBtn}
            onPress={() => {
              reorderSelectedStrokes('front');
              setMenuMode('none');
            }}
          >
            <Feather name="arrow-up" size={12} color={UI_COLORS.text} />
            <Text style={styles.subText}>Front</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.subBtn}
            onPress={() => {
              reorderSelectedStrokes('back');
              setMenuMode('none');
            }}
          >
            <Feather name="arrow-down" size={12} color={UI_COLORS.text} />
            <Text style={styles.subText}>Back</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.subBtn} onPress={() => setMenuMode('layer')}>
            <Feather name="layers" size={12} color={UI_COLORS.text} />
            <Text style={styles.subText}>Move Layer</Text>
          </TouchableOpacity>
        </View>
      )}

      {menuMode === 'layer' && (
        <View style={styles.subMenu}>
          <Text style={styles.layerMenuTitle}>Move to:</Text>
          {activeProject.layers.map((layer) => (
            <TouchableOpacity
              key={layer.id}
              style={styles.subBtn}
              onPress={() => {
                moveSelectedToLayer(layer.id);
                setMenuMode('none');
              }}
            >
              <Text style={styles.subText}>{layer.name}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 10,
    alignItems: 'center',
    zIndex: 25,
    gap: 6,
  },
  bar: {
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(19, 24, 34, 0.96)',
    borderWidth: 1,
    borderColor: UI_COLORS.borderStrong,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 5,
    gap: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 10,
  },
  countBadge: {
    backgroundColor: UI_COLORS.accentSoft,
    borderWidth: 1,
    borderColor: UI_COLORS.accent,
    borderRadius: 7,
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  countText: {
    fontSize: 11,
    fontWeight: '800',
    color: UI_COLORS.accentBright,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  swatchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  miniSwatch: {
    width: 17,
    height: 17,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  vDivider: {
    width: 1,
    height: 16,
    backgroundColor: UI_COLORS.border,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: UI_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: UI_COLORS.border,
    borderRadius: 7,
    paddingHorizontal: 7,
    paddingVertical: 5,
  },
  activeChip: {
    backgroundColor: UI_COLORS.accentSoft,
    borderColor: UI_COLORS.accent,
  },
  actionText: {
    fontSize: 11,
    fontWeight: '700',
    color: UI_COLORS.text,
  },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: UI_COLORS.dangerSoft,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.4)',
    borderRadius: 7,
    paddingHorizontal: 7,
    paddingVertical: 5,
  },
  deleteText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FCA5A5',
  },
  subMenu: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: UI_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: UI_COLORS.borderStrong,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    maxWidth: '95%',
  },
  layerMenuTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: UI_COLORS.textSecondary,
  },
  subBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: UI_COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: UI_COLORS.border,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  subText: {
    fontSize: 11,
    fontWeight: '700',
    color: UI_COLORS.text,
  },
});
