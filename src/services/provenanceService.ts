import {
  ProjectDocument,
  ProvenanceCertificate,
  ProvenanceCheckpoint,
} from '../types/studio';
import { createId } from '../engine/geometry';
import { sha256Hex } from './cryptoEngine';

/**
 * Produces a canonical deterministic string representation of the artwork state
 * (dimensions, theme, layers, strokes, author alias) for SHA-256 IP fingerprinting.
 */
export function canonicalizeProjectState(doc: ProjectDocument): string {
  const payload = {
    id: doc.id,
    version: doc.version,
    title: doc.title,
    authorAlias: doc.authorAlias,
    width: doc.width,
    height: doc.height,
    theme: doc.theme,
    createdAt: doc.createdAt,
    layers: doc.layers.map((l) => ({
      id: l.id,
      name: l.name,
      visible: l.visible,
      locked: l.locked,
      opacity: Number(l.opacity.toFixed(3)),
    })),
    strokes: doc.strokes.map((s) => ({
      id: s.id,
      layerId: s.layerId,
      color: s.color,
      width: Number(s.width.toFixed(2)),
      opacity: Number(s.opacity.toFixed(3)),
      brushStyle: s.brushStyle,
      closed: Boolean(s.closed),
      points: s.points.map((p) => [Number(p.x.toFixed(2)), Number(p.y.toFixed(2))]),
    })),
  };
  return JSON.stringify(payload);
}

/** Computes the SHA-256 digest of the canonical artwork geometry and layers. */
export async function computeProjectContentHash(doc: ProjectDocument): Promise<string> {
  return sha256Hex(canonicalizeProjectState(doc));
}

async function computeChainLinkHash(
  prevChainHash: string,
  contentHash: string,
  timestamp: string,
  strokeCount: number,
  layerCount: number,
  label: string
): Promise<string> {
  const preimage = [
    prevChainHash,
    contentHash,
    timestamp,
    String(strokeCount),
    String(layerCount),
    label,
  ].join('|');
  return sha256Hex(preimage);
}

/** Initializes the cryptographic genesis checkpoint on a newly created project. */
export async function initializeProjectProvenance(doc: ProjectDocument): Promise<ProjectDocument> {
  const contentHash = await computeProjectContentHash(doc);
  const genesisHash = await sha256Hex(
    `${doc.id}|${doc.createdAt}|${doc.width}x${doc.height}|${contentHash}`
  );
  const firstChainHash = await computeChainLinkHash(
    genesisHash,
    contentHash,
    doc.createdAt,
    doc.strokes.length,
    doc.layers.length,
    'Project Created'
  );

  const checkpoint: ProvenanceCheckpoint = {
    id: createId('cp'),
    timestamp: doc.createdAt,
    label: 'Project Created',
    strokeCount: doc.strokes.length,
    layerCount: doc.layers.length,
    contentHash,
    prevChainHash: genesisHash,
    chainHash: firstChainHash,
  };

  return {
    ...doc,
    provenance: {
      genesisHash,
      checkpoints: [checkpoint],
    },
  };
}

/** Appends a new timestamped SHA-256 hash-chain checkpoint to the project ledger. */
export async function appendProvenanceCheckpoint(
  doc: ProjectDocument,
  label: string
): Promise<ProjectDocument> {
  const timestamp = new Date().toISOString();
  const contentHash = await computeProjectContentHash(doc);
  const checkpoints = doc.provenance.checkpoints;
  const prevChainHash =
    checkpoints.length > 0
      ? checkpoints[checkpoints.length - 1].chainHash
      : doc.provenance.genesisHash;

  const chainHash = await computeChainLinkHash(
    prevChainHash,
    contentHash,
    timestamp,
    doc.strokes.length,
    doc.layers.length,
    label
  );

  const nextCheckpoint: ProvenanceCheckpoint = {
    id: createId('cp'),
    timestamp,
    label,
    strokeCount: doc.strokes.length,
    layerCount: doc.layers.length,
    contentHash,
    prevChainHash,
    chainHash,
  };

  return {
    ...doc,
    updatedAt: timestamp,
    provenance: {
      ...doc.provenance,
      checkpoints: [...checkpoints, nextCheckpoint],
    },
  };
}

