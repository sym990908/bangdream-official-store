import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import { config } from './config';

// --- Password Hashing (scrypt + salt + timingSafeEqual) ---
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hashHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

// --- Lightweight HS256 JWT (zero-dep, timingSafeEqual) ---
export interface JwtPayload {
  sub: string;
  role: string;
  siteCode: string;
  iat: number;
  exp: number;
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  let str = input.replace(/-/g, '+').replace(/_/g, '/');
  while (str.length % 4) str += '=';
  return Buffer.from(str, 'base64').toString('utf8');
}

export function signJwt(data: { sub: string; role: string; siteCode: string }, expiresInSec = 86400 * 7): string {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({ ...data, iat: now, exp: now + expiresInSec })
  );
  const sig = crypto
    .createHmac('sha256', config.jwtSecret)
    .update(`${header}.${payload}`)
    .digest();
  return `${header}.${payload}.${base64UrlEncode(sig)}`;
}

export function verifyJwt(token: string): JwtPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, payload, sig] = parts;
    const expected = base64UrlEncode(
      crypto.createHmac('sha256', config.jwtSecret).update(`${header}.${payload}`).digest()
    );
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(base64UrlDecode(payload)) as JwtPayload;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

// --- HMAC-SHA256 Signatures (Payment & Game Server Webhooks) ---
export function signHmac(payload: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

export function verifyHmac(payload: string, signature: string, secret: string): boolean {
  if (!signature) return false;
  const expected = signHmac(payload, secret);
  const a = Buffer.from(signature, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// --- AES-256-GCM Encryption for CDK / Activation Codes ---
function getAesKey(): Buffer {
  return crypto.createHash('sha256').update(config.cdkEncryptionKey).digest();
}

export function encryptSecret(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getAesKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSecret(cipherText: string): string {
  const [ivHex, tagHex, dataHex] = cipherText.split(':');
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    getAesKey(),
    Buffer.from(ivHex, 'hex')
  );
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

// --- Data Masking Utilities (PRD 5.2 Log & PII Desensitization) ---
export function maskPhone(phone?: string | null): string {
  if (!phone) return '';
  if (phone.length < 7) return '***';
  return `${phone.slice(0, 3)}****${phone.slice(-4)}`;
}

export function maskEmail(email?: string | null): string {
  if (!email || !email.includes('@')) return '';
  const [local, domain] = email.split('@');
  const visible = local.length <= 2 ? local[0] : local.slice(0, 2);
  return `${visible}***@${domain}`;
}

export function maskRealName(name?: string | null): string {
  if (!name) return '';
  if (name.length <= 1) return '*';
  return `${name[0]}${'*'.repeat(name.length - 1)}`;
}

export function maskCdk(code: string): string {
  if (code.length <= 6) return '****';
  return `${code.slice(0, 4)}-****-${code.slice(-4)}`;
}

export function generateOrderNo(siteCode: string): string {
  const prefix = siteCode === 'cn' ? 'BDCN' : 'BDGL';
  const ts = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}${ts}${rand}`;
}

export function generateCode(prefix: string, segments = 3): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const parts = [prefix];
  for (let s = 0; s < segments; s++) {
    let seg = '';
    const bytes = crypto.randomBytes(4);
    for (let i = 0; i < 4; i++) {
      seg += chars[bytes[i] % chars.length];
    }
    parts.push(seg);
  }
  return parts.join('-');
}

// --- Behavioral Slider Captcha Engine (PRD 4.3 & 5.2 Anti-Bot) ---
interface CaptchaChallenge {
  token: string;
  targetX: number;
  targetY: number;
  expiresAt: number;
  used: boolean;
  verifiedToken?: string;
}

const captchaStore = new Map<string, CaptchaChallenge>();
const verifiedCaptchaPasses = new Map<string, number>();

export function createSliderCaptcha() {
  // Clean expired
  const now = Date.now();
  for (const [k, v] of captchaStore.entries()) {
    if (v.expiresAt < now) captchaStore.delete(k);
  }
  for (const [k, exp] of verifiedCaptchaPasses.entries()) {
    if (exp < now) verifiedCaptchaPasses.delete(k);
  }

  const token = crypto.randomBytes(16).toString('hex');
  const targetX = 80 + crypto.randomInt(0, 155); // 80..235 inside 300px wide track
  const targetY = 30 + crypto.randomInt(0, 50); // 30..80 inside 130px tall canvas
  captchaStore.set(token, {
    token,
    targetX,
    targetY,
    expiresAt: now + 5 * 60 * 1000,
    used: false,
  });

  // Render crisp SVG puzzle background with visual cutout at (targetX, targetY)
  const bgSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="130" viewBox="0 0 300 130">
    <defs>
      <linearGradient id="g1" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#0F172A"/>
        <stop offset="55%" stop-color="#1E3A8A"/>
        <stop offset="100%" stop-color="#0EA5E9"/>
      </linearGradient>
      <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse">
        <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="1"/>
      </pattern>
    </defs>
    <rect width="300" height="130" fill="url(#g1)"/>
    <rect width="300" height="130" fill="url(#grid)"/>
    <circle cx="55" cy="30" r="36" fill="rgba(56,189,248,0.22)"/>
    <circle cx="250" cy="105" r="44" fill="rgba(139,92,246,0.28)"/>
    <polygon points="145,12 185,68 115,96" fill="rgba(255,255,255,0.09)"/>
    <rect x="${targetX}" y="${targetY}" width="42" height="42" rx="8" fill="rgba(9,13,22,0.72)" stroke="#38BDF8" stroke-width="2" stroke-dasharray="4 2"/>
  </svg>`;

  return {
    token,
    targetY,
    width: 300,
    height: 130,
    pieceSize: 42,
    bgDataUrl: `data:image/svg+xml;base64,${Buffer.from(bgSvg).toString('base64')}`,
    // Expose hint ONLY when explicitly enabled for local automated QA
    ...(process.env.AGLAIA_QA_CAPTCHA_HINT === '1' ? { qaTargetX: targetX } : {}),
  };
}

export function verifySliderCaptcha(token: string, offsetX: number, durationMs: number) {
  const challenge = captchaStore.get(token);
  if (!challenge || challenge.used || challenge.expiresAt < Date.now()) {
    return { valid: false, error: 'CAPTCHA_EXPIRED_OR_INVALID' };
  }
  challenge.used = true;
  const delta = Math.abs(offsetX - challenge.targetX);
  if (delta > 9) {
    return { valid: false, error: 'CAPTCHA_POSITION_MISMATCH' };
  }
  if (durationMs < 120 || durationMs > 60000) {
    return { valid: false, error: 'CAPTCHA_BEHAVIOR_SUSPICIOUS' };
  }
  const passToken = `cap_${crypto.randomBytes(18).toString('hex')}`;
  verifiedCaptchaPasses.set(passToken, Date.now() + 10 * 60 * 1000);
  return { valid: true, passToken };
}

export function consumeCaptchaPass(passToken?: string | null): boolean {
  if (!passToken) return false;
  const exp = verifiedCaptchaPasses.get(passToken);
  if (!exp || exp < Date.now()) return false;
  verifiedCaptchaPasses.delete(passToken);
  return true;
}

// --- Sliding-Window Rate Limiter (PRD 5.2 Anti-Scraping & Anti-Brute-Force) ---
const rateBuckets = new Map<string, number[]>();

export function rateLimit(opts: { windowMs: number; max: number; keyPrefix: string }) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = getClientIp(req);
    const key = `${opts.keyPrefix}:${ip}`;
    const now = Date.now();
    const cutoff = now - opts.windowMs;
    const entries = (rateBuckets.get(key) || []).filter((t) => t > cutoff);
    if (entries.length >= opts.max) {
      res.setHeader('X-RateLimit-Limit', String(opts.max));
      res.setHeader('X-RateLimit-Remaining', '0');
      res.status(429).json({
        error: 'TOO_MANY_REQUESTS',
        message: '请求过于频繁，触发安全限流，请稍后再试 / Rate limit exceeded.',
      });
      return;
    }
    entries.push(now);
    rateBuckets.set(key, entries);
    res.setHeader('X-RateLimit-Limit', String(opts.max));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, opts.max - entries.length)));
    next();
  };
}

export function getClientIp(req: Request): string {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || req.ip || '127.0.0.1';
}
