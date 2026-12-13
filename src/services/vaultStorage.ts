import { ProjectDocument, ProjectSummary } from '../types/studio';
import {
  base64ToBytes,
  bytesToBase64,
  decryptText,
  deriveKeyFromPassphrase,
  encryptText,
  randomBytes,
  SealedEnvelope,
  sha256Hex,
} from './cryptoEngine';

const META_KEY = 'sketchsheet:vault:meta:v1';
const INDEX_KEY = 'sketchsheet:vault:index:v1';
const ACTIVE_ID_KEY = 'sketchsheet:vault:activeId:v1';
const PROJECT_PREFIX = 'sketchsheet:vault:project:';

export interface VaultMeta {
  lockEnabled: boolean;
  saltBase64?: string;
  verifierHash?: string;
  autoLockMinutes?: 0 | 5 | 15 | 30;
}

interface StoredProjectRecord {
  encrypted: boolean;
  envelope?: SealedEnvelope;
  document?: ProjectDocument;
}

export interface EncryptedVaultBundle {
  format: 'sketchsheet.vault.v1';
  exportedAt: string;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  saltBase64: string;
  titleHint: string;
  provenanceDigest: string;
  cipher: SealedEnvelope;
}

interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

const memoryFallback = new Map<string, string>();
let cachedStore: KeyValueStore | null = null;

async function getStore(): Promise<KeyValueStore> {
  if (cachedStore) return cachedStore;

  const isBrowser = typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  const isReactNative =
    typeof navigator !== 'undefined' && navigator.product === 'ReactNative';

  if (isReactNative || isBrowser) {
    try {
      const mod = await import('@react-native-async-storage/async-storage');
      const asyncStorage = mod.default;
      if (asyncStorage && typeof asyncStorage.getItem === 'function') {
        await asyncStorage.getItem(META_KEY);
        cachedStore = asyncStorage;
        return cachedStore;
      }
    } catch {
      // Fall back to localStorage or memory store
    }
  }

  if (isBrowser) {
    cachedStore = {
      getItem: async (k) => window.localStorage.getItem(k),
      setItem: async (k, v) => window.localStorage.setItem(k, v),
      removeItem: async (k) => window.localStorage.removeItem(k),
    };
    return cachedStore;
  }

  cachedStore = {
    getItem: async (k) => memoryFallback.get(k) ?? null,
    setItem: async (k, v) => {
      memoryFallback.set(k, v);
    },
    removeItem: async (k) => {
      memoryFallback.delete(k);
    },
  };
  return cachedStore;
}

function summarizeDocument(doc: ProjectDocument, encrypted: boolean): ProjectSummary {
  const checkpoints = doc.provenance.checkpoints;
  const latestChainHash =
    checkpoints.length > 0
      ? checkpoints[checkpoints.length - 1].chainHash
      : doc.provenance.genesisHash;

  return {
    id: doc.id,
    title: encrypted ? 'Protected Artwork' : doc.title,
    width: doc.width,
    height: doc.height,
    theme: doc.theme,
    strokeCount: doc.strokes.length,
    layerCount: doc.layers.length,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    latestChainHash,
    encrypted,
    previewStrokes: encrypted
      ? []
      : doc.strokes.slice(0, 80).map((s) => ({
          points: s.points.filter((_, idx) => idx % 2 === 0 || idx === s.points.length - 1),
          color: s.color,
          width: s.width,
        })),
  };
}

export async function getVaultMeta(): Promise<VaultMeta> {
  const store = await getStore();
  const raw = await store.getItem(META_KEY);
  if (!raw) return { lockEnabled: false, autoLockMinutes: 0 };
  try {
    return JSON.parse(raw) as VaultMeta;
  } catch {
    return { lockEnabled: false, autoLockMinutes: 0 };
  }
}

export async function setVaultAutoLockMinutes(minutes: 0 | 5 | 15 | 30): Promise<VaultMeta> {
  const store = await getStore();
  const current = await getVaultMeta();
  const updated: VaultMeta = { ...current, autoLockMinutes: minutes };
  await store.setItem(META_KEY, JSON.stringify(updated));
  return updated;
}

