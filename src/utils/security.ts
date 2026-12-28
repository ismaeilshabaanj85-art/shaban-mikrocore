export const MAX_LOGIN_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 5 * 60 * 1000; // 5 minutes

export const ADMIN_MAX_LOGIN_ATTEMPTS = 3;
export const ADMIN_LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes
export const ADMIN_INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes

/**
 * Pure TypeScript fallback SHA-256 implementation for environments without SubtleCrypto.
 */
function sha256Fallback(ascii: string): string {
  const rightRotate = (value: number, amount: number) =>
    (value >>> amount) | (value << (32 - amount));

  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  let result = '';

  const words: number[] = [];

  const hash: number[] = [];
  const k: number[] = [];
  let primeCounter = 0;

  const isComposite: Record<number, boolean> = {};
  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) {
        isComposite[i] = true;
      }
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
    }
  }

  const utf8Ascii = unescape(encodeURIComponent(ascii));
  let msg = utf8Ascii + '\x80';
  while ((msg.length % 64) - 56) msg += '\x00';
  const asciiBitLength = utf8Ascii.length * 8;
  for (let i = 0; i < msg.length; i++) {
    const j = msg.charCodeAt(i);
    if (j >> 8) return '';
    words[i >> 2] |= j << (((3 - i) % 4) * 8);
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;

  for (let j = 0; j < words.length; ) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash.slice(0);

    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];

      const a = hash[0];
      const e = hash[4];
      const temp1 =
        hash[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & hash[5]) ^ (~e & hash[6])) +
        k[i] +
        (w[i] =
          i < 16
            ? w[i]
            : (w[i - 16] +
                (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                w[i - 7] +
                (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
              0);

      const temp2 =
        (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));

      hash.unshift((temp1 + temp2) | 0);
      hash[4] = (hash[4] + temp1) | 0;
      hash.pop();
    }

    for (let i = 0; i < 8; i++) {
      hash[i] = (hash[i] + oldHash[i]) | 0;
    }
  }

  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? '0' : '') + b.toString(16);
    }
  }
  return result;
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.length % 2 === 0 ? hex : `0${hex}`;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

function sha256BytesSync(bytes: Uint8Array): Uint8Array {
  const raw = Array.from(bytes, (b) => String.fromCharCode(b)).join('');
  const rightRotate = (value: number, amount: number) =>
    (value >>> amount) | (value << (32 - amount));
  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  const words: number[] = [];
  const bitLength = raw.length * 8;
  const hash: number[] = [];
  const k: number[] = [];
  let primeCounter = 0;
  const isComposite: Record<number, boolean> = {};
  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) isComposite[i] = true;
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
    }
  }
  let msg = raw + '\x80';
  while ((msg.length % 64) - 56) msg += '\x00';
  for (let i = 0; i < msg.length; i++) {
    words[i >> 2] |= msg.charCodeAt(i) << (((3 - i) % 4) * 8);
  }
  words[words.length] = (bitLength / maxWord) | 0;
  words[words.length] = bitLength;
  for (let j = 0; j < words.length; ) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash.slice(0);
    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];
      const a = hash[0];
      const e = hash[4];
      const temp1 =
        hash[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & hash[5]) ^ (~e & hash[6])) +
        k[i] +
        (w[i] =
          i < 16
            ? w[i]
            : (w[i - 16] +
                (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                w[i - 7] +
                (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
              0);
      const temp2 =
        (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
      hash.unshift((temp1 + temp2) | 0);
      hash[4] = (hash[4] + temp1) | 0;
      hash.pop();
    }
    for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
  }
  let hex = '';
  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      hex += (b < 16 ? '0' : '') + b.toString(16);
    }
  }
  return hexToBytes(hex);
}

/**
 * Synchronous RFC 2104 HMAC-SHA256 hex digest (UTF-8 safe).
 */