/** Builds a portable local Proof-of-Creation JSON certificate. */
export async function buildProvenanceCertificate(
  doc: ProjectDocument
): Promise<ProvenanceCertificate> {
  const currentContentHash = await computeProjectContentHash(doc);
  const checkpoints = doc.provenance.checkpoints;
  const latestChainHash =
    checkpoints.length > 0
      ? checkpoints[checkpoints.length - 1].chainHash
      : doc.provenance.genesisHash;

  return {
    schema: 'sketchsheet.provenance.v1',
    exportedAt: new Date().toISOString(),
    projectId: doc.id,
    title: doc.title,
    authorAlias: doc.authorAlias || 'Local Artist',
    dimensions: { width: doc.width, height: doc.height },
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    genesisHash: doc.provenance.genesisHash,
    currentContentHash,
    latestChainHash,
    strokeCount: doc.strokes.length,
    layerCount: doc.layers.length,
    checkpoints,
  };
}

export interface ProvenanceVerificationResult {
  validChain: boolean;
  matchesActiveProject: boolean | null;
  brokenAtIndex: number | null;
  summary: string;
}

/**
 * Cryptographically verifies every link in a ProvenanceCertificate's hash chain
 * and optionally compares it against the active canvas document.
 */
export async function verifyProvenanceCertificate(
  cert: ProvenanceCertificate,
  activeDoc?: ProjectDocument
): Promise<ProvenanceVerificationResult> {
  if (cert.schema !== 'sketchsheet.provenance.v1' || !Array.isArray(cert.checkpoints)) {
    return {
      validChain: false,
      matchesActiveProject: null,
      brokenAtIndex: 0,
      summary: 'Invalid certificate format.',
    };
  }

  let expectedPrev = cert.genesisHash;
  for (let i = 0; i < cert.checkpoints.length; i++) {
    const cp = cert.checkpoints[i];
    if (cp.prevChainHash !== expectedPrev) {
      return {
        validChain: false,
        matchesActiveProject: null,
        brokenAtIndex: i,
        summary: `Hash chain mismatch at checkpoint #${i + 1} (${cp.label}).`,
      };
    }
    const recomputed = await computeChainLinkHash(
      cp.prevChainHash,
      cp.contentHash,
      cp.timestamp,
      cp.strokeCount,
      cp.layerCount,
      cp.label
    );
    if (recomputed !== cp.chainHash) {
      return {
        validChain: false,
        matchesActiveProject: null,
        brokenAtIndex: i,
        summary: `Tampered checkpoint digest at #${i + 1} (${cp.label}).`,
      };
    }
    expectedPrev = cp.chainHash;
  }

  if (cert.checkpoints.length > 0 && expectedPrev !== cert.latestChainHash) {
    return {
      validChain: false,
      matchesActiveProject: null,
      brokenAtIndex: cert.checkpoints.length - 1,
      summary: 'Latest chain hash does not match terminal checkpoint.',
    };
  }

  let matchesActiveProject: boolean | null = null;
  if (activeDoc) {
    const currentHash = await computeProjectContentHash(activeDoc);
    matchesActiveProject = currentHash === cert.currentContentHash;
  }

  return {
    validChain: true,
    matchesActiveProject,
    brokenAtIndex: null,
    summary:
      matchesActiveProject === true
        ? 'Hash chain valid and matches the active artwork byte-for-byte.'
        : matchesActiveProject === false
          ? 'Hash chain valid, though canvas has newer unsaved edits since this certificate.'
          : `Verified ${cert.checkpoints.length} cryptographic provenance checkpoint(s).`,
  };
}