export async function getLocalVaultFootprint(): Promise<{
  projectCount: number;
  totalStrokes: number;
  approximateBytes: number;
}> {
  const store = await getStore();
  const summaries = await listProjectSummaries();
  let totalBytes = 0;
  let totalStrokes = 0;

  for (const s of summaries) {
    totalStrokes += s.strokeCount;
    const raw = await store.getItem(`${PROJECT_PREFIX}${s.id}`);
    if (raw) totalBytes += raw.length * 2;
  }

  return {
    projectCount: summaries.length,
    totalStrokes,
    approximateBytes: totalBytes,
  };
}

export async function getActiveProjectId(): Promise<string | null> {
  const store = await getStore();
  return store.getItem(ACTIVE_ID_KEY);
}

export async function setActiveProjectId(id: string): Promise<void> {
  const store = await getStore();
  await store.setItem(ACTIVE_ID_KEY, id);
}

export async function listProjectSummaries(): Promise<ProjectSummary[]> {
  const store = await getStore();
  const raw = await store.getItem(INDEX_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as ProjectSummary[];
    return parsed.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return [];
  }
}

async function saveProjectIndex(summaries: ProjectSummary[]): Promise<void> {
  const store = await getStore();
  await store.setItem(INDEX_KEY, JSON.stringify(summaries));
}

/**
 * Configures or updates the local Vault passphrase, encrypting all existing
 * stored projects at rest with AES-256-GCM and returning the derived 256-bit key.
 */
export async function enableVaultPassphrase(passphrase: string): Promise<Uint8Array> {
  if (passphrase.trim().length < 4) {
    throw new Error('Passphrase must be at least 4 characters');
  }
  const salt = await randomBytes(16);
  const key = await deriveKeyFromPassphrase(passphrase, salt);
  const verifierHash = await sha256Hex(`vault-verify:${bytesToBase64(key)}`);
  const currentMeta = await getVaultMeta();
  const meta: VaultMeta = {
    lockEnabled: true,
    saltBase64: bytesToBase64(salt),
    verifierHash,
    autoLockMinutes: currentMeta.autoLockMinutes ?? 15,
  };

  // Re-encrypt all existing plaintext projects so nothing remains exposed on disk
  const summaries = await listProjectSummaries();
  const updatedSummaries: ProjectSummary[] = [];
  for (const item of summaries) {
    const doc = await loadProject(item.id, null);
    if (doc) {
      await saveProject(doc, key);
      updatedSummaries.push(summarizeDocument(doc, true));
    } else {
      updatedSummaries.push({ ...item, encrypted: true, title: 'Protected Artwork', previewStrokes: [] });
    }
  }

  const store = await getStore();
  await store.setItem(META_KEY, JSON.stringify(meta));
  await saveProjectIndex(updatedSummaries);
  return key;
}

/** Verifies an artist's passphrase against stored verifier and returns the AES-256 key. */
export async function unlockVaultWithPassphrase(passphrase: string): Promise<Uint8Array> {
  const meta = await getVaultMeta();
  if (!meta.lockEnabled || !meta.saltBase64 || !meta.verifierHash) {
    throw new Error('Vault passphrase lock is not enabled');
  }
  const salt = base64ToBytes(meta.saltBase64);
  const key = await deriveKeyFromPassphrase(passphrase, salt);
  const verifier = await sha256Hex(`vault-verify:${bytesToBase64(key)}`);
  if (verifier !== meta.verifierHash) {
    throw new Error('Incorrect vault passphrase');
  }
  return key;
}

/** Disables Vault Passphrase lock (must already be unlocked with valid key). */
export async function disableVaultPassphrase(activeKey: Uint8Array): Promise<void> {
  const summaries = await listProjectSummaries();
  const nextSummaries: ProjectSummary[] = [];
  for (const item of summaries) {
    const doc = await loadProject(item.id, activeKey);
    if (doc) {
      await saveProject(doc, null);
      nextSummaries.push(summarizeDocument(doc, false));
    }
  }
  const store = await getStore();
  await store.setItem(META_KEY, JSON.stringify({ lockEnabled: false }));
  await saveProjectIndex(nextSummaries);
}

