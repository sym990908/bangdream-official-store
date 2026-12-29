import { Router, type Request, type Response, type NextFunction } from 'express';
import { getDb } from './db';
import { config } from './config';
import { getClientIp, verifyJwt } from './security';
import type { SiteCode } from '../../shared/types';

export function createAsyncRouter() {
  const router = Router();
  const methods = ['get', 'post', 'put', 'patch', 'delete'] as const;
  for (const m of methods) {
    const orig = (router as any)[m].bind(router);
    (router as any)[m] = (path: any, ...handlers: any[]) => {
      const wrapped = handlers.map((h) =>
        typeof h === 'function' && h.length < 4
          ? (req: Request, res: Response, next: NextFunction) => {
              Promise.resolve(h(req, res, next)).catch(next);
            }
          : h
      );
      return orig(path, ...wrapped);
    };
  }
  return router;
}

export interface AuthUser {
  id: string;
  email: string | null;
  phone: string | null;
  nickname: string;
  siteCode: SiteCode;
  role: string;
  rbacRoleId: string | null;
  permissions: string[];
  status: string;
  realNameVerified: boolean;
  realNameMasked: string;
  ageGroup: string;
  monthlyVirtualSpendCny: number;
  gdprConsent: Record<string, boolean>;
}

declare global {
  namespace Express {
    interface Request {
      siteCode: SiteCode;
      user?: AuthUser;
      clientIp: string;
    }
  }
}

export function siteResolver(req: Request, _res: Response, next: NextFunction) {
  req.clientIp = getClientIp(req);
  const headerSite = (req.headers['x-site-code'] as string | undefined)?.toLowerCase();
  const querySite = (req.query.site as string | undefined)?.toLowerCase();
  const host = (req.headers.host || '').toLowerCase();

  if (headerSite === 'cn' || headerSite === 'global') {
    req.siteCode = headerSite;
  } else if (querySite === 'cn' || querySite === 'global') {
    req.siteCode = querySite;
  } else if (host.includes(config.globalSiteHost) || host.startsWith('global.')) {
    req.siteCode = 'global';
  } else {
    req.siteCode = 'cn';
  }
  next();
}

async function loadUserFromToken(token: string): Promise<AuthUser | null> {
  const payload = verifyJwt(token);
  if (!payload) return null;
  const db = getDb();
  const row = (await db
    .prepare(
      `SELECT u.*, r.permissions_json
       FROM users u
       LEFT JOIN rbac_roles r ON u.rbac_role_id = r.id
       WHERE u.id = ?`
    )
    .get(payload.sub)) as Record<string, any> | undefined;

  if (!row) return null;
  let permissions: string[] = [];
  if (row.permissions_json) {
    try {
      permissions = JSON.parse(row.permissions_json);
    } catch {
      permissions = [];
    }
  } else if (row.role === 'ADMIN') {
    permissions = ['*'];
  }

  let gdprConsent: Record<string, boolean> = {};
  try {
    gdprConsent = JSON.parse(row.gdpr_consent_json || '{}');
  } catch {
    gdprConsent = {};
  }

  return {
    id: row.id,
    email: row.email,
    phone: row.phone,
    nickname: row.nickname,
    siteCode: (row.site_code === 'global' ? 'global' : 'cn') as SiteCode,
    role: row.role,
    rbacRoleId: row.rbac_role_id,
    permissions,
    status: row.status,
    realNameVerified: Boolean(row.real_name_verified),
    realNameMasked: row.real_name_masked || '',
    ageGroup: row.age_group || 'UNKNOWN',
    monthlyVirtualSpendCny: Number(row.monthly_virtual_spend_cny || 0),
    gdprConsent,
  };
}

export function authOptional(req: Request, _res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  let token = '';
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else if (req.cookies?.bd_store_token) {
    token = req.cookies.bd_store_token;
  }
  if (!token) {
    next();
    return;
  }
  loadUserFromToken(token)
    .then((user) => {
      if (user && user.status === 'ACTIVE') {
        req.user = user;
      }
      next();
    })
    .catch(next);
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.user) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: '请先登录账号 / Please sign in first.' });
    return;
  }
  if (req.user.status !== 'ACTIVE') {
    res.status(403).json({ error: 'ACCOUNT_BANNED', message: '账号已被风控冻结，请联系客服。' });
    return;
  }
  next();
}

export function requireStaff(req: Request, res: Response, next: NextFunction) {
  if (!req.user) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: '请先登录后台管理员账号。' });
    return;
  }
  if (req.user.role === 'CUSTOMER') {
    res.status(403).json({ error: 'FORBIDDEN', message: '无权访问运营管理后台。' });
    return;
  }
  next();
}

export function requirePermission(permission: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user || req.user.role === 'CUSTOMER') {
      res.status(403).json({ error: 'FORBIDDEN', message: '无权执行此后台操作。' });
      return;
    }
    if (req.user.permissions.includes('*') || req.user.permissions.includes(permission)) {
      next();
      return;
    }
    res.status(403).json({
      error: 'MISSING_PERMISSION',
      message: `当前角色 [${req.user.role}] 缺少权限 [${permission}]`,
    });
  };
}
