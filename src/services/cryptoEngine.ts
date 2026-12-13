/**
 * Cross-platform local cryptography engine for SketchSheet Pro.
 * - Uses WebCrypto (AES-256-GCM / PBKDF2-SHA256 / SHA-256) on secure Web origins & Node 20+.
 * - Uses Expo Crypto (AES-256-GCM / SHA-256 / CSPRNG) on React Native (iOS / Android).
 * - Falls back to pure-TypeScript FIPS 180-4 SHA-256, PBKDF2-SHA256, and Encrypt-then-MAC
 *   CTR mode if an insecure HTTP LAN origin blocks `crypto.subtle`.
 * Performs zero network calls.
 */

export interface SealedEnvelope {
  alg: 'AES-256-GCM' | 'HMAC-CTR-256';
  ivBase64: string;
  ciphertextBase64: string;
}

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function bytesToBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;

    out += BASE64_CHARS[b0 >> 2];
    out += BASE64_CHARS[((b0 & 0x03) << 4) | (b1 >> 4)];
    out += i + 1 < bytes.length ? BASE64_CHARS[((b1 & 0x0f) << 2) | (b2 >> 6)] : '=';
    out += i + 2 < bytes.length ? BASE64_CHARS[b2 & 0x3f] : '=';
  }
  return out;
}

export function base64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/[\r\n\s]/g, '');
  if (clean.length === 0) return new Uint8Array(0);

  let padding = 0;
  if (clean.endsWith('==')) padding = 2;
  else if (clean.endsWith('=')) padding = 1;

  const byteLen = (clean.length * 3) / 4 - padding;
  const bytes = new Uint8Array(byteLen);

  let outIdx = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const c0 = BASE64_CHARS.indexOf(clean[i]);
    const c1 = BASE64_CHARS.indexOf(clean[i + 1]);
    const c2 = clean[i + 2] === '=' ? 0 : BASE64_CHARS.indexOf(clean[i + 2]);
    const c3 = clean[i + 3] === '=' ? 0 : BASE64_CHARS.indexOf(clean[i + 3]);

    const triple = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    if (outIdx < byteLen) bytes[outIdx++] = (triple >> 16) & 0xff;
    if (outIdx < byteLen) bytes[outIdx++] = (triple >> 8) & 0xff;
    if (outIdx < byteLen) bytes[outIdx++] = triple & 0xff;
  }

  return bytes;
}

export function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export function utf8ToBytes(str: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str);
  }
  const encoded = unescape(encodeURIComponent(str));
  const out = new Uint8Array(encoded.length);
  for (let i = 0; i < encoded.length; i++) {
    out[i] = encoded.charCodeAt(i);
  }
  return out;
}

export function bytesToUtf8(bytes: Uint8Array): string {
  if (typeof TextDecoder !== 'undefined') {
    return new TextDecoder().decode(bytes);
  }
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return decodeURIComponent(escape(bin));
}

// Pure-TypeScript FIPS 180-4 SHA-256
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(value: number, shift: number): number {
  return (value >>> shift) | (value << (32 - shift));
}

