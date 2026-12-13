import { Platform } from 'react-native';
import { CANVAS_THEMES } from '../constants/studioTheme';
import { applyAntiScrapeMicroShield } from '../engine/antiScrape';
import { buildStrokeRenderData } from '../engine/brushPath';
import { buildSvgDocument, SvgExportOptions } from '../engine/svgExport';
import { ProjectDocument } from '../types/studio';
import { base64ToBytes, bytesToBase64 } from './cryptoEngine';

export { applyAntiScrapeMicroShield, buildSvgDocument };
export type { SvgExportOptions };

export interface PngExportOptions {
  scale: 1 | 2 | 3;
  transparent: boolean;
  antiScrapeStrength?: 0 | 1 | 2;
  watermarkText?: string;
  watermarkOpacity?: number;
}

/**
 * Rasterizes the layered artwork onto a clean offscreen HTML5 Canvas on Web
 * (strips all EXIF/software metadata automatically) with optional anti-scraper
 * pixel cloak and client-proof diagonal watermark.
 */
export function rasterizeToPngDataUrlWeb(
  doc: ProjectDocument,
  options: PngExportOptions
): string {
  if (Platform.OS !== 'web' || typeof document === 'undefined') {
    throw new Error('Offscreen HTML5 rasterization is only used on Web');
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(doc.width * options.scale);
  canvas.height = Math.round(doc.height * options.scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to acquire 2D canvas context');
  }

  ctx.save();
  ctx.scale(options.scale, options.scale);

  if (!options.transparent) {
    ctx.fillStyle = CANVAS_THEMES[doc.theme].background;
    ctx.fillRect(0, 0, doc.width, doc.height);
  }

  for (const layer of doc.layers) {
    if (!layer.visible) continue;
    const layerStrokes = doc.strokes.filter((s) => s.layerId === layer.id);
    for (const stroke of layerStrokes) {
      const render = buildStrokeRenderData(stroke);
      if (!render.d) continue;
      const path = new Path2D(render.d);

      if (render.mode === 'fill') {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity * render.opacity));
        ctx.fillStyle = stroke.color;
        ctx.fill(path);
        ctx.restore();
        continue;
      }

      if (render.fillColor) {
        ctx.save();
        ctx.globalAlpha = Math.max(
          0,
          Math.min(1, layer.opacity * (render.fillOpacity ?? render.opacity))
        );
        ctx.fillStyle = render.fillColor;
        ctx.fill(path);
        ctx.restore();
      }

      if (render.secondaryPass) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity * render.secondaryPass.opacity));
        ctx.strokeStyle = stroke.color;
        ctx.lineWidth = render.secondaryPass.strokeWidth;
        ctx.lineCap = render.lineCap;
        ctx.lineJoin = render.lineJoin;
        if (render.secondaryPass.dashArray) {
          ctx.setLineDash(render.secondaryPass.dashArray.split(' ').map(Number));
        }
        ctx.stroke(path);
        ctx.restore();
      }

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity * render.opacity));
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = render.strokeWidth;
      ctx.lineCap = render.lineCap;
      ctx.lineJoin = render.lineJoin;
      if (render.dashArray) {
        ctx.setLineDash(render.dashArray.split(' ').map(Number));
      }
      ctx.stroke(path);
      ctx.restore();
    }
  }

  // Optional tiled proof watermark (client preview protection)
  const wm = options.watermarkText?.trim();
  if (wm) {
    const wmAlpha = Math.max(0.05, Math.min(0.6, options.watermarkOpacity ?? 0.18));
    ctx.save();
    ctx.globalAlpha = wmAlpha;
    ctx.fillStyle = doc.theme === 'archival-light' || doc.theme === 'warm-paper' ? '#0F172A' : '#F8FAFC';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.translate(doc.width * 0.5, doc.height * 0.5);
    ctx.rotate(-Math.PI / 6);
    const stepX = Math.max(260, wm.length * 18);
    const stepY = 170;
    const span = Math.max(doc.width, doc.height) * 1.4;
    for (let y = -span; y <= span; y += stepY) {
      for (let x = -span; x <= span; x += stepX) {
        ctx.fillText(wm, x, y);
      }
    }
    ctx.restore();
  }

  ctx.restore();

  if (options.antiScrapeStrength && options.antiScrapeStrength > 0) {
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const seed =
      doc.provenance.checkpoints[doc.provenance.checkpoints.length - 1]?.chainHash ??
      doc.id;
    applyAntiScrapeMicroShield(
      imgData.data,
      canvas.width,
      canvas.height,
      seed,
      options.antiScrapeStrength
    );
    ctx.putImageData(imgData, 0, 0);
  }

  return canvas.toDataURL('image/png');
}

/**
 * Saves text or binary base64 data strictly locally on the artist's device:
 * - Web: triggers an immediate local Blob download.
 * - iOS / Android: writes to local app cache via Expo FileSystem and opens system share sheet.
 */
export async function exportLocalFile(params: {
  filename: string;
  content: string;
  mimeType: string;
  isBase64DataUrl?: boolean;
}): Promise<void> {
  const { filename, content, mimeType, isBase64DataUrl = false } = params;

  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const a = document.createElement('a');
    if (isBase64DataUrl) {
      a.href = content;
    } else {
      const blob = new Blob([content], { type: mimeType });
      a.href = URL.createObjectURL(blob);
    }
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    if (!isBase64DataUrl) {
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    }
    return;
  }

  const { File, Paths } = await import('expo-file-system');
  const Sharing = await import('expo-sharing');
  const file = new File(Paths.cache, filename);
  file.create({ overwrite: true });

  if (isBase64DataUrl) {
    const rawBase64 = content.replace(/^data:[^;]+;base64,/, '');
    await file.write(base64ToBytes(rawBase64));
  } else {
    await file.write(content);
  }

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, {
      mimeType,
      dialogTitle: `Save ${filename} Locally`,
    });
  }
}

/**
 * Picks a local text/JSON file (.sketchvault or .provenance.json) using the
 * system file picker without sending anything over the network.
 */
export async function pickLocalTextFile(): Promise<{ name: string; text: string } | null> {
  const DocumentPicker = await import('expo-document-picker');
  const result = await DocumentPicker.getDocumentAsync({
    copyToCacheDirectory: true,
    type: ['application/json', 'text/plain', '*/*'],
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return null;
  }

  const asset = result.assets[0];
  if (Platform.OS === 'web' && asset.file) {
    const text = await asset.file.text();
    return { name: asset.name, text };
  }

  const { File } = await import('expo-file-system');
  const file = new File(asset.uri);
  const text = await file.text();
  return { name: asset.name, text };
}

/**
 * Picks a local reference image strictly on-device as a data URI for tracing/reference.
 * Never uploaded or included in clean exports.
 */
export async function pickLocalImageDataUrl(): Promise<{ name: string; dataUrl: string } | null> {
  const DocumentPicker = await import('expo-document-picker');
  const result = await DocumentPicker.getDocumentAsync({
    copyToCacheDirectory: true,
    type: ['image/*'],
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return null;
  }

  const asset = result.assets[0];
  if (Platform.OS === 'web' && asset.file) {
    const fileObj = asset.file;
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Failed to read local image'));
      reader.readAsDataURL(fileObj);
    });
    return { name: asset.name, dataUrl };
  }

  const { File } = await import('expo-file-system');
  const file = new File(asset.uri);
  const bytes = await file.bytes();
  const mime = asset.mimeType || 'image/png';
  return {
    name: asset.name,
    dataUrl: `data:${mime};base64,${bytesToBase64(bytes)}`,
  };
}
