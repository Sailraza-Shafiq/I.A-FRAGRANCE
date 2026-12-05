import crypto from 'node:crypto';
import {
  getStoredAdminPasswordHash,
  saveStoredAdminPasswordHashIfUnclaimed,
} from './supabaseAdmin.ts';

const TOKEN_TTL_SECONDS = 8 * 60 * 60; // 8 hours
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 12;

let ephemeralSigningSecret: Buffer | null = null;
let memoryClaimedHash: string | null = null;

interface AttemptRecord {
  count: number;
  resetAt: number;
}

const loginAttempts = new Map<string, AttemptRecord>();

function cleanSecretValue(raw: string | undefined): string {
  if (!raw) return '';
  let val = raw.trim();
  if (
    (val.startsWith('"') && val.endsWith('"')) ||
    (val.startsWith("'") && val.endsWith("'"))
  ) {
    val = val.slice(1, -1).trim();
  }
  if (/^MY_[A-Z0-9_]+$/.test(val)) {
    return '';
  }
  return val;
}

function getSigningSecret(): Buffer {
  const configured = cleanSecretValue(
    process.env.ADMIN_SESSION_SECRET || process.env.SESSION_SECRET
  );
  if (configured) {
    return crypto.createHash('sha256').update(configured).digest();
  }

  // Derive a consistent server-only HMAC key across stateless Netlify Functions
  // from existing server secrets when ADMIN_SESSION_SECRET is not explicitly set.
  const serviceKey = cleanSecretValue(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const adminPass = cleanSecretValue(process.env.ADMIN_PASSWORD);
  const seedMaterial = [serviceKey, adminPass].filter(Boolean).join('|');
  if (seedMaterial) {
    return crypto
      .createHmac('sha256', seedMaterial)
      .update('ia-fragrance-admin-session-v1')
      .digest();
  }

  if (!ephemeralSigningSecret) {
    ephemeralSigningSecret = crypto.randomBytes(32);
  }
  return ephemeralSigningSecret;
}

function constantTimeCompareStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function hashPasswordWithScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyScryptPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    const actualBuf = crypto.scryptSync(password, salt, expectedBuf.length);
    if (actualBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(actualBuf, expectedBuf);
  } catch {
    return false;
  }
}

export interface AdminTokenPayload {
  sub: 'admin';
  mode: 'env' | 'claimed';
  iat: number;
  exp: number;
  jti: string;
}

export function issueAdminToken(mode: 'env' | 'claimed'): {
  token: string;
  expiresAt: string;
} {
  const nowSec = Math.floor(Date.now() / 1000);
  const expSec = nowSec + TOKEN_TTL_SECONDS;
  const payload: AdminTokenPayload = {
    sub: 'admin',
    mode,
    iat: nowSec,
    exp: expSec,
    jti: crypto.randomUUID(),
  };

  const payloadEncoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payloadEncoded)
    .digest('base64url');

  return {
    token: `iaadmin.${payloadEncoded}.${signature}`,
    expiresAt: new Date(expSec * 1000).toISOString(),
  };
}

export function verifyAdminBearerHeader(authHeader: string | null | undefined): AdminTokenPayload | null {
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const token = match[1].trim();
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'iaadmin') return null;

  const [, payloadEncoded, sigEncoded] = parts;
  if (!payloadEncoded || !sigEncoded) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payloadEncoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sigEncoded);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(payloadEncoded, 'base64url').toString('utf8')
    ) as AdminTokenPayload;
    const nowSec = Math.floor(Date.now() / 1000);
    if (decoded.sub !== 'admin' || typeof decoded.exp !== 'number' || decoded.exp <= nowSec) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function checkLoginRateLimit(clientIp: string): {allowed: boolean; retryAfterSec?: number} {
  const key = clientIp || 'unknown';
  const now = Date.now();
  const existing = loginAttempts.get(key);
  if (!existing || existing.resetAt <= now) {
    return {allowed: true};
  }
  if (existing.count >= MAX_LOGIN_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }
  return {allowed: true};
}

