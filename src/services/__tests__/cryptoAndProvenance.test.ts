import assert from 'node:assert/strict';
import test from 'node:test';
import {
  bytesToHex,
  decryptText,
  deriveKeyFromPassphrase,
  encryptText,
  randomBytes,
  sha256BytesSync,
  sha256Hex,
  utf8ToBytes,
} from '../cryptoEngine';
import { applyAntiScrapeMicroShield } from '../../engine/antiScrape';
import { buildSvgDocument } from '../../engine/svgExport';
import {
  appendProvenanceCheckpoint,
  buildProvenanceCertificate,
  initializeProjectProvenance,
  verifyProvenanceCertificate,
} from '../provenanceService';
import {
  deleteProject,
  disableVaultPassphrase,
  enableVaultPassphrase,
  exportEncryptedVaultBundle,
  getLocalVaultFootprint,
  importEncryptedVaultBundle,
  loadProject,
  saveProject,
  setVaultAutoLockMinutes,
  unlockVaultWithPassphrase,
} from '../vaultStorage';
import type { ProjectDocument } from '../../types/studio';

async function makeSampleProject(id = 'proj_test_1'): Promise<ProjectDocument> {
  const now = '2026-11-30T10:00:00.000Z';
  const base: ProjectDocument = {
    id,
    version: 1,
    title: 'Concept Character Sheet',
    authorAlias: 'Studio Artist',
    width: 1200,
    height: 900,
    theme: 'studio-dark',
    gridStyle: 'dots',
    symmetry: 'none',
    snapToGrid: false,
    gridSize: 25,
    layers: [
      { id: 'l1', name: 'Inks', visible: true, locked: false, opacity: 1 },
    ],
    strokes: [
      {
        id: 'st1',
        layerId: 'l1',
        points: [
          { x: 100, y: 100 },
          { x: 240, y: 180 },
          { x: 360, y: 120 },
        ],
        color: '#38BDF8',
        width: 8,
        opacity: 1,
        brushStyle: 'brush',
        smoothing: 0.5,
        taper: true,
        createdAt: 1000,
        updatedAt: 1000,
      },
    ],
    activeLayerId: 'l1',
    createdAt: now,
    updatedAt: now,
    provenance: { genesisHash: '', checkpoints: [] },
  };
  return initializeProjectProvenance(base);
}

test('SHA-256 pure-TS and async digest match standard NIST test vector', async () => {
  const expected = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
  assert.equal(bytesToHex(sha256BytesSync(utf8ToBytes('abc'))), expected);
  assert.equal(await sha256Hex('abc'), expected);
});

test('AES-256-GCM encryption & PBKDF2 key derivation round-trip UTF-8 data and reject wrong keys', async () => {
  const salt = await randomBytes(16);
  const key = await deriveKeyFromPassphrase('studio-secret-passphrase', salt, 5000);
  const wrongKey = await deriveKeyFromPassphrase('wrong-passphrase', salt, 5000);

  const payload = JSON.stringify({ title: 'Secret Artwork 🎨', strokes: [1, 2, 3] });
  const sealed = await encryptText(payload, key);
  const decrypted = await decryptText(sealed, key);
  assert.equal(decrypted, payload);

  await assert.rejects(async () => {
    await decryptText(sealed, wrongKey);
  });
});

test('Provenance hash chain verifies valid history and detects tampering', async () => {
  let doc = await makeSampleProject();
  doc = await appendProvenanceCheckpoint(doc, 'Rough Sketch');
  doc = {
    ...doc,
    strokes: [
      ...doc.strokes,
      {
        ...doc.strokes[0],
        id: 'st2',
        points: [
          { x: 400, y: 400 },
          { x: 500, y: 450 },
        ],
      },
    ],
  };
  doc = await appendProvenanceCheckpoint(doc, 'Final Inks');

  const cert = await buildProvenanceCertificate(doc);
  const validRes = await verifyProvenanceCertificate(cert, doc);
  assert.equal(validRes.validChain, true);
  assert.equal(validRes.matchesActiveProject, true);

  // Tamper with a checkpoint strokeCount
  const tampered = structuredClone(cert);
  tampered.checkpoints[1].strokeCount = 999;
  const tamperedRes = await verifyProvenanceCertificate(tampered, doc);
  assert.equal(tamperedRes.validChain, false);
  assert.equal(tamperedRes.brokenAtIndex, 1);

  // Modify active doc after certificate export
  const editedDoc: ProjectDocument = { ...doc, title: 'Modified Title' };
  const driftRes = await verifyProvenanceCertificate(cert, editedDoc);
  assert.equal(driftRes.validChain, true);
  assert.equal(driftRes.matchesActiveProject, false);
});