/** Saves a project strictly to local storage (encrypted if vault key provided). */
export async function saveProject(
  doc: ProjectDocument,
  vaultKey: Uint8Array | null
): Promise<ProjectSummary> {
  const store = await getStore();
  const keyName = `${PROJECT_PREFIX}${doc.id}`;
  let record: StoredProjectRecord;

  if (vaultKey) {
    const envelope = await encryptText(JSON.stringify(doc), vaultKey);
    record = { encrypted: true, envelope };
  } else {
    record = { encrypted: false, document: doc };
  }

  await store.setItem(keyName, JSON.stringify(record));

  const summary = summarizeDocument(doc, Boolean(vaultKey));
  const current = await listProjectSummaries();
  const filtered = current.filter((s) => s.id !== doc.id);
  await saveProjectIndex([summary, ...filtered]);
  return summary;
}

/** Loads and decrypts (if encrypted) a project from local storage. */
export async function loadProject(
  id: string,
  vaultKey: Uint8Array | null
): Promise<ProjectDocument | null> {
  const store = await getStore();
  const raw = await store.getItem(`${PROJECT_PREFIX}${id}`);
  if (!raw) return null;

  const record = JSON.parse(raw) as StoredProjectRecord;
  if (!record.encrypted && record.document) {
    return record.document;
  }
  if (record.encrypted && record.envelope) {
    if (!vaultKey) {
      return null;
    }
    const json = await decryptText(record.envelope, vaultKey);
    return JSON.parse(json) as ProjectDocument;
  }
  return null;
}

/** Loads decrypted summaries (including real titles & previews) when unlocked. */
export async function listUnlockedProjectSummaries(
  vaultKey: Uint8Array | null
): Promise<ProjectSummary[]> {
  const summaries = await listProjectSummaries();
  if (!vaultKey) return summaries;

  const unlocked: ProjectSummary[] = [];
  for (const item of summaries) {
    try {
      const doc = await loadProject(item.id, vaultKey);
      if (doc) {
        const s = summarizeDocument(doc, false);
        unlocked.push({ ...s, encrypted: true });
      } else {
        unlocked.push(item);
      }
    } catch {
      unlocked.push(item);
    }
  }
  return unlocked;
}

/** Permanently removes a local project from the vault. */
export async function deleteProject(id: string): Promise<void> {
  const store = await getStore();
  await store.removeItem(`${PROJECT_PREFIX}${id}`);
  const current = await listProjectSummaries();
  await saveProjectIndex(current.filter((s) => s.id !== id));
}

/** Exports an encrypted standalone `.sketchvault` bundle protected by passphrase. */
export async function exportEncryptedVaultBundle(
  doc: ProjectDocument,
  passphrase: string
): Promise<EncryptedVaultBundle> {
  if (passphrase.trim().length < 4) {
    throw new Error('Bundle passphrase must be at least 4 characters');
  }
  const iterations = 50000;
  const salt = await randomBytes(16);
  const key = await deriveKeyFromPassphrase(passphrase, salt, iterations);
  const cipher = await encryptText(JSON.stringify(doc), key);
  const checkpoints = doc.provenance.checkpoints;
  const provenanceDigest =
    checkpoints.length > 0
      ? checkpoints[checkpoints.length - 1].chainHash
      : doc.provenance.genesisHash;

  return {
    format: 'sketchsheet.vault.v1',
    exportedAt: new Date().toISOString(),
    kdf: 'PBKDF2-SHA256',
    iterations,
    saltBase64: bytesToBase64(salt),
    titleHint: 'Encrypted SketchSheet Project',
    provenanceDigest,
    cipher,
  };
}

/** Decrypts and validates a `.sketchvault` encrypted project file. */
export async function importEncryptedVaultBundle(
  rawJson: string,
  passphrase: string
): Promise<ProjectDocument> {
  const bundle = JSON.parse(rawJson) as EncryptedVaultBundle;
  if (bundle.format !== 'sketchsheet.vault.v1' || !bundle.saltBase64 || !bundle.cipher) {
    throw new Error('Not a valid .sketchvault file');
  }
  const salt = base64ToBytes(bundle.saltBase64);
  const key = await deriveKeyFromPassphrase(passphrase, salt, bundle.iterations || 50000);
  const json = await decryptText(bundle.cipher, key);
  const doc = JSON.parse(json) as ProjectDocument;
  if (!doc || !Array.isArray(doc.layers) || !Array.isArray(doc.strokes)) {
    throw new Error('Decrypted payload is not a valid project document');
  }
  return doc;
}
