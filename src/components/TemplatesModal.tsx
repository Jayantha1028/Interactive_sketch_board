import React, { useMemo, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import Svg, { Path, Rect } from 'react-native-svg';
import { CANVAS_PRESETS, CANVAS_THEMES, UI_COLORS } from '../constants/studioTheme';
import { useStudio } from '../context/StudioContext';
import { ARTIST_TEMPLATES, TemplateCategory } from '../data/artistTemplates';
import { buildStrokeRenderData } from '../engine/brushPath';

interface TemplatesModalProps {
  visible: boolean;
  onClose: () => void;
}

const CATEGORIES: ('All' | TemplateCategory)[] = [
  'All',
  'Perspective',
  'Anatomy',
  'Storyboard & Comic',
  'Design & Iso',
];

export const TemplatesModal: React.FC<TemplatesModalProps> = ({ visible, onClose }) => {
  const { activeProject, applyTemplateToCanvas, createProjectFromTemplate } = useStudio();
  const [category, setCategory] = useState<'All' | TemplateCategory>('All');

  const docW = activeProject?.width ?? 1400;
  const docH = activeProject?.height ?? 1050;
  const paperBg = activeProject ? CANVAS_THEMES[activeProject.theme].background : '#111622';

  const filtered = useMemo(
    () =>
      category === 'All'
        ? ARTIST_TEMPLATES
        : ARTIST_TEMPLATES.filter((t) => t.category === category),
    [category]
  );

  const previews = useMemo(() => {
    const map = new Map<string, ReturnType<typeof ARTIST_TEMPLATES[number]['buildStrokes']>>();
    for (const tpl of filtered) {
      map.set(tpl.id, tpl.buildStrokes(400, 280, 'preview', tpl.recommendedColor));
    }
    return map;
  }, [filtered]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Feather name="layout" size={18} color={UI_COLORS.accentBright} />
              <View>
                <Text style={styles.title}>Artist Drawing Templates</Text>
                <Text style={styles.subtitle}>
                  100% local parametric vector guides ({docW}×{docH})
                </Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Feather name="x" size={18} color={UI_COLORS.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Category Filter Chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
          >
            {CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <TouchableOpacity
                  key={cat}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                  onPress={() => setCategory(cat)}
                >
                  <Text style={[styles.filterText, active && styles.filterTextActive]}>
                    {cat}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.grid}>
            {filtered.map((tpl) => {
              const previewStrokes = previews.get(tpl.id) ?? [];
              return (
                <View key={tpl.id} style={styles.tplCard}>
                  <View style={styles.previewBox}>
                    <Svg width="100%" height={132} viewBox="0 0 400 280">
                      <Rect width={400} height={280} fill={paperBg} />
                      {previewStrokes.map((st) => {
                        const render = buildStrokeRenderData(st);
                        return (
                          <Path
                            key={st.id}
                            d={render.d}
                            fill="none"
                            stroke={st.color}
                            strokeWidth={Math.max(1.5, st.width)}
                            strokeOpacity={Math.min(1, st.opacity + 0.15)}
                            strokeLinecap={render.lineCap}
                            strokeLinejoin={render.lineJoin}
                          />
                        );
                      })}
                    </Svg>
                    <View style={styles.catBadge}>
                      <Text style={styles.catBadgeText}>{tpl.category}</Text>
                    </View>
                  </View>

                  <View style={styles.tplBody}>
                    <Text style={styles.tplTitle}>{tpl.name}</Text>
                    <Text style={styles.tplDesc}>{tpl.description}</Text>

                    <View style={styles.actionsRow}>
                      <TouchableOpacity
                        style={styles.primaryBtn}
                        onPress={() => {
                          applyTemplateToCanvas(tpl.id, 'locked-guide');
                          onClose();
                        }}
                      >
                        <Feather name="lock" size={12} color="#FFFFFF" />
                        <Text style={styles.primaryBtnText}>Trace Guide</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.secondaryBtn}
                        onPress={() => {
                          applyTemplateToCanvas(tpl.id, 'editable');
                          onClose();
                        }}
                      >
                        <Feather name="edit-3" size={12} color={UI_COLORS.text} />
                        <Text style={styles.secondaryBtnText}>Editable</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.secondaryBtn}
                        onPress={async () => {
                          await createProjectFromTemplate(CANVAS_PRESETS[0], tpl.id);
                          onClose();
                        }}
                      >
                        <Feather name="file-plus" size={12} color={UI_COLORS.teal} />
                        <Text style={styles.secondaryBtnText}>New Sheet</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(7, 9, 14, 0.82)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 880,
    maxHeight: '88%',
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
    gap: 10,
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
    color: UI_COLORS.text,
  },
  subtitle: {
    fontSize: 11,
    color: UI_COLORS.textMuted,
  },
  closeBtn: {
    padding: 4,
  },
  filterRow: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: UI_COLORS.border,
    backgroundColor: UI_COLORS.surfaceElevated,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: UI_COLORS.bg,
    borderWidth: 1,
    borderColor: UI_COLORS.border,
  },
  filterChipActive: {
    backgroundColor: UI_COLORS.accentSoft,
    borderColor: UI_COLORS.accent,
  },
  filterText: {
    fontSize: 11,
    fontWeight: '700',
    color: UI_COLORS.textSecondary,
  },
  filterTextActive: {
    color: '#FFFFFF',
  },
  grid: {
    padding: 16,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  tplCard: {
    width: 260,
    flexGrow: 1,
    maxWidth: 400,
    backgroundColor: UI_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: UI_COLORS.border,
    borderRadius: 12,
    overflow: 'hidden',
  },
  previewBox: {
    height: 132,
    backgroundColor: UI_COLORS.bg,
    borderBottomWidth: 1,
    borderBottomColor: UI_COLORS.border,
    position: 'relative',
    overflow: 'hidden',
  },
  catBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(11, 14, 20, 0.85)',
    borderWidth: 1,
    borderColor: UI_COLORS.borderStrong,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  catBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: UI_COLORS.textSecondary,
  },
  tplBody: {
    padding: 12,
    gap: 6,
  },
  tplTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: UI_COLORS.text,
  },
  tplDesc: {
    fontSize: 11,
    color: UI_COLORS.textSecondary,
    lineHeight: 16,
    minHeight: 32,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: UI_COLORS.accent,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 7,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: UI_COLORS.bg,
    borderWidth: 1,
    borderColor: UI_COLORS.borderStrong,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 7,
  },
  secondaryBtnText: {
    color: UI_COLORS.text,
    fontSize: 11,
    fontWeight: '700',
  },
});