export function hmacSha256Sync(keyStr: string, message: string): string {
  const encoder = new TextEncoder();
  let keyBytes: Uint8Array = encoder.encode(keyStr);
  const blockSize = 64;
  if (keyBytes.length > blockSize) {
    keyBytes = sha256BytesSync(keyBytes);
  }
  const paddedKey = new Uint8Array(blockSize);
  paddedKey.set(keyBytes);
  const oKeyPad = new Uint8Array(blockSize);
  const iKeyPad = new Uint8Array(blockSize);
  for (let i = 0; i < blockSize; i++) {
    oKeyPad[i] = paddedKey[i] ^ 0x5c;
    iKeyPad[i] = paddedKey[i] ^ 0x36;
  }
  const msgBytes = encoder.encode(message);
  const inner = new Uint8Array(blockSize + msgBytes.length);
  inner.set(iKeyPad);
  inner.set(msgBytes, blockSize);
  const innerHash = sha256BytesSync(inner);
  const outer = new Uint8Array(blockSize + innerHash.length);
  outer.set(oKeyPad);
  outer.set(innerHash, blockSize);
  const outerHash = sha256BytesSync(outer);
  return Array.from(outerHash, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Computes Web Crypto HMAC-SHA256 hex digest (falls back to RFC 2104 sync implementation).
 */
export async function signHmacSha256WebCrypto(keyStr: string, message: string): Promise<string> {
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    const encoder = new TextEncoder();
    const cryptoKey = await globalThis.crypto.subtle.importKey(
      'raw',
      encoder.encode(keyStr),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const sigBuffer = await globalThis.crypto.subtle.sign(
      'HMAC',
      cryptoKey,
      encoder.encode(message)
    );
    return Array.from(new Uint8Array(sigBuffer), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return hmacSha256Sync(keyStr, message);
}

/**
 * Verifies a Web Crypto HMAC-SHA256 hex signature in constant time.
 */
export async function verifyHmacSha256WebCrypto(
  keyStr: string,
  message: string,
  expectedHex: string
): Promise<boolean> {
  if (!keyStr || !expectedHex) return false;
  const computed = await signHmacSha256WebCrypto(keyStr, message);
  return constantTimeEqual(computed, expectedHex);
}

/**
 * Computes SHA-256 hex digest using Web Crypto API (with deterministic fallback).
 */
export async function sha256Hex(input: string): Promise<string> {
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    const encoder = new TextEncoder();
    const data = encoder.encode(input);
    const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  return sha256Fallback(input);
}

/**
 * Generates a cryptographically random hex salt for credential hashing.
 */
export function generateCryptoSalt(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteLength; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Computes a domain-separated salted SHA-256 digest.
 */
export async function hashSaltedSha256(salt: string, value: string): Promise<string> {
  return sha256Hex(`${salt}:${value}`);
}

/**
 * Constant-time string comparison to avoid timing leaks.
 */
export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

/**
 * Verifies a plaintext candidate against a salted SHA-256 hash in constant time.
 */
export async function verifySaltedSha256(
  salt: string,
  candidateValue: string,
  expectedHash: string
): Promise<boolean> {
  if (!salt || !expectedHash) return false;
  const computed = await hashSaltedSha256(salt, candidateValue);
  return constantTimeEqual(computed, expectedHash);
}

/**
 * Sanitizes free-text user inputs against XSS vectors and script injections.
 */
export function sanitizeInput(value: string): string {
  return value
    .replace(/<[^>]*>?/gm, '')
    .replace(/javascript:/gi, '')
    .replace(/on\w+\s*=/gi, '')
    .replace(/[<>`]/g, '')
    .trim();
}

/**
 * Escapes HTML special characters to prevent XSS in DOM/tooltip/template contexts.
 */
export function escapeHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Sanitizes technical identifiers (RouterOS interface names, usernames, hostnames)
 * to prevent command injection in generated CLI scripts.
 */
export function sanitizeCliToken(value: string, fallback = 'default'): string {
  const cleaned = value.replace(/[^a-zA-Z0-9._:/@-]/g, '').trim();
  return cleaned.length > 0 ? cleaned : fallback;
}

/**
 * Strictly sanitizes values interpolated into MikroTik RouterOS quoted strings / scripts.
 * Strips CR, LF, NUL, unescaped double quotes, backslashes, dollar signs, and semicolons.
 */
export function sanitizeRouterOsInput(
  value: string | number | undefined | null,
  options?: { allowSpaces?: boolean; fallback?: string }
): string {
  let cleaned = String(value ?? '').replace(/[\r\n\0"\\$;`]/g, '');
  if (!options?.allowSpaces) {
    cleaned = cleaned.replace(/\s+/g, '');
  } else {
    cleaned = cleaned.replace(/\s+/g, ' ');
  }
  cleaned = cleaned.trim();
  return cleaned.length > 0 ? cleaned : (options?.fallback ?? '');
}

const DANGEROUS_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Recursively clones plain JSON data while stripping prototype-pollution keys.
 */
export function stripDangerousKeys<T>(input: T): T {
  if (Array.isArray(input)) {
    return input.map((item) => stripDangerousKeys(item)) as unknown as T;
  }
  if (input && typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
      if (DANGEROUS_OBJECT_KEYS.has(key)) continue;
      out[key] = stripDangerousKeys(val);
    }
    return out as T;
  }
  return input;
}

/**
 * Generates a compliant UUID v4 for Tenant isolation.
 */
export function generateUUID(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Builds an isolated localStorage key scoped strictly to a specific Tenant UUID.
 */
export function getTenantStorageKey(tenantUuid: string, resource: string): string {
  const safeTenant = sanitizeCliToken(tenantUuid, 'default');
  const safeRes = sanitizeCliToken(resource, 'data');
  return `mikrocore_tenant_${safeTenant}_${safeRes}`;
}

export interface LockoutState {
  failedAttempts: number;
  lockedUntil: number | null;
}

export function evaluateLoginFailure(
  current: LockoutState,
  nowMs: number = Date.now()
): LockoutState {
  if (current.lockedUntil && nowMs < current.lockedUntil) {
    return current;
  }
  const nextAttempts =
    current.lockedUntil && nowMs >= current.lockedUntil ? 1 : current.failedAttempts + 1;
  if (nextAttempts >= MAX_LOGIN_ATTEMPTS) {
    return {
      failedAttempts: nextAttempts,
      lockedUntil: nowMs + LOCKOUT_DURATION_MS,
    };
  }
  return {
    failedAttempts: nextAttempts,
    lockedUntil: null,
  };
}

export function getRemainingLockoutSeconds(
  state: LockoutState,
  nowMs: number = Date.now()
): number {
  if (!state.lockedUntil || nowMs >= state.lockedUntil) return 0;
  return Math.ceil((state.lockedUntil - nowMs) / 1000);
}

export interface AdminLockoutState {
  failedAttempts: number;
  lockedUntil: number | null;
  lastFailedAt: number | null;
  recentFailures: number[];
}

export function createEmptyAdminLockoutState(): AdminLockoutState {
  return {
    failedAttempts: 0,
    lockedUntil: null,
    lastFailedAt: null,
    recentFailures: [],
  };
}

export function evaluateAdminLoginFailure(
  current: AdminLockoutState,
  nowMs: number = Date.now()
): AdminLockoutState {
  if (current.lockedUntil && nowMs < current.lockedUntil) {
    return current;
  }
  const lockJustExpired = Boolean(current.lockedUntil && nowMs >= current.lockedUntil);
  const nextAttempts = lockJustExpired ? 1 : (current.failedAttempts || 0) + 1;
  const recentFailures = [...(current.recentFailures || []), nowMs].slice(-20);
  if (nextAttempts >= ADMIN_MAX_LOGIN_ATTEMPTS) {
    return {
      failedAttempts: nextAttempts,
      lockedUntil: nowMs + ADMIN_LOCKOUT_DURATION_MS,
      lastFailedAt: nowMs,
      recentFailures,
    };
  }
  return {
    failedAttempts: nextAttempts,
    lockedUntil: null,
    lastFailedAt: nowMs,
    recentFailures,
  };
}

export function mergeAdminLockoutStates(
  localState: AdminLockoutState,
  remoteState: AdminLockoutState | null | undefined,
  nowMs: number = Date.now()
): AdminLockoutState {
  const normalize = (s: AdminLockoutState | null | undefined): AdminLockoutState => {
    if (!s) return createEmptyAdminLockoutState();
    const expired = Boolean(s.lockedUntil && nowMs >= s.lockedUntil);
    return {
      failedAttempts: expired ? 0 : Math.max(0, Number(s.failedAttempts) || 0),
      lockedUntil: expired ? null : s.lockedUntil ?? null,
      lastFailedAt: s.lastFailedAt ?? null,
      recentFailures: Array.isArray(s.recentFailures) ? s.recentFailures.filter(Number.isFinite) : [],
    };
  };

  const a = normalize(localState);
  const b = normalize(remoteState);
  const lockedUntil = Math.max(a.lockedUntil ?? 0, b.lockedUntil ?? 0) || null;
  const failedAttempts = Math.max(a.failedAttempts, b.failedAttempts);
  const lastFailedAt = Math.max(a.lastFailedAt ?? 0, b.lastFailedAt ?? 0) || null;
  const recentFailures = Array.from(new Set([...a.recentFailures, ...b.recentFailures]))
    .sort((x, y) => x - y)
    .slice(-20);

  return {
    failedAttempts,
    lockedUntil,
    lastFailedAt,
    recentFailures,
  };
}

export function formatLockoutCountdown(remainingSeconds: number): string {
  const safe = Math.max(0, Math.floor(remainingSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function isAdminSessionExpired(
  lastActivityMs: number | null | undefined,
  nowMs: number = Date.now(),
  timeoutMs: number = ADMIN_INACTIVITY_TIMEOUT_MS
): boolean {
  if (!lastActivityMs || !Number.isFinite(lastActivityMs)) return true;
  return nowMs - lastActivityMs >= timeoutMs;
}

