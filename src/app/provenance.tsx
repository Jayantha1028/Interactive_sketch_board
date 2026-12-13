import React, { useEffect, useRef, useState } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import Svg, { G, Path, Rect } from 'react-native-svg';
import { CANVAS_THEMES, UI_COLORS } from '../constants/studioTheme';
import { useStudio } from '../context/StudioContext';
import { buildStrokeRenderData } from '../engine/brushPath';
import {
  buildSvgDocument,
  exportLocalFile,
  pickLocalTextFile,
  rasterizeToPngDataUrlWeb,
} from '../services/exportService';
import {
  buildProvenanceCertificate,
  computeProjectContentHash,
  ProvenanceVerificationResult,
  verifyProvenanceCertificate,
} from '../services/provenanceService';
import { exportEncryptedVaultBundle } from '../services/vaultStorage';
import { ProvenanceCertificate } from '../types/studio';
import { VaultLockGate } from '../components/VaultLockGate';

export default function ProvenanceAndExportScreen() {
  const { activeProject, updateProjectSettings, stampCheckpoint, showNotice } = useStudio();

  const [currentHash, setCurrentHash] = useState<string>('');
  const [checkpointLabel, setCheckpointLabel] = useState('Milestone Check');

  // Export states
  const [stripMetadata, setStripMetadata] = useState(true);
  const [transparentPng, setTransparentPng] = useState(false);
  const [pngScale, setPngScale] = useState<1 | 2 | 3>(2);
  const [antiScrapeStrength, setAntiScrapeStrength] = useState<0 | 1 | 2>(1);
  const [watermarkText, setWatermarkText] = useState('');
  const [bundlePass, setBundlePass] = useState('');
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  // Certificate verifier
  const [certJsonInput, setCertJsonInput] = useState('');
  const [verification, setVerification] = useState<ProvenanceVerificationResult | null>(null);

  // Offscreen SVG ref for native PNG rasterization
  const nativeSvgRef = useRef<Svg | null>(null);

  useEffect(() => {
    if (!activeProject) return;
    computeProjectContentHash(activeProject)
      .then(setCurrentHash)
      .catch(() => {});
  }, [activeProject]);

  if (!activeProject) {
    return (
      <SafeAreaView style={styles.screen}>
        <VaultLockGate />
      </SafeAreaView>
    );
  }

  const safeSlug = activeProject.title.replace(/[^a-zA-Z0-9_-]+/g, '_').toLowerCase() || 'artwork';
  const checkpoints = activeProject.provenance.checkpoints;
  const latestChain =
    checkpoints.length > 0
      ? checkpoints[checkpoints.length - 1].chainHash
      : activeProject.provenance.genesisHash;

  const handleStamp = async () => {
    await stampCheckpoint(checkpointLabel);
    setCheckpointLabel('');
    setExportMessage('Timestamped SHA-256 checkpoint added to local ledger.');
  };

  const handleExportSvg = async () => {
    const svgText = buildSvgDocument(activeProject, {
      includeBackground: !transparentPng,
      stripMetadata,
    });
    await exportLocalFile({
      filename: `${safeSlug}.svg`,
      content: svgText,
      mimeType: 'image/svg+xml',
    });
    setExportMessage(`Exported ${safeSlug}.svg (${stripMetadata ? 'metadata stripped' : 'with SHA-256 digest'}).`);
  };

  const handleExportPng = async () => {
    if (Platform.OS === 'web') {
      const dataUrl = rasterizeToPngDataUrlWeb(activeProject, {
        scale: pngScale,
        transparent: transparentPng,
        antiScrapeStrength,
        watermarkText,
      });
      await exportLocalFile({
        filename: `${safeSlug}_${pngScale}x.png`,
        content: dataUrl,
        mimeType: 'image/png',
        isBase64DataUrl: true,
      });
      const shieldTag =
        antiScrapeStrength > 0 ? ` • Anti-Scraper Shield Lv.${antiScrapeStrength}` : '';
      const wmTag = watermarkText.trim() ? ' • Watermarked' : '';
      setExportMessage(
        `Exported clean ${pngScale}x PNG (${activeProject.width * pngScale}×${activeProject.height * pngScale}px${shieldTag}${wmTag}).`
      );
      return;
    }

    if (nativeSvgRef.current) {
      nativeSvgRef.current.toDataURL(
        async (base64: string) => {
          await exportLocalFile({
            filename: `${safeSlug}.png`,
            content: base64,
            mimeType: 'image/png',
            isBase64DataUrl: true,
          });
          setExportMessage(`Exported clean PNG locally.`);
        },
        {
          width: activeProject.width * pngScale,
          height: activeProject.height * pngScale,
        }
      );
    }
  };

  const handleExportEncryptedVault = async () => {
    try {
      const bundle = await exportEncryptedVaultBundle(activeProject, bundlePass);
      await exportLocalFile({
        filename: `${safeSlug}.sketchvault`,
        content: JSON.stringify(bundle, null, 2),
        mimeType: 'application/json',
      });
      setBundlePass('');
      setExportMessage(`Exported AES-256 encrypted ${safeSlug}.sketchvault locally.`);
    } catch (err) {
      setExportMessage(err instanceof Error ? err.message : 'Unable to export encrypted bundle');
    }
  };

  const handleExportProvenance = async () => {
    const cert = await buildProvenanceCertificate(activeProject);
    await exportLocalFile({
      filename: `${safeSlug}.provenance.json`,
      content: JSON.stringify(cert, null, 2),
      mimeType: 'application/json',
    });
    setExportMessage(`Exported ${safeSlug}.provenance.json proof-of-creation ledger.`);
  };

  const handlePickCertificate = async () => {
    const picked = await pickLocalTextFile();
    if (picked) {
      setCertJsonInput(picked.text);
      showNotice(`Loaded ${picked.name}`);
    }
  };

  const handleVerifyCertificate = async () => {
    try {
      const parsed = JSON.parse(certJsonInput) as ProvenanceCertificate;
      const result = await verifyProvenanceCertificate(parsed, activeProject);
      setVerification(result);
    } catch {
      setVerification({
        validChain: false,
        matchesActiveProject: null,
        brokenAtIndex: 0,
        summary: 'Could not parse JSON certificate.',
      });
    }
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Feather name="arrow-left" size={16} color={UI_COLORS.text} />
          <Text style={styles.backText}>Back to Canvas</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>IP Protection & Local Export</Text>
        <View style={{ width: 90 }} />
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        {/* Air-Gapped Privacy Guarantee */}
        <View style={styles.auditBanner}>
          <Feather name="shield" size={20} color={UI_COLORS.teal} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.auditTitle}>100% Air-Gapped Local Execution</Text>
            <Text style={styles.auditSub}>
              Zero AI scraping APIs, zero remote servers, zero analytics. All cryptography,
              rendering, and exports execute directly on your device.
            </Text>
          </View>
        </View>

        {exportMessage && (
          <View style={styles.noticeBox}>
            <Feather name="check-circle" size={15} color={UI_COLORS.teal} />
            <Text style={styles.noticeText}>{exportMessage}</Text>
          </View>
        )}

        {/* Clean Local Exports */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Clean Local Export</Text>

          <View style={styles.toggleRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.toggleTitle}>Strip Identifying Metadata (IP-Clean)</Text>
              <Text style={styles.toggleSub}>
                Removes author name, timestamps, and tool tags from exported SVG/PNG files
              </Text>
            </View>
            <Switch
              value={stripMetadata}
              onValueChange={setStripMetadata}
              trackColor={{ false: UI_COLORS.bg, true: UI_COLORS.teal }}
            />
          </View>

          <View style={styles.toggleRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.toggleTitle}>Transparent Background</Text>
              <Text style={styles.toggleSub}>Omit paper surface fill on PNG / SVG export</Text>
            </View>
            <Switch
              value={transparentPng}
              onValueChange={setTransparentPng}
              trackColor={{ false: UI_COLORS.bg, true: UI_COLORS.accent }}
            />
          </View>

          <View style={styles.scaleRow}>
            <Text style={styles.label}>PNG Resolution Scale:</Text>
            {([1, 2, 3] as const).map((sc) => (
              <TouchableOpacity
                key={sc}
                style={[styles.chip, pngScale === sc && styles.chipActive]}
                onPress={() => setPngScale(sc)}
              >
                <Text style={[styles.chipText, pngScale === sc && styles.chipTextActive]}>
                  {sc}x ({activeProject.width * sc}×{activeProject.height * sc})
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {Platform.OS === 'web' && (
            <>
              <View style={styles.scaleRow}>
                <Text style={styles.label}>Anti-Scraper Pixel Micro-Shield:</Text>
                {[
                  { id: 0 as const, label: 'Off' },
                  { id: 1 as const, label: 'Subtle (±2)' },
                  { id: 2 as const, label: 'Balanced (±4)' },
                ].map((opt) => (
                  <TouchableOpacity
                    key={opt.id}
                    style={[styles.chip, antiScrapeStrength === opt.id && styles.chipActive]}
                    onPress={() => setAntiScrapeStrength(opt.id)}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        antiScrapeStrength === opt.id && styles.chipTextActive,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={styles.bundleRow}>
                <TextInput
                  style={styles.input}
                  placeholder="Optional Client-Proof Diagonal Watermark (e.g. DRAFT • DO NOT TRAIN)"
                  placeholderTextColor={UI_COLORS.textMuted}
                  value={watermarkText}
                  onChangeText={setWatermarkText}
                />
              </View>
            </>
          )}

          <View style={styles.exportBtnsRow}>
            <TouchableOpacity style={styles.primaryBtn} onPress={handleExportPng}>
              <Feather name="image" size={15} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>Export Clean PNG</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.secondaryBtn} onPress={handleExportSvg}>
              <Feather name="code" size={15} color={UI_COLORS.text} />
              <Text style={styles.secondaryBtnText}>Export Vector SVG</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.secondaryBtn} onPress={handleExportProvenance}>
              <Feather name="award" size={15} color={UI_COLORS.teal} />
              <Text style={styles.secondaryBtnText}>Export .provenance.json</Text>
            </TouchableOpacity>
          </View>

          {/* Encrypted .sketchvault export */}
          <View style={styles.bundleRow}>
            <TextInput
              style={styles.input}
              placeholder="Passphrase for .sketchvault archive (min 4 chars)"
              placeholderTextColor={UI_COLORS.textMuted}
              secureTextEntry
              value={bundlePass}
              onChangeText={setBundlePass}
            />
            <TouchableOpacity style={styles.secondaryBtn} onPress={handleExportEncryptedVault}>
              <Feather name="lock" size={14} color={UI_COLORS.amber} />
              <Text style={styles.secondaryBtnText}>Export Encrypted .sketchvault</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Proof-of-Creation Hash Chain */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Cryptographic Proof-of-Creation Ledger</Text>
          <Text style={styles.cardDesc}>
            Each checkpoint binds your artwork state into an immutable local SHA-256 hash chain so
            you can prove creation timeline and authorship without publishing source files.
          </Text>

          <View style={styles.metaGrid}>
            <View style={styles.metaField}>
              <Text style={styles.label}>Local Author / Studio Alias</Text>
              <TextInput
                style={styles.input}
                value={activeProject.authorAlias}
                onChangeText={(txt) => updateProjectSettings({ authorAlias: txt })}
                placeholder="Your studio alias"
                placeholderTextColor={UI_COLORS.textMuted}
              />
            </View>
          </View>

          <View style={styles.hashBox}>
            <Text style={styles.hashLabel}>Genesis Hash (SHA-256)</Text>
            <Text style={styles.hashValue} selectable>
              {activeProject.provenance.genesisHash}
            </Text>
            <Text style={styles.hashLabel}>Current Canvas Geometry Digest</Text>
            <Text style={styles.hashValue} selectable>
              {currentHash || 'Computing...'}
            </Text>
            <Text style={styles.hashLabel}>Latest Chain Link Digest</Text>
            <Text style={styles.hashValue} selectable>
              {latestChain}
            </Text>
          </View>

          <View style={styles.bundleRow}>
            <TextInput
              style={styles.input}
              value={checkpointLabel}
              onChangeText={setCheckpointLabel}
              placeholder="Checkpoint label (e.g. Lineart Approved)"
              placeholderTextColor={UI_COLORS.textMuted}
            />
            <TouchableOpacity style={styles.primaryBtn} onPress={handleStamp}>
              <Feather name="check-square" size={15} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>Stamp Checkpoint</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.timeline}>
            {[...checkpoints].reverse().map((cp, revIdx) => (
              <View key={cp.id} style={styles.cpRow}>
                <View style={styles.cpDot} />
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={styles.cpTop}>
                    <Text style={styles.cpLabel}>
                      #{checkpoints.length - revIdx} — {cp.label}
                    </Text>
                    <Text style={styles.cpTime}>
                      {new Date(cp.timestamp).toLocaleString()}
                    </Text>
                  </View>
                  <Text style={styles.cpMeta}>
                    {cp.strokeCount} strokes • {cp.layerCount} layers • Chain:{' '}
                    {cp.chainHash.slice(0, 20)}...
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </View>

        {/* Certificate Verifier */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Verify Provenance Certificate</Text>
          <Text style={styles.cardDesc}>
            Load or paste any `.provenance.json` certificate to verify every SHA-256 hash link
            offline and check if it matches your current open canvas.
          </Text>

          <View style={styles.exportBtnsRow}>
            <TouchableOpacity style={styles.secondaryBtn} onPress={handlePickCertificate}>
              <Feather name="file-text" size={14} color={UI_COLORS.text} />
              <Text style={styles.secondaryBtnText}>Choose .provenance.json</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.primaryBtn} onPress={handleVerifyCertificate}>
              <Feather name="shield" size={14} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>Verify Hash Chain</Text>
            </TouchableOpacity>
          </View>

          <TextInput
            style={[styles.input, styles.multilineInput]}
            placeholder="Paste .provenance.json contents here..."
            placeholderTextColor={UI_COLORS.textMuted}
            multiline
            value={certJsonInput}
            onChangeText={setCertJsonInput}
          />

          {verification && (
            <View
              style={[
                styles.verifyResult,
                verification.validChain ? styles.verifyOk : styles.verifyFail,
              ]}
            >
              <Feather
                name={verification.validChain ? 'check-circle' : 'alert-triangle'}
                size={16}
                color={verification.validChain ? '#5EEAD4' : '#FCA5A5'}
              />
              <Text
                style={[
                  styles.verifyText,
                  { color: verification.validChain ? '#5EEAD4' : '#FCA5A5' },
                ]}
              >
                {verification.summary}
              </Text>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Hidden Native SVG surface for toDataURL PNG rasterization on iOS / Android */}
      {Platform.OS !== 'web' && (
        <View style={styles.offscreenHost} pointerEvents="none">
          <Svg
            ref={nativeSvgRef}
            width={activeProject.width}
            height={activeProject.height}
            viewBox={`0 0 ${activeProject.width} ${activeProject.height}`}
          >
            {!transparentPng && (
              <Rect
                width={activeProject.width}
                height={activeProject.height}
                fill={CANVAS_THEMES[activeProject.theme].background}
              />
            )}
            {activeProject.layers
              .filter((l) => l.visible)
              .map((layer) => (
                <G key={layer.id} opacity={layer.opacity}>
                  {activeProject.strokes
                    .filter((s) => s.layerId === layer.id)
                    .map((stroke) => {
                      const render = buildStrokeRenderData(stroke);
                      if (!render.d) return null;
                      return render.mode === 'fill' ? (
                        <Path
                          key={stroke.id}
                          d={render.d}
                          fill={stroke.color}
                          fillOpacity={render.opacity}
                        />
                      ) : (
                        <G key={stroke.id}>
                          {render.fillColor && (
                            <Path
                              d={render.d}
                              fill={render.fillColor}
                              fillOpacity={render.fillOpacity ?? render.opacity}
                              stroke="none"
                            />
                          )}
                          {render.secondaryPass && (
                            <Path
                              d={render.d}
                              fill="none"
                              stroke={stroke.color}
                              strokeWidth={render.secondaryPass.strokeWidth}
                              strokeOpacity={render.secondaryPass.opacity}
                              strokeLinecap={render.lineCap}
                              strokeLinejoin={render.lineJoin}
                              strokeDasharray={render.secondaryPass.dashArray}
                            />
                          )}
                          <Path
                            d={render.d}
                            fill="none"
                            stroke={stroke.color}
                            strokeWidth={render.strokeWidth}
                            strokeOpacity={render.opacity}
                            strokeLinecap={render.lineCap}
                            strokeLinejoin={render.lineJoin}
                            strokeDasharray={render.dashArray}
                          />
                        </G>
                      );
                    })}
                </G>
              ))}
          </Svg>
        </View>
      )}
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
  body: {
    padding: 16,
    gap: 16,
    maxWidth: 960,
    width: '100%',
    alignSelf: 'center',
  },
  auditBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: UI_COLORS.tealSoft,
    borderWidth: 1,
    borderColor: 'rgba(20, 184, 166, 0.35)',
    borderRadius: 12,
    padding: 14,
  },
  auditTitle: {
    color: '#5EEAD4',
    fontSize: 13,
    fontWeight: '800',
  },
  auditSub: {
    color: UI_COLORS.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: UI_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: UI_COLORS.teal,
    borderRadius: 10,
    padding: 10,
  },
  noticeText: {
    color: '#5EEAD4',
    fontSize: 12,
    fontWeight: '700',
  },
  card: {
    backgroundColor: UI_COLORS.surface,
    borderWidth: 1,
    borderColor: UI_COLORS.border,
    borderRadius: 14,
    padding: 16,
    gap: 12,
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
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  toggleTitle: {
    color: UI_COLORS.text,
    fontSize: 13,
    fontWeight: '700',
  },
  toggleSub: {
    color: UI_COLORS.textMuted,
    fontSize: 11,
  },
  scaleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  label: {
    color: UI_COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: UI_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: UI_COLORS.border,
  },
  chipActive: {
    backgroundColor: UI_COLORS.accentSoft,
    borderColor: UI_COLORS.accent,
  },
  chipText: {
    color: UI_COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  exportBtnsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  bundleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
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
  metaGrid: {
    gap: 8,
  },
  metaField: {
    gap: 5,
  },
  input: {
    flex: 1,
    minWidth: 220,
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
    minHeight: 74,
    textAlignVertical: 'top',
  },
  hashBox: {
    backgroundColor: UI_COLORS.bg,
    borderWidth: 1,
    borderColor: UI_COLORS.border,
    borderRadius: 10,
    padding: 12,
    gap: 4,
  },
  hashLabel: {
    color: UI_COLORS.textMuted,
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    marginTop: 4,
  },
  hashValue: {
    color: UI_COLORS.teal,
    fontSize: 11,
    fontWeight: '600',
  },
  timeline: {
    gap: 8,
    marginTop: 4,
  },
  cpRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: UI_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: UI_COLORS.border,
    borderRadius: 9,
    padding: 10,
  },
  cpDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: UI_COLORS.teal,
    marginTop: 5,
  },
  cpTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 4,
  },
  cpLabel: {
    color: UI_COLORS.text,
    fontSize: 12,
    fontWeight: '800',
  },
  cpTime: {
    color: UI_COLORS.textMuted,
    fontSize: 10,
  },
  cpMeta: {
    color: UI_COLORS.textSecondary,
    fontSize: 11,
  },
  verifyResult: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 9,
    padding: 10,
    borderWidth: 1,
  },
  verifyOk: {
    backgroundColor: UI_COLORS.tealSoft,
    borderColor: 'rgba(20, 184, 166, 0.4)',
  },
  verifyFail: {
    backgroundColor: UI_COLORS.dangerSoft,
    borderColor: 'rgba(239, 68, 68, 0.4)',
  },
  verifyText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
  },
  offscreenHost: {
    position: 'absolute',
    left: -99999,
    top: -99999,
    opacity: 0,
  },
});
