import assert from 'node:assert/strict';
import test from 'node:test';
import { buildStrokeRenderData, buildVariableWidthBrushPath } from '../brushPath';
import {
  cloneStrokesForPaste,
  closeStrokeLoop,
  deformStrokeAtNode,
  detectAndSnapShape,
  extractControlNodes,
  flipStrokes,
  generateMirroredStrokes,
  generateShapePoints,
  hitTestClosedRegion,
  hitTestStroke,
  pointInPolygon,
  rotateStrokes,
  scaleStrokes,
  smoothPoints,
  splitStrokeByEraser,
  straightenPoints,
  strokesInLasso,
  strokesInRect,
  translateStrokes,
} from '../geometry';
import { ARTIST_TEMPLATES } from '../../data/artistTemplates';
import type { VectorStroke } from '../../types/studio';

function makeStroke(points: { x: number; y: number }[], id = 's1'): VectorStroke {
  return {
    id,
    layerId: 'layer1',
    points,
    color: '#FFFFFF',
    width: 6,
    opacity: 1,
    brushStyle: 'pen',
    smoothing: 0.4,
    taper: true,
    createdAt: 1000,
    updatedAt: 1000,
  };
}

test('splitStrokeByEraser splits middle section into two surviving sub-strokes', () => {
  const line = makeStroke([
    { x: 0, y: 100 },
    { x: 200, y: 100 },
  ]);

  const res = splitStrokeByEraser(line, { x: 100, y: 100 }, 20);
  assert.equal(res.changed, true);
  assert.equal(res.strokes.length, 2);

  const leftEnd = res.strokes[0].points[res.strokes[0].points.length - 1];
  const rightStart = res.strokes[1].points[0];
  assert.ok(leftEnd.x < 85, `Expected left segment to stop before eraser, got ${leftEnd.x}`);
  assert.ok(rightStart.x > 115, `Expected right segment to resume after eraser, got ${rightStart.x}`);
});

test('splitStrokeByEraser ignores strokes outside eraser radius', () => {
  const line = makeStroke([
    { x: 0, y: 100 },
    { x: 200, y: 100 },
  ]);

  const res = splitStrokeByEraser(line, { x: 100, y: 200 }, 20);
  assert.equal(res.changed, false);
  assert.equal(res.strokes.length, 1);
  assert.equal(res.strokes[0].id, 's1');
});

test('deformStrokeAtNode moves anchor node smoothly while pinning far endpoints', () => {
  const line = makeStroke([
    { x: 0, y: 0 },
    { x: 50, y: 0 },
    { x: 100, y: 0 },
    { x: 150, y: 0 },
    { x: 200, y: 0 },
  ]);

  const nodes = extractControlNodes(line.points, 5);
  assert.equal(nodes.length, 5);

  const warped = deformStrokeAtNode(line.points, 2, 100, 40, 0.35);
  assert.ok(Math.abs(warped[2].y - 40) < 0.01);
  assert.equal(warped[0].y, 0);
  assert.equal(warped[4].y, 0);
});

test('detectAndSnapShape snaps straight lines, rectangles, and ellipses accurately', () => {
  const roughLine = [
    { x: 10, y: 10 },
    { x: 60, y: 12 },
    { x: 110, y: 9 },
    { x: 160, y: 11 },
  ];
  const lineSnap = detectAndSnapShape(roughLine);
  assert.ok(lineSnap);
  if (!lineSnap) assert.fail('Expected lineSnap');
  assert.equal(lineSnap.brushStyle, 'line');
  assert.equal(lineSnap.closed, false);

  const circle = generateShapePoints('ellipse', { x: 50, y: 50 }, { x: 150, y: 150 }).points;
  const circleSnap = detectAndSnapShape(circle);
  assert.ok(circleSnap);
  if (!circleSnap) assert.fail('Expected circleSnap');
  assert.equal(circleSnap.brushStyle, 'ellipse');
  assert.equal(circleSnap.closed, true);

  const rect = generateShapePoints('rect', { x: 20, y: 20 }, { x: 180, y: 120 }).points;
  const rectSnap = detectAndSnapShape(rect);
  assert.ok(rectSnap);
  if (!rectSnap) assert.fail('Expected rectSnap');
  assert.equal(rectSnap.brushStyle, 'rect');
  assert.equal(rectSnap.closed, true);
});

test('selection hit-testing, marquee, translate, scale, and rotate work cleanly', () => {
  const stroke = makeStroke([
    { x: 100, y: 100 },
    { x: 200, y: 100 },
  ]);
  assert.equal(hitTestStroke({ x: 150, y: 105 }, stroke, 10), true);
  assert.equal(hitTestStroke({ x: 150, y: 150 }, stroke, 10), false);

  const inBox = strokesInRect([stroke], { minX: 90, minY: 90, maxX: 120, maxY: 120 }, new Set(['layer1']));
  assert.equal(inBox.length, 1);

  const moved = translateStrokes([stroke], new Set(['s1']), 25, -10);
  assert.equal(moved[0].points[0].x, 125);
  assert.equal(moved[0].points[0].y, 90);

  const scaled = scaleStrokes(moved, new Set(['s1']), 125, 90, 2, 2);
  assert.equal(scaled[0].points[1].x, 325);

  const rotated = rotateStrokes([stroke], new Set(['s1']), 100, 100, Math.PI / 2);
  assert.ok(Math.abs(rotated[0].points[1].x - 100) < 0.01);
  assert.ok(Math.abs(rotated[0].points[1].y - 200) < 0.01);
});

