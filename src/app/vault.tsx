import React, { useEffect, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import Svg, { Path, Rect } from 'react-native-svg';
import { CANVAS_PRESETS, CANVAS_THEMES, UI_COLORS } from '../constants/studioTheme';
import { useStudio } from '../context/StudioContext';
import { ARTIST_TEMPLATES } from '../data/artistTemplates';
import { pointsToSmoothSvgPath } from '../engine/brushPath';
import { pickLocalTextFile } from '../services/exportService';
import { getLocalVaultFootprint } from '../services/vaultStorage';
import { VaultLockGate } from '../components/VaultLockGate';

export default function VaultScreen() {
  const {
    projects,
    activeProject,
    vaultMeta,
    isVaultLocked,
    setupVaultPassphrase,
    disableVaultLock,
    lockVault,
    updateAutoLockMinutes,
    createNewProject,
    createProjectFromTemplate,
    openProject,
    duplicateProjectById,
    deleteProjectById,
    importBundleToVault,
    showNotice,
  } = useStudio();

  const [newTitle, setNewTitle] = useState('');
  const [selectedPresetId, setSelectedPresetId] = useState(CANVAS_PRESETS[0].id);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('blank');
  const [footprintKb, setFootprintKb] = useState<number>(0);

  useEffect(() => {
    getLocalVaultFootprint()
      .then((stat) => setFootprintKb(Math.max(1, Math.round(stat.approximateBytes / 1024))))
      .catch(() => {});
  }, [projects]);

  // Vault security passphrase states
  const [passInput, setPassInput] = useState('');
  const [passError, setPassError] = useState<string | null>(null);
  const [importPass, setImportPass] = useState('');
  const [importJson, setImportJson] = useState('');
  const [showImport, setShowImport] = useState(false);

  const handleCreate = async () => {
    const preset =
      CANVAS_PRESETS.find((p) => p.id === selectedPresetId) ?? CANVAS_PRESETS[0];
    if (selectedTemplateId !== 'blank') {
      await createProjectFromTemplate(preset, selectedTemplateId, newTitle);
    } else {
      await createNewProject(preset, newTitle);
    }
    setNewTitle('');
    router.replace('/');
  };

  const handleOpen = async (id: string) => {
    await openProject(id);
    router.replace('/');
  };

  const handleSetPassphrase = async () => {
    setPassError(null);
    try {
      await setupVaultPassphrase(passInput);
      setPassInput('');
    } catch (err) {
      setPassError(err instanceof Error ? err.message : 'Unable to enable encryption');
    }
  };

  const handlePickBundle = async () => {
    try {
      const picked = await pickLocalTextFile();
      if (picked) {
        setImportJson(picked.text);
        showNotice(`Loaded ${picked.name}`);
      }
    } catch (err) {
      setPassError(err instanceof Error ? err.message : 'Failed to read file');
    }
  };

  const handleImportBundle = async () => {
    setPassError(null);
    try {
      await importBundleToVault(importJson, importPass);
      setImportJson('');
      setImportPass('');
      setShowImport(false);
      router.replace('/');
    } catch (err) {
      setPassError(err instanceof Error ? err.message : 'Failed to decrypt .sketchvault bundle');
    }
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right', 'bottom']}>
      {/* Top Navigation */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Feather name="arrow-left" size={16} color={UI_COLORS.text} />
          <Text style={styles.backText}>Back to Canvas</Text>
        </TouchableOpacity>

        <Text style={styles.headerTitle}>Private Local Vault</Text>

        <View style={styles.headerRight}>
          {vaultMeta.lockEnabled && !isVaultLocked && (
            <TouchableOpacity style={styles.lockNowBtn} onPress={lockVault}>
              <Feather name="lock" size={14} color={UI_COLORS.amber} />
              <Text style={styles.lockNowText}>Lock Now</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollBody}>
        {/* Security Overview & Passphrase Control */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.titleIconRow}>
              <Feather
                name={vaultMeta.lockEnabled ? 'lock' : 'shield'}
                size={18}
                color={UI_COLORS.teal}
              />
              <Text style={styles.cardTitle}>Zero-Knowledge Local Encryption</Text>
            </View>
            <View style={styles.statusPill}>
              <Text style={styles.statusPillText}>
                {vaultMeta.lockEnabled ? 'AES-256-GCM Active' : 'Local Unencrypted'}
              </Text>
            </View>
          </View>
          <Text style={styles.cardDesc}>
            All artworks live strictly on this device ({projects.length} sheet
            {projects.length === 1 ? '' : 's'} • ~{footprintKb} KB local storage) with zero cloud
            sync or AI upload. Enable a passphrase to encrypt saved artworks and hide previews at
            rest.
          </Text>

          {vaultMeta.lockEnabled && (
            <View style={styles.autoLockRow}>
              <Text style={styles.autoLockLabel}>Auto-Lock Inactivity:</Text>
              {([0, 5, 15, 30] as const).map((mins) => {
                const active = (vaultMeta.autoLockMinutes ?? 0) === mins;
                return (
                  <TouchableOpacity
                    key={mins}
                    style={[styles.autoLockChip, active && styles.autoLockChipActive]}
                    onPress={() => updateAutoLockMinutes(mins)}
                  >
                    <Text
                      style={[
                        styles.autoLockChipText,
                        active && styles.autoLockChipTextActive,
                      ]}
                    >
                      {mins === 0 ? 'Off' : `${mins}m`}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          <View style={styles.rowWrap}>
            <TextInput
              style={styles.input}
              placeholder={
                vaultMeta.lockEnabled
                  ? 'Enter new passphrase to rotate key'
                  : 'Set Vault Passphrase (min 4 chars)'
              }
              placeholderTextColor={UI_COLORS.textMuted}
              secureTextEntry
              value={passInput}
              onChangeText={(t) => {
                setPassInput(t);
                setPassError(null);
              }}
            />
            <TouchableOpacity style={styles.primaryBtn} onPress={handleSetPassphrase}>
              <Feather name="key" size={14} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>
                {vaultMeta.lockEnabled ? 'Update Key' : 'Encrypt Vault'}
              </Text>
            </TouchableOpacity>
            {vaultMeta.lockEnabled && (
              <TouchableOpacity
                style={styles.dangerOutlineBtn}
                onPress={async () => {
                  try {
                    await disableVaultLock();
                  } catch (err) {
                    setPassError(err instanceof Error ? err.message : 'Unlock first');
                  }
                }}
              >
                <Text style={styles.dangerOutlineText}>Disable Lock</Text>
              </TouchableOpacity>
            )}
          </View>

          {passError && <Text style={styles.errorText}>{passError}</Text>}
        </View>

        {/* Create New Studio Sheet */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Create New Studio Sheet</Text>
          <View style={styles.presetGrid}>
            {CANVAS_PRESETS.map((preset) => {
              const selected = preset.id === selectedPresetId;
              return (
                <TouchableOpacity
                  key={preset.id}
                  style={[styles.presetCard, selected && styles.presetCardSelected]}
                  onPress={() => setSelectedPresetId(preset.id)}
                >
                  <Text style={styles.presetName}>{preset.name}</Text>
                  <Text style={styles.presetDims}>
                    {preset.width} × {preset.height}
                  </Text>
                  <Text style={styles.presetDesc}>{preset.description}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.autoLockLabel}>Optional Starter Template Guide:</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.templateStrip}
          >
            <TouchableOpacity
              style={[styles.autoLockChip, selectedTemplateId === 'blank' && styles.autoLockChipActive]}
              onPress={() => setSelectedTemplateId('blank')}
            >
              <Text
                style={[
                  styles.autoLockChipText,
                  selectedTemplateId === 'blank' && styles.autoLockChipTextActive,
                ]}
              >
                Blank Sheet
              </Text>
            </TouchableOpacity>
            {ARTIST_TEMPLATES.map((tpl) => {
              const active = selectedTemplateId === tpl.id;
              return (
                <TouchableOpacity
                  key={tpl.id}
                  style={[styles.autoLockChip, active && styles.autoLockChipActive]}
                  onPress={() => setSelectedTemplateId(tpl.id)}
                >
                  <Text style={[styles.autoLockChipText, active && styles.autoLockChipTextActive]}>
                    {tpl.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <View style={styles.rowWrap}>
            <TextInput
              style={styles.input}
              placeholder="Sheet Title (e.g. Character Concept v2)"
              placeholderTextColor={UI_COLORS.textMuted}
              value={newTitle}
              onChangeText={setNewTitle}
            />
            <TouchableOpacity style={styles.primaryBtn} onPress={handleCreate}>
              <Feather name="plus" size={15} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>New Canvas</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.secondaryBtn}
              onPress={() => setShowImport((v) => !v)}
            >
              <Feather name="upload" size={14} color={UI_COLORS.text} />
              <Text style={styles.secondaryBtnText}>Import .sketchvault</Text>
            </TouchableOpacity>
          </View>

          {showImport && (
            <View style={styles.importBox}>
              <View style={styles.rowWrap}>
                <TouchableOpacity style={styles.secondaryBtn} onPress={handlePickBundle}>
                  <Feather name="file" size={14} color={UI_COLORS.text} />
                  <Text style={styles.secondaryBtnText}>Choose .sketchvault File</Text>
                </TouchableOpacity>
                <TextInput
                  style={styles.input}
                  placeholder="Bundle Passphrase"
                  placeholderTextColor={UI_COLORS.textMuted}
                  secureTextEntry
                  value={importPass}
                  onChangeText={setImportPass}
                />
              </View>
              <TextInput
                style={[styles.input, styles.multilineInput]}
                placeholder="Or paste .sketchvault JSON payload here"
                placeholderTextColor={UI_COLORS.textMuted}
                multiline
                value={importJson}
                onChangeText={setImportJson}
              />
              <TouchableOpacity style={styles.primaryBtn} onPress={handleImportBundle}>
                <Feather name="unlock" size={14} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>Decrypt & Import Locally</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Saved Local Artworks */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Local Artworks ({projects.length})</Text>
        </View>

        <View style={styles.projectsGrid}>
          {projects.map((proj) => {
            const isActive = activeProject?.id === proj.id;
            const paperBg = CANVAS_THEMES[proj.theme]?.background ?? '#111622';
            return (
              <View
                key={proj.id}
                style={[styles.projectCard, isActive && styles.projectCardActive]}
              >
                <TouchableOpacity
                  style={styles.thumbBox}
                  onPress={() => handleOpen(proj.id)}
                >
                  {isVaultLocked ? (
                    <View style={styles.lockedThumb}>
                      <Feather name="lock" size={24} color={UI_COLORS.textMuted} />
                      <Text style={styles.lockedThumbText}>Encrypted</Text>
                    </View>
                  ) : (
                    <Svg
                      width="100%"
                      height={140}
                      viewBox={`0 0 ${proj.width} ${proj.height}`}
                    >
                      <Rect width={proj.width} height={proj.height} fill={paperBg} />
                      {proj.previewStrokes.map((st, idx) => (
                        <Path
                          key={`prev-${idx}`}
                          d={pointsToSmoothSvgPath(st.points)}
                          fill="none"
                          stroke={st.color}
                          strokeWidth={Math.max(3, st.width)}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      ))}
                    </Svg>
                  )}
                </TouchableOpacity>

                <View style={styles.projectInfo}>
                  <Text style={styles.projectTitle} numberOfLines={1}>
                    {proj.title}
                  </Text>
                  <Text style={styles.projectMeta}>
                    {proj.width}×{proj.height} • {proj.strokeCount} strokes • {proj.layerCount}{' '}
                    layers
                  </Text>
                  <Text style={styles.hashPreview} numberOfLines={1}>
                    SHA-256: {proj.latestChainHash.slice(0, 16)}...
                  </Text>
                </View>

                <View style={styles.projectActions}>
                  <TouchableOpacity
                    style={styles.openBtn}
                    onPress={() => handleOpen(proj.id)}
                  >
                    <Text style={styles.openBtnText}>
                      {isActive ? 'Resume' : 'Open'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.iconActionBtn}
                    onPress={() => duplicateProjectById(proj.id)}
                  >
                    <Feather name="copy" size={14} color={UI_COLORS.textSecondary} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.iconActionBtn, styles.deleteActionBtn]}
                    onPress={() => deleteProjectById(proj.id)}
                  >
                    <Feather name="trash-2" size={14} color="#FCA5A5" />
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
        </View>
      </ScrollView>

      <VaultLockGate />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: UI_COLORS.bg,
  },
  header: {
    height: 54,
    backgroundColor: UI_COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: UI_COLORS.border,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: UI_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: UI_COLORS.border,
  },
  backText: {
    color: UI_COLORS.text,
    fontSize: 12,
    fontWeight: '700',
  },
  headerTitle: {
    color: UI_COLORS.text,
    fontSize: 15,
    fontWeight: '800',
  },
  headerRight: {
    minWidth: 90,
    alignItems: 'flex-end',
  },
  lockNowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: UI_COLORS.amberSoft,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.4)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  lockNowText: {
    color: UI_COLORS.amber,
    fontSize: 11,
    fontWeight: '800',
  },
  scrollBody: {
    padding: 16,
    gap: 16,
    maxWidth: 1120,
    width: '100%',
    alignSelf: 'center',
  },
  card: {
    backgroundColor: UI_COLORS.surface,
    borderWidth: 1,
    borderColor: UI_COLORS.border,
    borderRadius: 14,
    padding: 16,
    gap: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  titleIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardTitle: {
    color: UI_COLORS.text,
    fontSize: 15,
    fontWeight: '800',
  },
  cardDesc: {
    color: UI_COLORS.textSecondary,
    fontSize: 12,
    lineHeight: 18,
  },
  autoLockRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  autoLockLabel: {
    color: UI_COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  autoLockChip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 7,
    backgroundColor: UI_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: UI_COLORS.border,
  },
  autoLockChipActive: {
    backgroundColor: UI_COLORS.accentSoft,
    borderColor: UI_COLORS.accent,
  },
  autoLockChipText: {
    color: UI_COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  autoLockChipTextActive: {
    color: '#FFFFFF',
  },
  statusPill: {
    backgroundColor: UI_COLORS.tealSoft,
    borderWidth: 1,
    borderColor: 'rgba(20, 184, 166, 0.35)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusPillText: {
    color: '#5EEAD4',
    fontSize: 11,
    fontWeight: '700',
  },
  rowWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    flex: 1,
    minWidth: 200,
    backgroundColor: UI_COLORS.bg,
    color: UI_COLORS.text,
    borderWidth: 1,
    borderColor: UI_COLORS.borderStrong,
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
  },
  multilineInput: {
    minHeight: 72,
    textAlignVertical: 'top',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: UI_COLORS.accent,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 9,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: UI_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: UI_COLORS.borderStrong,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 9,
  },
  secondaryBtnText: {
    color: UI_COLORS.text,
    fontSize: 12,
    fontWeight: '700',
  },
  dangerOutlineBtn: {
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.45)',
    backgroundColor: UI_COLORS.dangerSoft,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 9,
  },
  dangerOutlineText: {
    color: '#FCA5A5',
    fontSize: 12,
    fontWeight: '700',
  },
  errorText: {
    color: '#FCA5A5',
    fontSize: 12,
    fontWeight: '700',
  },
  presetGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  templateStrip: {
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 2,
  },
  presetCard: {
    flexGrow: 1,
    minWidth: 160,
    maxWidth: 220,
    backgroundColor: UI_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: UI_COLORS.border,
    borderRadius: 10,
    padding: 10,
    gap: 3,
  },
  presetCardSelected: {
    borderColor: UI_COLORS.accent,
    backgroundColor: UI_COLORS.accentSoft,
  },
  presetName: {
    color: UI_COLORS.text,
    fontSize: 12,
    fontWeight: '800',
  },
  presetDims: {
    color: UI_COLORS.accentBright,
    fontSize: 11,
    fontWeight: '700',
  },
  presetDesc: {
    color: UI_COLORS.textMuted,
    fontSize: 10,
  },
  importBox: {
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: UI_COLORS.border,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    color: UI_COLORS.text,
    fontSize: 14,
    fontWeight: '800',
  },
  projectsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  projectCard: {
    width: 260,
    flexGrow: 1,
    maxWidth: 340,
    backgroundColor: UI_COLORS.surface,
    borderWidth: 1,
    borderColor: UI_COLORS.border,
    borderRadius: 12,
    overflow: 'hidden',
  },
  projectCardActive: {
    borderColor: UI_COLORS.accent,
  },
  thumbBox: {
    height: 140,
    backgroundColor: UI_COLORS.bg,
    borderBottomWidth: 1,
    borderBottomColor: UI_COLORS.border,
    overflow: 'hidden',
  },
  lockedThumb: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  lockedThumbText: {
    color: UI_COLORS.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  projectInfo: {
    padding: 11,
    gap: 3,
  },
  projectTitle: {
    color: UI_COLORS.text,
    fontSize: 13,
    fontWeight: '800',
  },
  projectMeta: {
    color: UI_COLORS.textSecondary,
    fontSize: 11,
  },
  hashPreview: {
    color: UI_COLORS.teal,
    fontSize: 10,
    fontWeight: '600',
  },
  projectActions: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 11,
    paddingBottom: 11,
  },
  openBtn: {
    flex: 1,
    backgroundColor: UI_COLORS.accent,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
  },
  openBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  iconActionBtn: {
    backgroundColor: UI_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: UI_COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  deleteActionBtn: {
    backgroundColor: UI_COLORS.dangerSoft,
    borderColor: 'rgba(239, 68, 68, 0.35)',
  },
});
