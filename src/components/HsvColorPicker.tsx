import React, { useMemo, useState } from 'react';
import {
  GestureResponderEvent,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { ARTIST_PALETTES, UI_COLORS } from '../constants/studioTheme';
import { hexToHsv, hsvToHex, normalizeHex } from '../engine/colorUtils';

interface HsvColorPickerProps {
  color: string;
  recentColors: string[];
  onChangeColor: (hex: string) => void;
}

const SV_WIDTH = 228;
const SV_HEIGHT = 136;
const HUE_HEIGHT = 20;

export const HsvColorPicker: React.FC<HsvColorPickerProps> = ({
  color,
  recentColors,
  onChangeColor,
}) => {
  const hsv = useMemo(() => hexToHsv(color), [color]);
  const [editingHex, setEditingHex] = useState(false);
  const [hexDraft, setHexDraft] = useState(color.toUpperCase());
  const [paletteIndex, setPaletteIndex] = useState(0);

  const handleSvEvent = (e: GestureResponderEvent) => {
    const { locationX, locationY } = e.nativeEvent;
    const s = Math.round((Math.max(0, Math.min(SV_WIDTH, locationX)) / SV_WIDTH) * 100);
    const v = Math.round((1 - Math.max(0, Math.min(SV_HEIGHT, locationY)) / SV_HEIGHT) * 100);
    onChangeColor(hsvToHex(hsv.h, s, v));
  };

  const handleHueEvent = (e: GestureResponderEvent) => {
    const { locationX } = e.nativeEvent;
    const h = Math.round((Math.max(0, Math.min(SV_WIDTH, locationX)) / SV_WIDTH) * 360);
    onChangeColor(hsvToHex(h, hsv.s, hsv.v));
  };

  const pureHueHex = hsvToHex(hsv.h, 100, 100);
  const knobX = (hsv.s / 100) * SV_WIDTH;
  const knobY = (1 - hsv.v / 100) * SV_HEIGHT;
  const hueX = (hsv.h / 360) * SV_WIDTH;

  return (
    <View style={styles.container}>
      {/* Saturation / Value Interactive Field */}
      <View
        style={styles.svBox}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={handleSvEvent}
        onResponderMove={handleSvEvent}
      >
        <Svg width={SV_WIDTH} height={SV_HEIGHT}>
          <Defs>
            <LinearGradient id="satGrad" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity="1" />
              <Stop offset="1" stopColor={pureHueHex} stopOpacity="1" />
            </LinearGradient>
            <LinearGradient id="valGrad" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#000000" stopOpacity="0" />
              <Stop offset="1" stopColor="#000000" stopOpacity="1" />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={SV_WIDTH} height={SV_HEIGHT} rx={8} fill="url(#satGrad)" />
          <Rect x={0} y={0} width={SV_WIDTH} height={SV_HEIGHT} rx={8} fill="url(#valGrad)" />
          <Circle cx={knobX} cy={knobY} r={7} stroke="#FFFFFF" strokeWidth={2} fill={color} />
          <Circle cx={knobX} cy={knobY} r={8.5} stroke="#0B0E14" strokeWidth={1} fill="none" />
        </Svg>
      </View>

      {/* Rainbow Hue Slider */}
      <View
        style={styles.hueBox}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={handleHueEvent}
        onResponderMove={handleHueEvent}
      >
        <Svg width={SV_WIDTH} height={HUE_HEIGHT}>
          <Defs>
            <LinearGradient id="hueGrad" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor="#FF0000" />
              <Stop offset="0.17" stopColor="#FFFF00" />
              <Stop offset="0.33" stopColor="#00FF00" />
              <Stop offset="0.5" stopColor="#00FFFF" />
              <Stop offset="0.67" stopColor="#0000FF" />
              <Stop offset="0.83" stopColor="#FF00FF" />
              <Stop offset="1" stopColor="#FF0000" />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={2} width={SV_WIDTH} height={HUE_HEIGHT - 4} rx={8} fill="url(#hueGrad)" />
          <Circle
            cx={hueX}
            cy={HUE_HEIGHT / 2}
            r={8}
            fill={pureHueHex}
            stroke="#FFFFFF"
            strokeWidth={2.5}
          />
        </Svg>
      </View>

      {/* Active Swatch + Hex Input */}
      <View style={styles.hexRow}>
        <View style={[styles.activeSwatch, { backgroundColor: color }]} />
        <TextInput
          style={styles.hexInput}
          value={editingHex ? hexDraft : color.toUpperCase()}
          onFocus={() => {
            setHexDraft(color.toUpperCase());
            setEditingHex(true);
          }}
          onBlur={() => setEditingHex(false)}
          onChangeText={(txt) => {
            setHexDraft(txt);
            const valid = normalizeHex(txt);
            if (valid) {
              onChangeColor(valid);
            }
          }}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={7}
          placeholder="#FFFFFF"
          placeholderTextColor={UI_COLORS.textMuted}
        />
      </View>

      {/* Recent Colors */}
      {recentColors.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Recent</Text>
          <View style={styles.swatchGrid}>
            {recentColors.slice(0, 8).map((c) => (
              <TouchableOpacity
                key={`recent-${c}`}
                style={[
                  styles.miniSwatch,
                  { backgroundColor: c },
                  c.toUpperCase() === color.toUpperCase() && styles.miniSwatchSelected,
                ]}
                onPress={() => onChangeColor(c)}
              />
            ))}
          </View>
        </View>
      )}

      {/* Curated Pro Palettes */}
      <View style={styles.section}>
        <View style={styles.paletteHeader}>
          <Text style={styles.sectionTitle}>{ARTIST_PALETTES[paletteIndex].name}</Text>
          <TouchableOpacity
            onPress={() => setPaletteIndex((idx) => (idx + 1) % ARTIST_PALETTES.length)}
            style={styles.cycleBtn}
          >
            <Text style={styles.cycleBtnText}>Next Palette</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.swatchGrid}>
          {ARTIST_PALETTES[paletteIndex].colors.map((c) => (
            <TouchableOpacity
              key={`pal-${c}`}
              style={[
                styles.miniSwatch,
                { backgroundColor: c },
                c.toUpperCase() === color.toUpperCase() && styles.miniSwatchSelected,
              ]}
              onPress={() => onChangeColor(c)}
            />
          ))}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: 10,
    width: SV_WIDTH,
  },
  svBox: {
    width: SV_WIDTH,
    height: SV_HEIGHT,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: UI_COLORS.borderStrong,
  },
  hueBox: {
    width: SV_WIDTH,
    height: HUE_HEIGHT,
    justifyContent: 'center',
  },
  hexRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  activeSwatch: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: UI_COLORS.borderStrong,
  },
  hexInput: {
    flex: 1,
    backgroundColor: UI_COLORS.bg,
    color: UI_COLORS.text,
    borderWidth: 1,
    borderColor: UI_COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  section: {
    gap: 5,
  },
  paletteHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 10,
    fontWeight: '700',
    color: UI_COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  cycleBtn: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: UI_COLORS.surfaceMuted,
  },
  cycleBtnText: {
    fontSize: 10,
    fontWeight: '700',
    color: UI_COLORS.accentBright,
  },
  swatchGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  miniSwatch: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  miniSwatchSelected: {
    borderWidth: 2,
    borderColor: UI_COLORS.selection,
    transform: [{ scale: 1.1 }],
  },
});