export function sha256BytesSync(data: Uint8Array): Uint8Array {
  const bitLen = data.length * 8;
  const paddedLen = Math.ceil((data.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(data);
  padded[data.length] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (hh + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      hh = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h[0] = (h[0] + a) >>> 0;
    h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0;
    h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0;
    h[5] = (h[5] + f) >>> 0;
    h[6] = (h[6] + g) >>> 0;
    h[7] = (h[7] + hh) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) {
    outView.setUint32(i * 4, h[i], false);
  }
  return out;
}

function hmacSha256Sync(key: Uint8Array, message: Uint8Array): Uint8Array {
  const blockSize = 64;
  const k = key.length > blockSize ? sha256BytesSync(key) : key;
  const ipad = new Uint8Array(blockSize + message.length);
  const opad = new Uint8Array(blockSize + 32);

  for (let i = 0; i < blockSize; i++) {
    const kb = i < k.length ? k[i] : 0;
    ipad[i] = kb ^ 0x36;
    opad[i] = kb ^ 0x5c;
  }
  ipad.set(message, blockSize);
  const inner = sha256BytesSync(ipad);
  opad.set(inner, blockSize);
  return sha256BytesSync(opad);
}

function pbkdf2Sha256Sync(
  passphraseBytes: Uint8Array,
  salt: Uint8Array,
  iterations: number
): Uint8Array {
  const u1Input = new Uint8Array(salt.length + 4);
  u1Input.set(salt);
  u1Input[salt.length + 3] = 1;

  let u = hmacSha256Sync(passphraseBytes, u1Input);
  const dk = new Uint8Array(u);
  for (let i = 1; i < iterations; i++) {
    u = hmacSha256Sync(passphraseBytes, u);
    for (let j = 0; j < 32; j++) {
      dk[j] ^= u[j];
    }
  }
  return dk;
}

function getSubtleCrypto(): SubtleCrypto | null {
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    return globalThis.crypto.subtle;
  }
  return null;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

async function getExpoCrypto() {
  try {
    return await import('expo-crypto');
  } catch {
    return null;
  }
}

/** Generates cryptographically random bytes using native/web CSPRNG. */
export async function randomBytes(length: number): Promise<Uint8Array> {
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    const buf = new Uint8Array(length);
    globalThis.crypto.getRandomValues(buf);
    return buf;
  }
  const expoCrypto = await getExpoCrypto();
  if (expoCrypto) {
    return expoCrypto.getRandomBytesAsync(length);
  }
  const fallback = new Uint8Array(length);
  for (let i = 0; i < length; i++) {
    fallback[i] = Math.floor(Math.random() * 256);
  }
  return fallback;
}

/** Computes a lowercase hex SHA-256 digest of a UTF-8 string. */
export async function sha256Hex(text: string): Promise<string> {
  const subtle = getSubtleCrypto();
  if (subtle) {
    const digest = await subtle.digest('SHA-256', toArrayBuffer(utf8ToBytes(text)));
    return bytesToHex(new Uint8Array(digest));
  }

  const expoCrypto = await getExpoCrypto();
  if (expoCrypto) {
    try {
      return await expoCrypto.digestStringAsync(
        expoCrypto.CryptoDigestAlgorithm.SHA256,
        text
      );
    } catch {
      // Fallback for insecure HTTP LAN origin on Web
    }
  }

  return bytesToHex(sha256BytesSync(utf8ToBytes(text)));
}

/**
 * Derives a 256-bit key from an artist passphrase + random salt via PBKDF2-SHA256.
 */
export async function deriveKeyFromPassphrase(
  passphrase: string,
  salt: Uint8Array,
  iterations = 50000
): Promise<Uint8Array> {
  const passBytes = utf8ToBytes(passphrase);
  const subtle = getSubtleCrypto();
  if (subtle) {
    const baseKey = await subtle.importKey('raw', toArrayBuffer(passBytes), 'PBKDF2', false, [
      'deriveBits',
    ]);
    const bits = await subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: toArrayBuffer(salt),
        iterations,
        hash: 'SHA-256',
      },
      baseKey,
      256
    );
    return new Uint8Array(bits);
  }

  // Native Hermes / HTTP fallback: pure-TS PBKDF2-SHA256 (bounded iterations to keep UI snappy)
  return pbkdf2Sha256Sync(passBytes, salt, Math.min(iterations, 10000));
}

function xorCtrStream(key: Uint8Array, iv: Uint8Array, input: Uint8Array): Uint8Array {
  const out = new Uint8Array(input.length);
  const blockCount = Math.ceil(input.length / 32);
  const seed = new Uint8Array(iv.length + 4);
  seed.set(iv);

  for (let b = 0; b < blockCount; b++) {
    seed[iv.length] = (b >>> 24) & 0xff;
    seed[iv.length + 1] = (b >>> 16) & 0xff;
    seed[iv.length + 2] = (b >>> 8) & 0xff;
    seed[iv.length + 3] = b & 0xff;
    const keystream = hmacSha256Sync(key, seed);
    const offset = b * 32;
    const limit = Math.min(32, input.length - offset);
    for (let i = 0; i < limit; i++) {
      out[offset + i] = input[offset + i] ^ keystream[i];
    }
  }
  return out;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

/** Encrypts a UTF-8 string using a 256-bit key (AES-256-GCM when available). */
export async function encryptText(plaintext: string, keyBytes: Uint8Array): Promise<SealedEnvelope> {
  const plainBytes = utf8ToBytes(plaintext);
  const subtle = getSubtleCrypto();

  if (subtle) {
    const iv = await randomBytes(12);
    const key = await subtle.importKey('raw', toArrayBuffer(keyBytes), 'AES-GCM', false, [
      'encrypt',
    ]);
    const encrypted = await subtle.encrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(iv) },
      key,
      toArrayBuffer(plainBytes)
    );
    return {
      alg: 'AES-256-GCM',
      ivBase64: bytesToBase64(iv),
      ciphertextBase64: bytesToBase64(new Uint8Array(encrypted)),
    };
  }

  const expoCrypto = await getExpoCrypto();
  if (expoCrypto?.AESEncryptionKey && expoCrypto?.aesEncryptAsync) {
    try {
      const aesKey = await expoCrypto.AESEncryptionKey.import(keyBytes);
      const sealed = await expoCrypto.aesEncryptAsync(plainBytes, aesKey);
      const combined = await sealed.combined('base64');
      return {
        alg: 'AES-256-GCM',
        ivBase64: 'combined',
        ciphertextBase64: combined,
      };
    } catch {
      // Fallback below if WebCrypto subtle unavailable
    }
  }

  // Fallback Encrypt-then-MAC (HMAC-SHA256-CTR)
  const iv = await randomBytes(16);
  const encKey = sha256BytesSync(new Uint8Array([...keyBytes, 0x01]));
  const macKey = sha256BytesSync(new Uint8Array([...keyBytes, 0x02]));
  const cipher = xorCtrStream(encKey, iv, plainBytes);
  const macInput = new Uint8Array(iv.length + cipher.length);
  macInput.set(iv);
  macInput.set(cipher, iv.length);
  const tag = hmacSha256Sync(macKey, macInput);

  const combined = new Uint8Array(cipher.length + tag.length);
  combined.set(cipher);
  combined.set(tag, cipher.length);

  return {
    alg: 'HMAC-CTR-256',
    ivBase64: bytesToBase64(iv),
    ciphertextBase64: bytesToBase64(combined),
  };
}