test('smoothing, straightening, symmetry mirrors, and brush path generation produce valid SVG', () => {
  const jitter = [
    { x: 0, y: 0 },
    { x: 20, y: 12 },
    { x: 40, y: -8 },
    { x: 60, y: 10 },
    { x: 80, y: 0 },
  ];
  const smoothed = smoothPoints(jitter, 0.8);
  assert.ok(Math.abs(smoothed[2].y) < Math.abs(jitter[2].y));

  const straight = straightenPoints(jitter);
  assert.equal(straight.length, 3);
  assert.equal(straight[0].x, 0);
  assert.equal(straight[2].x, 80);

  const stroke = makeStroke(jitter);
  const quadMirrors = generateMirroredStrokes(stroke, 'quad', 400, 400);
  assert.equal(quadMirrors.length, 3);

  const brushD = buildVariableWidthBrushPath(jitter, 12, true);
  assert.ok(brushD.startsWith('M ') && brushD.endsWith(' Z'));

  const renderData = buildStrokeRenderData({ ...stroke, brushStyle: 'brush' });
  assert.equal(renderData.mode, 'fill');
  assert.ok(renderData.d.length > 10);

  const pencilData = buildStrokeRenderData({ ...stroke, brushStyle: 'pencil' });
  assert.equal(pencilData.mode, 'stroke');
  assert.ok(pencilData.secondaryPass);
});

test('lasso selection, closed region hit-testing, flip, and loop close work accurately', () => {
  const box = {
    ...makeStroke(
      [
        { x: 100, y: 100 },
        { x: 200, y: 100 },
        { x: 200, y: 200 },
        { x: 100, y: 200 },
        { x: 100, y: 100 },
      ],
      'box1'
    ),
    closed: true,
    fillColor: '#38BDF8',
  };

  assert.equal(pointInPolygon({ x: 150, y: 150 }, box.points), true);
  assert.equal(pointInPolygon({ x: 250, y: 150 }, box.points), false);

  const lassoPoly = [
    { x: 80, y: 80 },
    { x: 220, y: 80 },
    { x: 220, y: 220 },
    { x: 80, y: 220 },
  ];
  const selected = strokesInLasso([box], lassoPoly, new Set(['layer1']));
  assert.equal(selected.length, 1);

  const hitRegion = hitTestClosedRegion({ x: 150, y: 150 }, [box], new Set(['layer1']));
  assert.equal(hitRegion?.id, 'box1');

  const openTri = makeStroke(
    [
      { x: 10, y: 10 },
      { x: 50, y: 10 },
      { x: 30, y: 60 },
    ],
    'tri1'
  );
  const closedTri = closeStrokeLoop(openTri);
  assert.equal(closedTri.closed, true);
  assert.equal(closedTri.points.length, 4);

  const flipped = flipStrokes([openTri], new Set(['tri1']), 'x');
  assert.equal(flipped[0].points[0].x, 50);
  assert.equal(flipped[0].points[1].x, 10);
});

test('cloneStrokesForPaste clones with new IDs, target layer, and offset without mutating source', () => {
  const original = makeStroke(
    [
      { x: 10, y: 20 },
      { x: 40, y: 50 },
    ],
    'orig_1'
  );
  const pasted = cloneStrokesForPaste([original], 'layer_2', 24, 24);
  assert.equal(pasted.length, 1);
  assert.notEqual(pasted[0].id, 'orig_1');
  assert.equal(pasted[0].layerId, 'layer_2');
  assert.equal(pasted[0].points[0].x, 34);
  assert.equal(pasted[0].points[0].y, 44);
  assert.equal(original.points[0].x, 10);
});

test('all artist drawing templates generate bounded parametric strokes', () => {
  assert.ok(ARTIST_TEMPLATES.length >= 8);
  const w = 1400;
  const h = 1050;
  for (const tpl of ARTIST_TEMPLATES) {
    const strokes = tpl.buildStrokes(w, h, 'tpl_layer', tpl.recommendedColor);
    assert.ok(strokes.length >= 4, `Expected >=4 strokes for template ${tpl.id}`);
    for (const s of strokes) {
      assert.equal(s.layerId, 'tpl_layer');
      assert.ok(s.points.length >= 2);
      for (const p of s.points) {
        assert.ok(p.x >= -1 && p.x <= w + 1, `${tpl.id} x out of bounds: ${p.x}`);
        assert.ok(p.y >= -1 && p.y <= h + 1, `${tpl.id} y out of bounds: ${p.y}`);
      }
    }
  }
});
