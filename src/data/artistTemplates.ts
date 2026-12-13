import { createId } from '../engine/geometry';
import { StrokePoint, VectorStroke } from '../types/studio';

export type TemplateCategory = 'Perspective' | 'Anatomy' | 'Storyboard & Comic' | 'Design & Iso';

export interface ArtistTemplateSpec {
  id: string;
  name: string;
  category: TemplateCategory;
  description: string;
  recommendedColor: string;
  buildStrokes: (
    width: number,
    height: number,
    layerId: string,
    color: string
  ) => VectorStroke[];
}

function makeGuideStroke(
  layerId: string,
  color: string,
  points: StrokePoint[],
  opts?: { width?: number; opacity?: number; closed?: boolean; brushStyle?: VectorStroke['brushStyle'] }
): VectorStroke {
  const now = Date.now();
  return {
    id: createId('tpl'),
    layerId,
    points,
    color,
    width: opts?.width ?? 2.5,
    opacity: opts?.opacity ?? 0.65,
    brushStyle: opts?.brushStyle ?? 'line',
    smoothing: 0,
    taper: false,
    closed: opts?.closed ?? false,
    createdAt: now,
    updatedAt: now,
  };
}

function makeEllipsePts(cx: number, cy: number, rx: number, ry: number, steps = 36): StrokePoint[] {
  const pts: StrokePoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    pts.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry });
  }
  return pts;
}

function makeRectPts(x: number, y: number, w: number, h: number): StrokePoint[] {
  return [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
    { x, y },
  ];
}