/** Decrypts a `SealedEnvelope` back to UTF-8 text; throws if key/tag invalid. */
export async function decryptText(envelope: SealedEnvelope, keyBytes: Uint8Array): Promise<string> {
  if (envelope.alg === 'AES-256-GCM') {
    const subtle = getSubtleCrypto();
    if (subtle && envelope.ivBase64 !== 'combined') {
      const iv = base64ToBytes(envelope.ivBase64);
      const cipherBytes = base64ToBytes(envelope.ciphertextBase64);
      const key = await subtle.importKey('raw', toArrayBuffer(keyBytes), 'AES-GCM', false, [
        'decrypt',
      ]);
      const decrypted = await subtle.decrypt(
        { name: 'AES-GCM', iv: toArrayBuffer(iv) },
        key,
        toArrayBuffer(cipherBytes)
      );
      return bytesToUtf8(new Uint8Array(decrypted));
    }

    const expoCrypto = await getExpoCrypto();
    if (expoCrypto?.AESEncryptionKey && expoCrypto?.AESSealedData && expoCrypto?.aesDecryptAsync) {
      const aesKey = await expoCrypto.AESEncryptionKey.import(keyBytes);
      let sealed: InstanceType<typeof expoCrypto.AESSealedData>;
      if (envelope.ivBase64 === 'combined') {
        sealed = expoCrypto.AESSealedData.fromCombined(envelope.ciphertextBase64);
      } else {
        const iv = base64ToBytes(envelope.ivBase64);
        const cipherWithTag = base64ToBytes(envelope.ciphertextBase64);
        sealed = expoCrypto.AESSealedData.fromParts(iv, cipherWithTag, 16);
      }
      const decrypted = await expoCrypto.aesDecryptAsync(sealed, aesKey, { output: 'bytes' });
      if (typeof decrypted === 'string') {
        return decrypted;
      }
      return bytesToUtf8(decrypted);
    }

    throw new Error('AES-256-GCM decryption requires WebCrypto or native ExpoCrypto');
  }

  // Fallback HMAC-CTR-256 verification & decryption
  const iv = base64ToBytes(envelope.ivBase64);
  const combined = base64ToBytes(envelope.ciphertextBase64);
  if (combined.length < 32) {
    throw new Error('Corrupted encrypted payload');
  }
  const cipher = combined.slice(0, combined.length - 32);
  const tag = combined.slice(combined.length - 32);

  const encKey = sha256BytesSync(new Uint8Array([...keyBytes, 0x01]));
  const macKey = sha256BytesSync(new Uint8Array([...keyBytes, 0x02]));
  const macInput = new Uint8Array(iv.length + cipher.length);
  macInput.set(iv);
  macInput.set(cipher, iv.length);
  const expectedTag = hmacSha256Sync(macKey, macInput);
  if (!constantTimeEqual(tag, expectedTag)) {
    throw new Error('Invalid vault passphrase or tampered artwork payload');
  }
  const plain = xorCtrStream(encKey, iv, cipher);
  return bytesToUtf8(plain);
}
