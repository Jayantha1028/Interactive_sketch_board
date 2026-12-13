import { CANVAS_THEMES } from '../constants/studioTheme';
import { buildStrokeRenderData } from './brushPath';
import { ProjectDocument } from '../types/studio';

export interface SvgExportOptions {
  includeBackground: boolean;
  stripMetadata: boolean;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generates a clean W3C SVG document from the active layered vector strokes.
 * When `stripMetadata` is true, strips author, timestamps, and provenance tags
 * for anonymous / IP-clean publishing.
 */
export function buildSvgDocument(doc: ProjectDocument, options: SvgExportOptions): string {
  const theme = CANVAS_THEMES[doc.theme];
  const lines: string[] = [];
  lines.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${doc.width}" height="${doc.height}" viewBox="0 0 ${doc.width} ${doc.height}">`
  );

  if (!options.stripMetadata) {
    const latest =
      doc.provenance.checkpoints[doc.provenance.checkpoints.length - 1]?.chainHash ??
      doc.provenance.genesisHash;
    lines.push(
      `  <metadata data-title="${escapeXml(doc.title)}" data-provenance-sha256="${latest}" data-created="${doc.createdAt}" />`
    );
  }

  if (options.includeBackground) {
    lines.push(`  <rect width="${doc.width}" height="${doc.height}" fill="${theme.background}" />`);
  }

  for (const layer of doc.layers) {
    if (!layer.visible) continue;
    const layerStrokes = doc.strokes.filter((s) => s.layerId === layer.id);
    if (layerStrokes.length === 0) continue;

    lines.push(`  <g opacity="${layer.opacity.toFixed(3)}">`);
    for (const stroke of layerStrokes) {
      const render = buildStrokeRenderData(stroke);
      if (!render.d) continue;
      if (render.mode === 'fill') {
        lines.push(
          `    <path d="${render.d}" fill="${stroke.color}" fill-opacity="${render.opacity.toFixed(3)}" />`
        );
      } else {
        if (render.fillColor) {
          lines.push(
            `    <path d="${render.d}" fill="${render.fillColor}" fill-opacity="${(render.fillOpacity ?? render.opacity).toFixed(3)}" stroke="none" />`
          );
        }
        if (render.secondaryPass) {
          const secDash = render.secondaryPass.dashArray
            ? ` stroke-dasharray="${render.secondaryPass.dashArray}"`
            : '';
          lines.push(
            `    <path d="${render.d}" fill="none" stroke="${stroke.color}" stroke-width="${render.secondaryPass.strokeWidth.toFixed(2)}" stroke-opacity="${render.secondaryPass.opacity.toFixed(3)}" stroke-linecap="${render.lineCap}" stroke-linejoin="${render.lineJoin}"${secDash} />`
          );
        }
        const dashAttr = render.dashArray ? ` stroke-dasharray="${render.dashArray}"` : '';
        lines.push(
          `    <path d="${render.d}" fill="none" stroke="${stroke.color}" stroke-width="${render.strokeWidth.toFixed(2)}" stroke-opacity="${render.opacity.toFixed(3)}" stroke-linecap="${render.lineCap}" stroke-linejoin="${render.lineJoin}"${dashAttr} />`
        );
      }
    }
    lines.push('  </g>');
  }

  lines.push('</svg>');
  return lines.join('\n');
}