export function recordFailedLoginAttempt(clientIp: string): void {
  const key = clientIp || 'unknown';
  const now = Date.now();
  const existing = loginAttempts.get(key);
  if (!existing || existing.resetAt <= now) {
    loginAttempts.set(key, {count: 1, resetAt: now + LOGIN_WINDOW_MS});
    return;
  }
  existing.count += 1;
}

export function clearFailedLoginAttempts(clientIp: string): void {
  loginAttempts.delete(clientIp || 'unknown');
}

export type AdminAuthMode = 'env' | 'claimed' | 'setup_required';

export async function getAdminAuthState(authHeader?: string | null): Promise<{
  configured: boolean;
  mode: AdminAuthMode;
  authenticated: boolean;
  expiresAt?: string;
}> {
  const envPassword = cleanSecretValue(process.env.ADMIN_PASSWORD);
  const session = verifyAdminBearerHeader(authHeader);

  if (envPassword) {
    const validForEnv = Boolean(session && session.mode === 'env');
    return {
      configured: true,
      mode: 'env',
      authenticated: validForEnv,
      expiresAt: validForEnv && session ? new Date(session.exp * 1000).toISOString() : undefined,
    };
  }

  const dbHash = await getStoredAdminPasswordHash();
  const effectiveHash = dbHash || memoryClaimedHash;
  if (effectiveHash) {
    const validSession = Boolean(session);
    return {
      configured: true,
      mode: 'claimed',
      authenticated: validSession,
      expiresAt: validSession && session ? new Date(session.exp * 1000).toISOString() : undefined,
    };
  }

  return {
    configured: false,
    mode: 'setup_required',
    authenticated: false,
  };
}

export async function setupInitialAdminPassword(password: string): Promise<{
  token: string;
  expiresAt: string;
  mode: 'claimed';
}> {
  const envPassword = cleanSecretValue(process.env.ADMIN_PASSWORD);
  if (envPassword) {
    throw new Error('Admin password is already configured via server environment variables.');
  }

  const existingDbHash = await getStoredAdminPasswordHash();
  if (existingDbHash || memoryClaimedHash) {
    throw new Error('Admin password has already been claimed. Please sign in.');
  }

  const trimmed = password.trim();
  if (trimmed.length < 8 || trimmed.length > 128) {
    throw new Error('Please choose an admin password between 8 and 128 characters.');
  }

  const passwordHash = hashPasswordWithScrypt(trimmed);
  const persisted = await saveStoredAdminPasswordHashIfUnclaimed(passwordHash);
  if (persisted === 'already_claimed') {
    throw new Error('Admin password has already been claimed. Please sign in.');
  }
  if (persisted === 'memory_only') {
    memoryClaimedHash = passwordHash;
  }

  const issued = issueAdminToken('claimed');
  return {
    token: issued.token,
    expiresAt: issued.expiresAt,
    mode: 'claimed',
  };
}

export async function authenticateAdminPassword(password: string): Promise<{
  ok: boolean;
  mode: AdminAuthMode;
  token?: string;
  expiresAt?: string;
  error?: string;
}> {
  const envPassword = cleanSecretValue(process.env.ADMIN_PASSWORD);
  if (envPassword) {
    if (!password || !constantTimeCompareStrings(password, envPassword)) {
      return {
        ok: false,
        mode: 'env',
        error: 'Invalid admin password.',
      };
    }
    const issued = issueAdminToken('env');
    return {
      ok: true,
      mode: 'env',
      token: issued.token,
      expiresAt: issued.expiresAt,
    };
  }

  const dbHash = await getStoredAdminPasswordHash();
  const effectiveHash = dbHash || memoryClaimedHash;
  if (!effectiveHash) {
    return {
      ok: false,
      mode: 'setup_required',
      error: 'Admin password has not been set up yet.',
    };
  }

  if (!password || !verifyScryptPassword(password.trim(), effectiveHash)) {
    return {
      ok: false,
      mode: 'claimed',
      error: 'Invalid admin password.',
    };
  }

  const issued = issueAdminToken('claimed');
  return {
    ok: true,
    mode: 'claimed',
    token: issued.token,
    expiresAt: issued.expiresAt,
  };
}