test('Encrypted local vault protects artworks at rest and supports .sketchvault bundles', async () => {
  const doc = await makeSampleProject('proj_vault_1');
  await saveProject(doc, null);

  const key = await enableVaultPassphrase('my-artist-pass-99');
  // Without key, encrypted project cannot be read
  assert.equal(await loadProject(doc.id, null), null);

  // Wrong passphrase fails
  await assert.rejects(async () => {
    await unlockVaultWithPassphrase('bad-pass');
  });

  // Correct passphrase unlocks and decrypts
  const unlockedKey = await unlockVaultWithPassphrase('my-artist-pass-99');
  const loaded = await loadProject(doc.id, unlockedKey);
  assert.ok(loaded);
  if (!loaded) assert.fail('Expected loaded project');
  assert.equal(loaded.title, doc.title);
  assert.equal(loaded.strokes.length, 1);

  // Export & import standalone .sketchvault bundle
  const bundle = await exportEncryptedVaultBundle(doc, 'transfer-secret');
  const imported = await importEncryptedVaultBundle(JSON.stringify(bundle), 'transfer-secret');
  assert.equal(imported.title, doc.title);
  assert.equal(imported.strokes[0].color, '#38BDF8');

  await disableVaultPassphrase(key);
  await deleteProject(doc.id);
});

test('SVG exporter respects stripMetadata IP-clean mode', async () => {
  const doc = await makeSampleProject('proj_svg_1');
  const cleanSvg = buildSvgDocument(doc, { includeBackground: true, stripMetadata: true });
  assert.ok(cleanSvg.includes('<svg'));
  assert.ok(!cleanSvg.includes('<metadata'));
  assert.ok(!cleanSvg.includes(doc.authorAlias));

  const taggedSvg = buildSvgDocument(doc, { includeBackground: false, stripMetadata: false });
  assert.ok(taggedSvg.includes('data-provenance-sha256'));

  // Filled & pencil rendering in SVG
  const filledDoc: ProjectDocument = {
    ...doc,
    strokes: [
      { ...doc.strokes[0], closed: true, fillColor: '#F43F5E', fillOpacity: 0.7 },
      { ...doc.strokes[0], id: 'p1', brushStyle: 'pencil' },
    ],
  };
  const richSvg = buildSvgDocument(filledDoc, { includeBackground: true, stripMetadata: true });
  assert.ok(richSvg.includes('fill="#F43F5E"'));
  assert.ok(richSvg.includes('stroke-dasharray='));
});

test('Anti-scraper micro-shield leaves transparent pixels untouched and perturbs seeded RGB within bounds', () => {
  const rgba = new Uint8ClampedArray([
    120, 140, 160, 255, // opaque pixel
    120, 140, 160, 0,   // transparent pixel
    120, 140, 160, 255, // opaque pixel
    120, 140, 160, 255, // opaque pixel
  ]);
  const copy = new Uint8ClampedArray(rgba);
  applyAntiScrapeMicroShield(copy, 2, 2, 'seed-hash-1', 2);

  // Transparent pixel remains strictly unchanged
  assert.equal(copy[4], 120);
  assert.equal(copy[5], 140);
  assert.equal(copy[6], 160);
  assert.equal(copy[7], 0);

  // Opaque pixels stay within ±5 perceptual micro-bounds
  assert.ok(Math.abs(copy[0] - 120) <= 5);
  assert.ok(Math.abs(copy[1] - 140) <= 5);
  assert.ok(Math.abs(copy[2] - 160) <= 5);
});

test('Vault auto-lock setting and local storage footprint report accurately', async () => {
  const doc = await makeSampleProject('proj_fp_1');
  await saveProject(doc, null);
  const meta = await setVaultAutoLockMinutes(15);
  assert.equal(meta.autoLockMinutes, 15);

  const footprint = await getLocalVaultFootprint();
  assert.ok(footprint.projectCount >= 1);
  assert.ok(footprint.approximateBytes > 100);
  await deleteProject(doc.id);
});