export const ARTIST_TEMPLATES: ArtistTemplateSpec[] = [
  {
    id: 'one-point-perspective',
    name: '1-Point Perspective',
    category: 'Perspective',
    description: 'Horizon line, central vanishing point, and radiating spatial rays.',
    recommendedColor: '#38BDF8',
    buildStrokes: (w, h, layerId, color) => {
      const vpX = w * 0.5;
      const vpY = h * 0.46;
      const strokes: VectorStroke[] = [
        makeGuideStroke(layerId, color, [{ x: 0, y: vpY }, { x: w, y: vpY }], { width: 3 }),
        makeGuideStroke(layerId, color, [{ x: vpX, y: 0 }, { x: vpX, y: h }], { width: 2, opacity: 0.45 }),
        makeGuideStroke(layerId, color, makeRectPts(w * 0.28, h * 0.26, w * 0.44, h * 0.4), {
          closed: true,
          brushStyle: 'rect',
          width: 2.5,
        }),
      ];
      const edges: [number, number][] = [
        [0, 0],
        [w * 0.25, 0],
        [w * 0.75, 0],
        [w, 0],
        [w, h * 0.25],
        [w, h * 0.75],
        [w, h],
        [w * 0.75, h],
        [w * 0.25, h],
        [0, h],
        [0, h * 0.75],
        [0, h * 0.25],
      ];
      for (const [ex, ey] of edges) {
        strokes.push(makeGuideStroke(layerId, color, [{ x: vpX, y: vpY }, { x: ex, y: ey }], { width: 1.8, opacity: 0.45 }));
      }
      return strokes;
    },
  },
  {
    id: 'two-point-perspective',
    name: '2-Point Architecture',
    category: 'Perspective',
    description: 'Left/right horizon vanishing rays for exterior buildings & props.',
    recommendedColor: '#38BDF8',
    buildStrokes: (w, h, layerId, color) => {
      const hy = h * 0.52;
      const vpL = { x: w * 0.05, y: hy };
      const vpR = { x: w * 0.95, y: hy };
      const strokes: VectorStroke[] = [
        makeGuideStroke(layerId, color, [{ x: 0, y: hy }, { x: w, y: hy }], { width: 3 }),
        makeGuideStroke(layerId, color, [{ x: w * 0.5, y: h * 0.14 }, { x: w * 0.5, y: h * 0.88 }], { width: 2.5 }),
      ];
      const yOffsets = [0.16, 0.28, 0.4, 0.64, 0.76, 0.88];
      for (const frac of yOffsets) {
        const y = h * frac;
        strokes.push(makeGuideStroke(layerId, color, [vpL, { x: w * 0.82, y }], { width: 1.7, opacity: 0.45 }));
        strokes.push(makeGuideStroke(layerId, color, [vpR, { x: w * 0.18, y }], { width: 1.7, opacity: 0.45 }));
      }
      return strokes;
    },
  },
  {
    id: 'loomis-head',
    name: 'Loomis Head Guide',
    category: 'Anatomy',
    description: 'Cranium sphere, side temple plane, brow/nose/chin thirds & jaw.',
    recommendedColor: '#818CF8',
    buildStrokes: (w, h, layerId, color) => {
      const cx = w * 0.5;
      const cy = h * 0.44;
      const r = Math.min(w, h) * 0.24;
      const browY = cy + r * 0.08;
      const noseY = cy + r * 0.72;
      const chinY = cy + r * 1.36;
      const hairY = cy - r * 0.58;

      return [
        // Cranium sphere
        makeGuideStroke(layerId, color, makeEllipsePts(cx, cy, r, r), {
          closed: true,
          brushStyle: 'ellipse',
          width: 3,
        }),
        // Side temporal ellipse
        makeGuideStroke(layerId, color, makeEllipsePts(cx + r * 0.56, cy + r * 0.04, r * 0.34, r * 0.62), {
          closed: true,
          brushStyle: 'ellipse',
          width: 2.2,
          opacity: 0.55,
        }),
        // Center face axis
        makeGuideStroke(layerId, color, [{ x: cx - r * 0.16, y: cy - r * 1.1 }, { x: cx - r * 0.16, y: chinY + r * 0.1 }], {
          width: 2.4,
        }),
        // Horizontal facial thirds
        makeGuideStroke(layerId, color, [{ x: cx - r, y: hairY }, { x: cx + r * 0.85, y: hairY }], { width: 1.8, opacity: 0.5 }),
        makeGuideStroke(layerId, color, [{ x: cx - r, y: browY }, { x: cx + r * 0.95, y: browY }], { width: 2.2 }),
        makeGuideStroke(layerId, color, [{ x: cx - r * 0.9, y: noseY }, { x: cx + r * 0.8, y: noseY }], { width: 2 }),
        makeGuideStroke(layerId, color, [{ x: cx - r * 0.55, y: chinY }, { x: cx + r * 0.35, y: chinY }], { width: 2 }),
        // Jawline contour
        makeGuideStroke(
          layerId,
          color,
          [
            { x: cx + r * 0.56, y: browY },
            { x: cx + r * 0.54, y: noseY },
            { x: cx + r * 0.18, y: chinY },
            { x: cx - r * 0.16, y: chinY },
            { x: cx - r * 0.62, y: noseY + r * 0.12 },
            { x: cx - r * 0.82, y: browY },
          ],
          { width: 2.5 }
        ),
        // Neck column
        makeGuideStroke(layerId, color, [{ x: cx + r * 0.12, y: chinY }, { x: cx + r * 0.22, y: chinY + r * 0.65 }], { width: 2.2, opacity: 0.5 }),
        makeGuideStroke(layerId, color, [{ x: cx + r * 0.68, y: cy + r * 0.52 }, { x: cx + r * 0.78, y: chinY + r * 0.65 }], { width: 2.2, opacity: 0.5 }),
      ];
    },
  },
  {
    id: 'figure-8-head',
    name: 'Figure 8-Head Pose',
    category: 'Anatomy',
    description: '8-head canonical body proportions, ribcage/pelvis masses & limb axes.',
    recommendedColor: '#14B8A6',
    buildStrokes: (w, h, layerId, color) => {
      const topY = h * 0.08;
      const unit = (h * 0.84) / 8;
      const cx = w * 0.5;
      const strokes: VectorStroke[] = [];

      // 8-head horizontal markers
      for (let i = 0; i <= 8; i++) {
        const y = topY + i * unit;
        strokes.push(
          makeGuideStroke(layerId, color, [{ x: cx - unit * 1.6, y }, { x: cx + unit * 1.6, y }], {
            width: i === 0 || i === 4 || i === 8 ? 2.4 : 1.5,
            opacity: i === 0 || i === 4 || i === 8 ? 0.55 : 0.32,
          })
        );
      }

      // Head oval (0..1)
      strokes.push(
        makeGuideStroke(layerId, color, makeEllipsePts(cx, topY + unit * 0.5, unit * 0.36, unit * 0.5), {
          closed: true,
          brushStyle: 'ellipse',
          width: 2.6,
        })
      );
      // Spine line of action
      strokes.push(
        makeGuideStroke(layerId, color, [
          { x: cx, y: topY + unit },
          { x: cx - unit * 0.08, y: topY + unit * 2.5 },
          { x: cx + unit * 0.06, y: topY + unit * 4 },
        ], { width: 2.4 })
      );
      // Shoulder & hip tilt lines
      strokes.push(
        makeGuideStroke(layerId, color, [{ x: cx - unit * 0.95, y: topY + unit * 1.45 }, { x: cx + unit * 0.95, y: topY + unit * 1.38 }], { width: 2.6 })
      );
      strokes.push(
        makeGuideStroke(layerId, color, [{ x: cx - unit * 0.65, y: topY + unit * 3.85 }, { x: cx + unit * 0.65, y: topY + unit * 3.95 }], { width: 2.6 })
      );
      // Ribcage & Pelvis ovals
      strokes.push(
        makeGuideStroke(layerId, color, makeEllipsePts(cx, topY + unit * 2.15, unit * 0.68, unit * 0.78), {
          closed: true,
          brushStyle: 'ellipse',
          width: 2.4,
        })
      );
      strokes.push(
        makeGuideStroke(layerId, color, makeEllipsePts(cx, topY + unit * 3.75, unit * 0.62, unit * 0.48), {
          closed: true,
          brushStyle: 'ellipse',
          width: 2.4,
        })
      );
      // Arm & Leg stick lines
      strokes.push(
        makeGuideStroke(layerId, color, [
          { x: cx - unit * 0.95, y: topY + unit * 1.45 },
          { x: cx - unit * 1.15, y: topY + unit * 2.8 },
          { x: cx - unit * 1.1, y: topY + unit * 4.1 },
        ], { width: 2.2 })
      );
      strokes.push(
        makeGuideStroke(layerId, color, [
          { x: cx + unit * 0.95, y: topY + unit * 1.38 },
          { x: cx + unit * 1.12, y: topY + unit * 2.75 },
          { x: cx + unit * 1.05, y: topY + unit * 4.05 },
        ], { width: 2.2 })
      );
      strokes.push(
        makeGuideStroke(layerId, color, [
          { x: cx - unit * 0.42, y: topY + unit * 4.0 },
          { x: cx - unit * 0.45, y: topY + unit * 5.9 },
          { x: cx - unit * 0.48, y: topY + unit * 7.85 },
        ], { width: 2.4 })
      );
      strokes.push(
        makeGuideStroke(layerId, color, [
          { x: cx + unit * 0.42, y: topY + unit * 4.0 },
          { x: cx + unit * 0.48, y: topY + unit * 5.9 },
          { x: cx + unit * 0.52, y: topY + unit * 7.85 },
        ], { width: 2.4 })
      );
      return strokes;
    },
  },
  {
    id: 'storyboard-6-panel',
    name: 'Storyboard 6-Panel',
    category: 'Storyboard & Comic',
    description: '2×3 widescreen 16:9 story frames with note boxes underneath.',
    recommendedColor: '#F59E0B',
    buildStrokes: (w, h, layerId, color) => {
      const cols = 3;
      const rows = 2;
      const padX = w * 0.06;
      const padY = h * 0.09;
      const gapX = w * 0.04;
      const gapY = h * 0.09;
      const cellW = (w - padX * 2 - gapX * (cols - 1)) / cols;
      const cellH = (h - padY * 2 - gapY * (rows - 1)) / rows;
      const frameH = cellH * 0.78;
      const noteH = cellH * 0.16;
      const strokes: VectorStroke[] = [];

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = padX + c * (cellW + gapX);
          const y = padY + r * (cellH + gapY);
          strokes.push(
            makeGuideStroke(layerId, color, makeRectPts(x, y, cellW, frameH), {
              closed: true,
              brushStyle: 'rect',
              width: 3,
              opacity: 0.75,
            })
          );
          // Action-safe inner frame
          strokes.push(
            makeGuideStroke(
              layerId,
              color,
              makeRectPts(x + cellW * 0.06, y + frameH * 0.08, cellW * 0.88, frameH * 0.84),
              { closed: true, brushStyle: 'rect', width: 1.4, opacity: 0.32 }
            )
          );
          // Caption / shot notes box
          strokes.push(
            makeGuideStroke(layerId, color, makeRectPts(x, y + frameH + cellH * 0.06, cellW, noteH), {
              closed: true,
              brushStyle: 'rect',
              width: 1.8,
              opacity: 0.45,
            })
          );
        }
      }
      return strokes;
    },
  },
  {
    id: 'comic-5-panel',
    name: 'Comic Page Layout',
    category: 'Storyboard & Comic',
    description: 'Bleed border with dynamic 5-panel manga/comic page composition.',
    recommendedColor: '#F43F5E',
    buildStrokes: (w, h, layerId, color) => {
      const mX = w * 0.07;
      const mY = h * 0.07;
      const innerW = w - mX * 2;
      const innerH = h - mY * 2;
      const g = Math.min(w, h) * 0.022;

      const row1H = innerH * 0.3;
      const row2H = innerH * 0.34;
      const row3Y = mY + row1H + row2H + g * 2;
      const row3H = mY + innerH - row3Y;

      return [
        // Safe margin guide
        makeGuideStroke(layerId, color, makeRectPts(mX * 0.6, mY * 0.6, w - mX * 1.2, h - mY * 1.2), {
          closed: true,
          brushStyle: 'rect',
          width: 1.5,
          opacity: 0.3,
        }),
        // Top wide establishing panel
        makeGuideStroke(layerId, color, makeRectPts(mX, mY, innerW, row1H), {
          closed: true,
          brushStyle: 'rect',
          width: 3.5,
          opacity: 0.85,
        }),
        // Middle left angled panel
        makeGuideStroke(
          layerId,
          color,
          [
            { x: mX, y: mY + row1H + g },
            { x: mX + innerW * 0.48, y: mY + row1H + g },
            { x: mX + innerW * 0.4, y: mY + row1H + g + row2H },
            { x: mX, y: mY + row1H + g + row2H },
            { x: mX, y: mY + row1H + g },
          ],
          { closed: true, brushStyle: 'rect', width: 3.5, opacity: 0.85 }
        ),
        // Middle right angled panel
        makeGuideStroke(
          layerId,
          color,
          [
            { x: mX + innerW * 0.48 + g, y: mY + row1H + g },
            { x: mX + innerW, y: mY + row1H + g },
            { x: mX + innerW, y: mY + row1H + g + row2H },
            { x: mX + innerW * 0.4 + g, y: mY + row1H + g + row2H },
            { x: mX + innerW * 0.48 + g, y: mY + row1H + g },
          ],
          { closed: true, brushStyle: 'rect', width: 3.5, opacity: 0.85 }
        ),
        // Bottom left & right panels
        makeGuideStroke(layerId, color, makeRectPts(mX, row3Y, innerW * 0.34, row3H), {
          closed: true,
          brushStyle: 'rect',
          width: 3.5,
          opacity: 0.85,
        }),
        makeGuideStroke(
          layerId,
          color,
          makeRectPts(mX + innerW * 0.34 + g, row3Y, innerW * 0.66 - g, row3H),
          { closed: true, brushStyle: 'rect', width: 3.5, opacity: 0.85 }
        ),
      ];
    },
  },
  {
    id: 'mobile-ui-wireframe',
    name: 'Mobile UI Wireframe',
    category: 'Design & Iso',
    description: 'Dual mobile app frames with nav header, hero card, tiles & tab bar.',
    recommendedColor: '#22C55E',
    buildStrokes: (w, h, layerId, color) => {
      const phoneH = h * 0.78;
      const phoneW = phoneH * 0.48;
      const y = (h - phoneH) * 0.5;
      const gap = w * 0.08;
      const x1 = w * 0.5 - phoneW - gap * 0.5;
      const x2 = w * 0.5 + gap * 0.5;

      const buildPhone = (px: number): VectorStroke[] => [
        makeGuideStroke(layerId, color, makeRectPts(px, y, phoneW, phoneH), {
          closed: true,
          brushStyle: 'rect',
          width: 3,
          opacity: 0.8,
        }),
        makeGuideStroke(layerId, color, [{ x: px, y: y + phoneH * 0.1 }, { x: px + phoneW, y: y + phoneH * 0.1 }], {
          width: 2,
          opacity: 0.5,
        }),
        makeGuideStroke(
          layerId,
          color,
          makeRectPts(px + phoneW * 0.08, y + phoneH * 0.14, phoneW * 0.84, phoneH * 0.24),
          { closed: true, brushStyle: 'rect', width: 2, opacity: 0.55 }
        ),
        makeGuideStroke(
          layerId,
          color,
          makeRectPts(px + phoneW * 0.08, y + phoneH * 0.42, phoneW * 0.39, phoneH * 0.2),
          { closed: true, brushStyle: 'rect', width: 2, opacity: 0.5 }
        ),
        makeGuideStroke(
          layerId,
          color,
          makeRectPts(px + phoneW * 0.53, y + phoneH * 0.42, phoneW * 0.39, phoneH * 0.2),
          { closed: true, brushStyle: 'rect', width: 2, opacity: 0.5 }
        ),
        makeGuideStroke(layerId, color, [{ x: px, y: y + phoneH * 0.89 }, { x: px + phoneW, y: y + phoneH * 0.89 }], {
          width: 2,
          opacity: 0.5,
        }),
      ];

      return [...buildPhone(x1), ...buildPhone(x2)];
    },
  },
  {
    id: 'isometric-cube-grid',
    name: 'Isometric 30° Cube',
    category: 'Design & Iso',
    description: 'True 30° isometric axis grid with center 3D bounding cube.',
    recommendedColor: '#38BDF8',
    buildStrokes: (w, h, layerId, color) => {
      const cx = w * 0.5;
      const cy = h * 0.5;
      const s = Math.min(w, h) * 0.22;
      const dx = s * Math.cos(Math.PI / 6);
      const dy = s * Math.sin(Math.PI / 6);

      const top = { x: cx, y: cy - s };
      const rightTop = { x: cx + dx, y: cy - s + dy };
      const center = { x: cx, y: cy };
      const leftTop = { x: cx - dx, y: cy - s + dy };
      const leftBot = { x: cx - dx, y: cy + dy };
      const bottom = { x: cx, y: cy + s };
      const rightBot = { x: cx + dx, y: cy + dy };

      const strokes: VectorStroke[] = [
        // Outer isometric hexagon
        makeGuideStroke(layerId, color, [top, rightTop, rightBot, bottom, leftBot, leftTop, top], {
          closed: true,
          brushStyle: 'rect',
          width: 3,
          opacity: 0.8,
        }),
        // Inner Y-edges of cube
        makeGuideStroke(layerId, color, [leftTop, center, rightTop], { width: 2.5, opacity: 0.7 }),
        makeGuideStroke(layerId, color, [center, bottom], { width: 2.5, opacity: 0.7 }),
      ];

      // Extended isometric ground diagonals clipped cleanly to artboard bounds
      const tan30 = Math.tan(Math.PI / 6);
      const minX = w * 0.04;
      const maxX = w * 0.96;
      const minY = h * 0.04;
      const maxY = h * 0.96;

      const clipIsoLine = (slope: number, yAtCenter: number): StrokePoint[] | null => {
        const halfSpan = Math.min(
          maxX - cx,
          cx - minX,
          slope > 0 ? (maxY - yAtCenter) / slope : (yAtCenter - minY) / Math.abs(slope),
          slope > 0 ? (yAtCenter - minY) / slope : (maxY - yAtCenter) / Math.abs(slope)
        );
        if (halfSpan <= 20) return null;
        return [
          { x: cx - halfSpan, y: yAtCenter - slope * halfSpan },
          { x: cx + halfSpan, y: yAtCenter + slope * halfSpan },
        ];
      };

      for (const offset of [-1.2, -0.6, 0, 0.6, 1.2]) {
        const yAtCenter = cy + offset * s * 0.7;
        const pos = clipIsoLine(tan30, yAtCenter);
        if (pos) {
          strokes.push(makeGuideStroke(layerId, color, pos, { width: 1.4, opacity: 0.3 }));
        }
        const neg = clipIsoLine(-tan30, yAtCenter);
        if (neg) {
          strokes.push(makeGuideStroke(layerId, color, neg, { width: 1.4, opacity: 0.3 }));
        }
      }

      return strokes;
    },
  },
];
