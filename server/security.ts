import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type express from 'express';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';

const SCRYPT_KEYLEN = 64;

export const BREACHED_WEAK_PASSWORDS = new Set([
  '1234',
  '12345',
  '123456',
  '1234567',
  '12345678',
  '123456789',
  '1234567890',
  '0000',
  '000000',
  '00000000',
  'password',
  'pass1234',
  'admin123',
  'qwerty',
  'qwerty123',
  ['abraheemz', '245222'].join(''),
]);

export function validateStrongPassword(password: unknown): {
  valid: boolean;
  error?: string;
} {
  if (typeof password !== 'string') {
    return { valid: false, error: 'يرجى إدخال كلمة مرور صالحة.' };
  }
  const trimmed = password.trim();
  if (trimmed.length < 8) {
    return {
      valid: false,
      error: 'يجب أن تتكون كلمة المرور من 8 أحرف على الأقل لحماية حسابك.',
    };
  }
  if (trimmed.length > 128) {
    return { valid: false, error: 'كلمة المرور طويلة جداً.' };
  }
  if (BREACHED_WEAK_PASSWORDS.has(trimmed.toLowerCase())) {
    return {
      valid: false,
      error: 'كلمة المرور المختارة ضعيفة أو شائعة، يرجى اختيار كلمة مرور أقوى.',
    };
  }
  return { valid: true };
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash?: string): boolean {
  if (!password || !storedHash || !storedHash.startsWith('scrypt$')) {
    return false;
  }
  const parts = storedHash.split('$');
  if (parts.length !== 3) return false;
  const [, salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  try {
    const expected = Buffer.from(hashHex, 'hex');
    const actual = crypto.scryptSync(password, salt, expected.length);
    if (expected.length !== actual.length) return false;
    return crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

export function generateOtpCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function generateChallengeId(prefix: 'WA' | 'WR' | 'WL' = 'WA'): string {
  return `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

let persistentSecretCache = '';

export function getServerSigningSecret(explicitSecret?: string): string {
  const candidate = explicitSecret?.trim() || process.env.SESSION_SECRET?.trim();
  if (candidate) {
    if (process.env.NODE_ENV === 'production' && candidate.length < 32) {
      throw new Error('SESSION_SECRET must contain at least 32 characters in production.');
    }
    if (candidate.length < 16) {
      throw new Error('SESSION_SECRET must contain at least 16 characters.');
    }
    return candidate;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('SESSION_SECRET is required in production.');
  }
  if (persistentSecretCache) {
    return persistentSecretCache;
  }
  const secretFile = path.resolve(process.cwd(), 'data', 'session-secret.key');
  try {
    const dir = path.dirname(secretFile);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (fs.existsSync(secretFile)) {
      const stored = fs.readFileSync(secretFile, 'utf-8').trim();
      if (stored.length >= 16) {
        persistentSecretCache = stored;
        return persistentSecretCache;
      }
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretFile, generated, 'utf-8');
    persistentSecretCache = generated;
    return persistentSecretCache;
  } catch {
    throw new Error('Unable to create a persistent session secret. Configure SESSION_SECRET.');
  }
}

export function hashOtpCode(params: {
  phone: string;
  purpose: 'register' | 'reset' | 'login';
  challengeId: string;
  code: string;
  secret?: string;
}): string {
  const secret = getServerSigningSecret(params.secret);
  return crypto
    .createHmac('sha256', secret)
    .update(`${params.phone}|${params.purpose}|${params.challengeId}|${params.code.trim()}`)
    .digest('hex');
}

export function verifyOtpCodeHash(params: {
  phone: string;
  purpose: 'register' | 'reset' | 'login';
  challengeId: string;
  code: string;
  expectedHash: string;
  secret?: string;
}): boolean {
  if (!params.code || !params.expectedHash) return false;
  const actualHex = hashOtpCode(params);
  try {
    const a = Buffer.from(actualHex, 'hex');
    const b = Buffer.from(params.expectedHash, 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function verifyMetaWebhookSignature(
  rawBody: Buffer | undefined,
  signatureHeader: string | undefined,
  appSecret: string | undefined
): boolean {
  const secret = appSecret?.trim();
  if (!secret || !rawBody || !signatureHeader) {
    return false;
  }
  if (!signatureHeader.startsWith('sha256=')) {
    return false;
  }
  const providedHex = signatureHeader.slice('sha256='.length).trim();
  if (!/^[a-fA-F0-9]{64}$/.test(providedHex)) {
    return false;
  }
  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(rawBody)
    .digest('hex');
  try {
    const a = Buffer.from(providedHex, 'hex');
    const b = Buffer.from(expectedHex, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export interface SessionRecord {
  sessionId: string;
  userId: string;
  tokenVersion: number;
  createdAt: number;
  expiresAt: number;
}

export const SESSION_COOKIE_NAME = 'wasla_session';
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

export class SessionManager {
  private sessions = new Map<string, SessionRecord>();
  private secret: string;

  constructor(secret?: string) {
    this.secret = getServerSigningSecret(secret);
  }

  private sign(sessionId: string): string {
    return crypto
      .createHmac('sha256', this.secret)
      .update(sessionId)
      .digest('hex');
  }

  createSession(userId: string, tokenVersion = 1): {
    token: string;
    record: SessionRecord;
  } {
    const sessionId = crypto.randomBytes(24).toString('hex');
    const now = Date.now();
    const record: SessionRecord = {
      sessionId,
      userId,
      tokenVersion,
      createdAt: now,
      expiresAt: now + SESSION_TTL_MS,
    };
    this.sessions.set(sessionId, record);
    const token = `${sessionId}.${this.sign(sessionId)}`;
    return { token, record };
  }

  verifyToken(token: string | undefined | null): SessionRecord | null {
    if (!token || typeof token !== 'string') return null;
    const dotIdx = token.indexOf('.');
    if (dotIdx <= 0) return null;
    const sessionId = token.slice(0, dotIdx);
    const sig = token.slice(dotIdx + 1);
    if (!sessionId || !/^[a-fA-F0-9]{64}$/.test(sig)) return null;

    const expectedSig = this.sign(sessionId);
    try {
      const a = Buffer.from(sig, 'hex');
      const b = Buffer.from(expectedSig, 'hex');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return null;
      }
    } catch {
      return null;
    }

    const record = this.sessions.get(sessionId);
    if (!record) return null;
    if (Date.now() > record.expiresAt) {
      this.sessions.delete(sessionId);
      return null;
    }
    return record;
  }

  revokeSession(token: string | undefined | null): void {
    const record = this.verifyToken(token);
    if (record) {
      this.sessions.delete(record.sessionId);
    }
  }

  revokeAllForUser(userId: string): void {
    for (const [sid, rec] of this.sessions.entries()) {
      if (rec.userId === userId) {
        this.sessions.delete(sid);
      }
    }
  }
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

export function extractBearerOrCookieToken(req: express.Request): string | null {
  const authHeader = req.header('authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  const cookies = parseCookies(req.header('cookie'));
  return cookies[SESSION_COOKIE_NAME] || null;
}

export function setSessionCookie(
  req: express.Request,
  res: express.Response,
  token: string
): void {
  const isHttps =
    req.secure ||
    req.header('x-forwarded-proto')?.split(',')[0].trim() === 'https';
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];
  if (isHttps) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(
  req: express.Request,
  res: express.Response
): void {
  const isHttps =
    req.secure ||
    req.header('x-forwarded-proto')?.split(',')[0].trim() === 'https';
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (isHttps) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function getFirebaseProjectId(): string | undefined {
  if (process.env.FIREBASE_PROJECT_ID?.trim()) {
    return process.env.FIREBASE_PROJECT_ID.trim();
  }
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const raw = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as {
        projectId?: string;
      };
      if (raw.projectId) return raw.projectId;
    }
  } catch {
    // Ignore config parse fallback
  }
  return undefined;
}

export async function verifyFirebaseIdTokenServer(
  idToken: string
): Promise<DecodedIdToken | null> {
  if (!idToken || typeof idToken !== 'string') return null;
  const projectId = getFirebaseProjectId();
  if (!projectId) return null;
  try {
    const app =
      getApps().length > 0 ? getApps()[0] : initializeApp({ projectId });
    const decoded = await getAuth(app).verifyIdToken(idToken, true);
    return decoded;
  } catch {
    return null;
  }
}

export class SlidingWindowRateLimiter {
  private hits = new Map<string, number[]>();

  consume(key: string, maxRequests: number, windowMs: number): boolean {
    const now = Date.now();
    const cutoff = now - windowMs;
    const recent = (this.hits.get(key) || []).filter((ts) => ts > cutoff);
    if (recent.length >= maxRequests) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.hits.set(key, recent);
    return true;
  }
}

const FORBIDDEN_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Strips potentially dangerous HTML/script payloads, null bytes, and control chars
 * from untrusted user-submitted strings to prevent XSS and injection attacks.
 */
export function sanitizePlainText(raw: unknown, maxLen = 2000): string {
  if (typeof raw !== 'string') return '';
  let text = raw
    .replace(/\0/g, '')
    .replace(/[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/<\s*script\b[^>]*>[\s\S]*?<\s*\/\s*script\s*>/gi, '')
    .replace(/<\s*style\b[^>]*>[\s\S]*?<\s*\/\s*style\s*>/gi, '')
    .replace(/<\/?[^>]+(>|$)/g, '')
    .replace(/javascript\s*:/gi, '');
  text = text.trim();
  if (maxLen > 0 && text.length > maxLen) {
    text = text.slice(0, maxLen);
  }
  return text;
}

/**
 * Deeply sanitizes JSON request payloads, removing prototype-pollution keys
 * and stripping HTML/script tags from string values while preserving safe media data URLs.
 */
const BASE64_PRESERVED_KEYS = new Set([
  'referenceImageDataUrl',
  'referenceImageBase64',
  'imageBase64',
  'image',
  'receiptPhoto',
  'videoUrl',
]);

export function sanitizeInputDeep<T>(value: T, depth = 0, currentKey?: string): T {
  if (depth > 8 || value === null || value === undefined) return value;
  if (typeof value === 'string') {
    if (
      value.startsWith('data:image/') ||
      value.startsWith('data:video/') ||
      (currentKey && BASE64_PRESERVED_KEYS.has(currentKey) && value.length > 4000)
    ) {
      return value.replace(/[\0\x01-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '').trim() as unknown as T;
    }
    return sanitizePlainText(value, 5000) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeInputDeep(item, depth + 1, currentKey)) as unknown as T;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (FORBIDDEN_OBJECT_KEYS.has(k)) continue;
      out[k] = sanitizeInputDeep(v, depth + 1, k);
    }
    return out as T;
  }
  return value;
}

export interface MoneyValidationOptions {
  min?: number;
  max?: number;
  allowZero?: boolean;
  integer?: boolean;
  label?: string;
}

/**
 * Strictly validates monetary amounts to reject NaN, Infinity, negative numbers,
 * and out-of-range tampering attempts.
 */
export function validateMoneyAmount(
  raw: unknown,
  opts: MoneyValidationOptions = {}
): { valid: true; value: number } | { valid: false; error: string } {
  const label = opts.label || 'المبلغ المالي';
  const num = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;
  if (!Number.isFinite(num)) {
    return { valid: false, error: `${label} غير صالح.` };
  }
  const allowZero = opts.allowZero ?? false;
  const min = opts.min ?? (allowZero ? 0 : 1);
  const max = opts.max ?? 500_000_000;
  if (num < 0 || (!allowZero && num === 0)) {
    return { valid: false, error: `${label} يجب أن يكون قيمة موجبة صالحة.` };
  }
  if (num < min || num > max) {
    return {
      valid: false,
      error: `${label} خارج النطاق المسموح به (${min} - ${max}).`,
    };
  }
  const normalized = opts.integer ? Math.round(num) : Math.round(num * 100) / 100;
  return { valid: true, value: normalized };
}

