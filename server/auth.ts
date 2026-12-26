import crypto from 'crypto';

const AUTH_SECRET = (() => {
  if (process.env.SESSION_SECRET) {
    return process.env.SESSION_SECRET;
  }
  // In production a secret is mandatory; never fall back to a value derived
  // from the folder path, which is guessable.
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'Variabel lingkungan SESSION_SECRET wajib diisi saat mode production.'
    );
  }
  return crypto
    .createHash('sha256')
    .update(`sapahadir-dev-${process.cwd()}`)
    .digest('hex');
})();

const ACCESS_TTL_SECONDS = 15 * 60; // 15 minutes
const REFRESH_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days
const PHOTO_TTL_SECONDS = 5 * 60; // 5 minutes

export const REFRESH_COOKIE_NAME = 'hadiri_rt';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function b64url(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function unb64url(input: string): string {
  const pad = '='.repeat((4 - (input.length % 4)) % 4);
  return Buffer.from(
    input.replace(/-/g, '+').replace(/_/g, '/') + pad,
    'base64'
  ).toString('utf8');
}

function signToken(payload: Record<string, unknown>): string {
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify(payload));
  const sig = crypto
    .createHmac('sha256', AUTH_SECRET)
    .update(`${header}.${body}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${header}.${body}.${sig}`;
}

function verifyToken<T extends Record<string, unknown>>(token: string): T | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expected = crypto
      .createHmac('sha256', AUTH_SECRET)
      .update(`${header}.${body}`)
      .digest('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const payload = JSON.parse(unb64url(body)) as T & { exp?: number };
    if (typeof payload.exp === 'number' && payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function createAccessToken(userId: string, role: string): string {
  const now = Math.floor(Date.now() / 1000);
  return signToken({ sub: userId, role, type: 'access', iat: now, exp: now + ACCESS_TTL_SECONDS });
}

export function verifyAccessToken(token: string): { userId: string; role: string } | null {
  const payload = verifyToken<{ sub: string; role: string; type: string }>(token);
  if (!payload || payload.type !== 'access' || !payload.sub) return null;
  return { userId: payload.sub, role: payload.role };
}

export function createRefreshToken(userId: string): { token: string; tokenId: string; expiresAt: string } {
  const tokenId = crypto.randomUUID();
  const now = Math.floor(Date.now() / 1000);
  const exp = now + REFRESH_TTL_SECONDS;
  const token = signToken({ sub: userId, jti: tokenId, type: 'refresh', iat: now, exp });
  return { token, tokenId, expiresAt: new Date(exp * 1000).toISOString() };
}

export function verifyRefreshToken(token: string): { userId: string; tokenId: string } | null {
  const payload = verifyToken<{ sub: string; jti: string; type: string }>(token);
  if (!payload || payload.type !== 'refresh' || !payload.sub || !payload.jti) return null;
  return { userId: payload.sub, tokenId: payload.jti };
}

export function createPhotoAccessToken(filename: string): string {
  const now = Math.floor(Date.now() / 1000);
  return signToken({ file: filename, type: 'photo', iat: now, exp: now + PHOTO_TTL_SECONDS });
}

export function verifyPhotoAccessToken(token: string): string | null {
  const payload = verifyToken<{ file: string; type: string }>(token);
  if (!payload || payload.type !== 'photo' || !payload.file) return null;
  return payload.file;
}

export function createResetToken(): string {
  return crypto.randomBytes(24).toString('hex');
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}
