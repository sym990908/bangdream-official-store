import crypto from 'crypto';
import { getDb, writeAuditLog, writeNotificationLog } from '../db';
import {
  consumeCaptchaPass,
  createSliderCaptcha,
  hashPassword,
  maskEmail,
  maskPhone,
  maskRealName,
  rateLimit,
  signJwt,
  verifyPassword,
  verifySliderCaptcha,
} from '../security';
import { createAsyncRouter, requireAuth } from '../middleware';

const router = createAsyncRouter();

// --- Security: Behavioral Slider Captcha ---
router.get('/security/captcha', rateLimit({ windowMs: 60000, max: 60, keyPrefix: 'captcha' }), (_req, res) => {
  res.json(createSliderCaptcha());
});

router.post('/security/captcha/verify', rateLimit({ windowMs: 60000, max: 60, keyPrefix: 'captcha_v' }), (req, res) => {
  const { token, offsetX, durationMs } = req.body || {};
  const result = verifySliderCaptcha(String(token || ''), Number(offsetX || 0), Number(durationMs || 500));
  if (!result.valid) {
    res.status(400).json(result);
    return;
  }
  res.json(result);
});

// --- Send SMS / Email OTP ---
router.post('/auth/otp/send', rateLimit({ windowMs: 60000, max: 12, keyPrefix: 'otp' }), async (req, res) => {
  const { target, purpose = 'LOGIN' } = req.body || {};
  const clean = String(target || '').trim();
  if (!clean) {
    res.status(400).json({ error: 'INVALID_TARGET', message: '请输入手机号或邮箱' });
    return;
  }
  const channel = clean.includes('@') ? 'EMAIL' : 'SMS';
  const code = String(crypto.randomInt(100000, 999999));
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

  const db = getDb();
  await db
    .prepare(`INSERT INTO otp_codes (target, channel, code, purpose, expires_at) VALUES (?, ?, ?, ?, ?)`)
    .run(clean, channel, code, purpose, expiresAt);

  await writeNotificationLog({
    channel,
    recipientMasked: channel === 'EMAIL' ? maskEmail(clean) : maskPhone(clean),
    template: `OTP_${purpose}`,
    contentPreview: `您的 BanG Dream! 官方商城验证码为 ${code}（5分钟内有效）`,
  });

  res.json({
    ok: true,
    channel,
    message: `验证码已发送至 ${channel === 'EMAIL' ? maskEmail(clean) : maskPhone(clean)}`,
    sandboxCode: code,
  });
});

function setAuthCookie(res: any, token: string) {
  res.cookie('bd_store_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 7 * 86400 * 1000,
  });
}

async function serializeUser(row: any) {
  const db = getDb();
  let permissions: string[] = [];
  if (row.rbac_role_id) {
    const r = (await db.prepare('SELECT permissions_json FROM rbac_roles WHERE id = ?').get(row.rbac_role_id)) as any;
    if (r) permissions = JSON.parse(r.permissions_json);
  } else if (row.role === 'ADMIN') {
    permissions = ['*'];
  }
  return {
    id: row.id,
    email: row.email,
    emailMasked: maskEmail(row.email),
    phone: row.phone,
    phoneMasked: maskPhone(row.phone),
    nickname: row.nickname,
    siteCode: row.site_code,
    role: row.role,
    permissions,
    status: row.status,
    realNameVerified: Boolean(row.real_name_verified),
    realNameMasked: row.real_name_masked || '',
    ageGroup: row.age_group || 'UNKNOWN',
    monthlyVirtualSpendCny: Number(row.monthly_virtual_spend_cny || 0),
    gdprConsent: JSON.parse(row.gdpr_consent_json || '{}'),
    createdAt: row.created_at,
  };
}

// --- Register (Phone or Email + Password or OTP) ---
router.post('/auth/register', rateLimit({ windowMs: 60000, max: 15, keyPrefix: 'register' }), async (req, res) => {
  const { account, password, nickname, otpCode, captchaPassToken } = req.body || {};
  const cleanAccount = String(account || '').trim();
  if (!cleanAccount) {
    res.status(400).json({ error: 'ACCOUNT_REQUIRED', message: '请输入手机号或邮箱' });
    return;
  }
  if (captchaPassToken && !consumeCaptchaPass(captchaPassToken)) {
    res.status(400).json({ error: 'INVALID_CAPTCHA', message: '安全滑块校验已过期，请重新验证' });
    return;
  }

  const db = getDb();
  const isEmail = cleanAccount.includes('@');
  const existing = await db
    .prepare(isEmail ? 'SELECT id FROM users WHERE email = ?' : 'SELECT id FROM users WHERE phone = ?')
    .get(cleanAccount);
  if (existing) {
    res.status(409).json({ error: 'ACCOUNT_EXISTS', message: '该手机号或邮箱已被注册' });
    return;
  }

  if (otpCode) {
    const otpRow = (await db
      .prepare(
        `SELECT * FROM otp_codes WHERE target = ? AND code = ? AND used = 0 AND expires_at > ? ORDER BY id DESC LIMIT 1`
      )
      .get(cleanAccount, String(otpCode), new Date().toISOString())) as any;
    if (!otpRow) {
      res.status(400).json({ error: 'INVALID_OTP', message: '验证码错误或已过期' });
      return;
    }
    await db.prepare('UPDATE otp_codes SET used = 1 WHERE id = ?').run(otpRow.id);
  } else if (!password || String(password).length < 6) {
    res.status(400).json({ error: 'WEAK_PASSWORD', message: '密码长度至少为 6 位' });
    return;
  }

  const userId = `usr_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const finalNick = String(nickname || '').trim() || `邦邦工作人员_${userId.slice(-4).toUpperCase()}`;
  const passHash = hashPassword(password || crypto.randomBytes(12).toString('hex'));

  await db
    .prepare(`
      INSERT INTO users (id, email, phone, password_hash, nickname, site_code, role, status, gdpr_consent_json)
      VALUES (?, ?, ?, ?, ?, ?, 'CUSTOMER', 'ACTIVE', ?)
    `)
    .run(
      userId,
      isEmail ? cleanAccount : null,
      isEmail ? null : cleanAccount,
      passHash,
      finalNick,
      req.siteCode,
      JSON.stringify({ essential: true, analytics: false, marketing: false })
    );

  const welcomeCouponId = req.siteCode === 'cn' ? 'cpn_cn_20' : 'cpn_gl_5';
  const cpnExists = await db.prepare('SELECT id FROM coupons WHERE id = ?').get(welcomeCouponId);
  if (cpnExists) {
    await db
      .prepare(`INSERT INTO user_coupons (id, user_id, coupon_id, status) VALUES (?, ?, ?, 'UNUSED')`)
      .run(`uc_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`, userId, welcomeCouponId);
  }

  const userRow = (await db.prepare('SELECT * FROM users WHERE id = ?').get(userId)) as any;
  const token = signJwt({ sub: userId, role: userRow.role, siteCode: userRow.site_code });
  setAuthCookie(res, token);
  res.status(201).json({ token, user: await serializeUser(userRow) });
});

// --- Login (Password OR OTP) ---
router.post('/auth/login', rateLimit({ windowMs: 60000, max: 30, keyPrefix: 'login' }), async (req, res) => {
  const { account, password, otpCode } = req.body || {};
  const cleanAccount = String(account || '').trim();
  if (!cleanAccount) {
    res.status(400).json({ error: 'ACCOUNT_REQUIRED', message: '请输入手机号或邮箱' });
    return;
  }

  const db = getDb();
  const userRow = (await db
    .prepare('SELECT * FROM users WHERE email = ? OR phone = ?')
    .get(cleanAccount, cleanAccount)) as any;

  const blockedIp = await db
    .prepare(`SELECT id FROM risk_blacklist WHERE target_type = 'IP' AND target_value = ? AND active = 1`)
    .get(req.clientIp);
  if (blockedIp) {
    res.status(403).json({ error: 'IP_BLOCKED', message: '当前网络环境存在风险，已被风控拦截。' });
    return;
  }

  if (otpCode) {
    const otpRow = (await db
      .prepare(
        `SELECT * FROM otp_codes WHERE target = ? AND code = ? AND used = 0 AND expires_at > ? ORDER BY id DESC LIMIT 1`
      )
      .get(cleanAccount, String(otpCode), new Date().toISOString())) as any;
    if (!otpRow) {
      res.status(400).json({ error: 'INVALID_OTP', message: '验证码错误或已过期' });
      return;
    }
    await db.prepare('UPDATE otp_codes SET used = 1 WHERE id = ?').run(otpRow.id);

    if (!userRow) {
      const isEmail = cleanAccount.includes('@');
      const userId = `usr_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
      await db
        .prepare(`
          INSERT INTO users (id, email, phone, password_hash, nickname, site_code, role, status)
          VALUES (?, ?, ?, ?, ?, ?, 'CUSTOMER', 'ACTIVE')
        `)
        .run(
          userId,
          isEmail ? cleanAccount : null,
          isEmail ? null : cleanAccount,
          hashPassword(crypto.randomBytes(16).toString('hex')),
          `玩家_${userId.slice(-4).toUpperCase()}`,
          req.siteCode
        );
      const created = (await db.prepare('SELECT * FROM users WHERE id = ?').get(userId)) as any;
      const token = signJwt({ sub: created.id, role: created.role, siteCode: created.site_code });
      setAuthCookie(res, token);
      res.json({ token, user: await serializeUser(created) });
      return;
    }
  } else {
    if (!userRow || !verifyPassword(String(password || ''), userRow.password_hash)) {
      res.status(401).json({ error: 'INVALID_CREDENTIALS', message: '账号或密码不正确 / Invalid credentials' });
      return;
    }
  }

  if (userRow.status !== 'ACTIVE') {
    res.status(403).json({ error: 'ACCOUNT_BANNED', message: '账号已被封禁，请联系在线客服。' });
    return;
  }

  await db.prepare('UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = ?').run(userRow.id);
  const token = signJwt({ sub: userRow.id, role: userRow.role, siteCode: userRow.site_code });
  setAuthCookie(res, token);
  res.json({ token, user: await serializeUser(userRow) });
});

// --- Third-Party OAuth Sandbox (WeChat/QQ for CN; Google/Apple for Global) ---
router.post('/auth/oauth/:provider', rateLimit({ windowMs: 60000, max: 20, keyPrefix: 'oauth' }), async (req, res) => {
  const provider = String(req.params.provider).toLowerCase();
  const allowed = ['wechat', 'qq', 'google', 'apple'];
  if (!allowed.includes(provider)) {
    res.status(400).json({ error: 'UNSUPPORTED_PROVIDER', message: '不支持的第三方登录方式' });
    return;
  }
  const db = getDb();
  const providerUid = `${provider}_demo_${req.siteCode}`;
  const oauthRow = (await db
    .prepare('SELECT * FROM oauth_identities WHERE provider = ? AND provider_uid = ?')
    .get(provider, providerUid)) as any;

  let userId: string;
  if (oauthRow) {
    userId = oauthRow.user_id;
  } else {
    userId = `usr_oauth_${provider}_${Date.now()}`;
    const labelMap: Record<string, string> = {
      wechat: '微信邦邦人_小灯推',
      qq: 'QQ邦邦人_香澄推',
      google: 'Google Garupa Fan',
      apple: 'Apple ID Garupa Fan',
    };
    await db
      .prepare(`
        INSERT INTO users (id, email, phone, password_hash, nickname, site_code, role, status, real_name_verified, age_group)
        VALUES (?, ?, NULL, ?, ?, ?, 'CUSTOMER', 'ACTIVE', ?, ?)
      `)
      .run(
        userId,
        `${provider}_${Date.now().toString().slice(-5)}@oauth.bangdream-shop.local`,
        hashPassword(crypto.randomBytes(16).toString('hex')),
        labelMap[provider],
        req.siteCode,
        req.siteCode === 'cn' ? 1 : 0,
        'ADULT'
      );
    await db
      .prepare(`INSERT INTO oauth_identities (id, user_id, provider, provider_uid) VALUES (?, ?, ?, ?)`)
      .run(`oa_${Date.now()}`, userId, provider, providerUid);
  }

  const userRow = (await db.prepare('SELECT * FROM users WHERE id = ?').get(userId)) as any;
  const token = signJwt({ sub: userRow.id, role: userRow.role, siteCode: userRow.site_code });
  setAuthCookie(res, token);
  res.json({ token, user: await serializeUser(userRow), provider });
});

router.post('/auth/logout', (_req, res) => {
  res.clearCookie('bd_store_token');
  res.json({ ok: true });
});

// --- Profile, Real-Name Anti-Addiction & GDPR Privacy ---
router.get('/auth/me', requireAuth, async (req, res) => {
  const db = getDb();
  const userRow = (await db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id)) as any;
  res.json({ user: await serializeUser(userRow) });
});

router.put('/auth/profile', requireAuth, async (req, res) => {
  const { nickname, password, newPassword } = req.body || {};
  const db = getDb();
  const userRow = (await db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id)) as any;
  if (nickname && String(nickname).trim()) {
    await db.prepare('UPDATE users SET nickname = ? WHERE id = ?').run(String(nickname).trim(), req.user!.id);
  }
  if (newPassword) {
    if (!password || !verifyPassword(String(password), userRow.password_hash)) {
      res.status(400).json({ error: 'WRONG_PASSWORD', message: '原密码不正确' });
      return;
    }
    if (String(newPassword).length < 6) {
      res.status(400).json({ error: 'WEAK_PASSWORD', message: '新密码至少6位' });
      return;
    }
    await db
      .prepare('UPDATE users SET password_hash = ? WHERE id = ?')
      .run(hashPassword(String(newPassword)), req.user!.id);
  }
  const updated = (await db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id)) as any;
  res.json({ user: await serializeUser(updated) });
});

// CN Real-name & Anti-Addiction verification (PRD 4.3 & 5.3)
router.post('/auth/real-name', requireAuth, async (req, res) => {
  const { realName, idCardNumber } = req.body || {};
  const name = String(realName || '').trim();
  const idNo = String(idCardNumber || '').trim();
  if (name.length < 2 || idNo.length < 15) {
    res.status(400).json({ error: 'INVALID_ID_INFO', message: '请输入真实姓名与有效的 18 位身份证号' });
    return;
  }

  let ageGroup = 'ADULT';
  const yearStr = idNo.slice(6, 10);
  const birthYear = Number(yearStr);
  const currentYear = new Date().getFullYear();
  if (birthYear >= 1900 && birthYear <= currentYear) {
    const age = currentYear - birthYear;
    if (age < 8) ageGroup = 'UNDER_8';
    else if (age < 16) ageGroup = 'AGE_8_16';
    else if (age < 18) ageGroup = 'AGE_16_18';
    else ageGroup = 'ADULT';
  }

  const db = getDb();
  const idHash = crypto.createHash('sha256').update(idNo).digest('hex');
  await db
    .prepare(
      `UPDATE users SET real_name_verified = 1, real_name_masked = ?, id_card_hash = ?, age_group = ? WHERE id = ?`
    )
    .run(maskRealName(name), idHash, ageGroup, req.user!.id);

  const updated = (await db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id)) as any;
  res.json({ user: await serializeUser(updated), ageGroup });
});

// Global GDPR / CCPA Privacy Preferences & Data Export (PRD 5.3)
router.put('/auth/gdpr', requireAuth, async (req, res) => {
  const { essential = true, analytics = false, marketing = false } = req.body || {};
  const consent = {
    essential: Boolean(essential),
    analytics: Boolean(analytics),
    marketing: Boolean(marketing),
    updatedAt: new Date().toISOString(),
  };
  const db = getDb();
  await db.prepare('UPDATE users SET gdpr_consent_json = ? WHERE id = ?').run(JSON.stringify(consent), req.user!.id);
  res.json({ ok: true, gdprConsent: consent });
});

router.get('/auth/export-data', requireAuth, async (req, res) => {
  const db = getDb();
  const user = await serializeUser(await db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id));
  const bindings = await db.prepare('SELECT * FROM user_game_bindings WHERE user_id = ?').all(req.user!.id);
  const addresses = await db.prepare('SELECT * FROM addresses WHERE user_id = ?').all(req.user!.id);
  const orders = await db
    .prepare('SELECT order_no, site_code, currency, status, total_minor, created_at FROM orders WHERE user_id = ?')
    .all(req.user!.id);

  await writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.nickname,
    actorRole: req.user!.role,
    action: 'GDPR_DATA_EXPORT',
    module: 'PRIVACY',
    targetId: req.user!.id,
    summary: '用户自助导出个人隐私数据副本 (GDPR Article 20)',
    ipAddress: req.clientIp,
  });

  res.json({
    exportedAt: new Date().toISOString(),
    compliance: 'GDPR / CCPA Personal Data Portability Export',
    profile: user,
    gameBindings: bindings,
    addresses,
    orders,
  });
});

// --- Game Character Verification & Bindings (PRD 4.1.1 & 4.3) ---
router.get('/game/lookup', rateLimit({ windowMs: 60000, max: 60, keyPrefix: 'game_lookup' }), async (req, res) => {
  const { gameId, serverId, uid } = req.query;
  const db = getDb();
  const charRow = (await db
    .prepare('SELECT * FROM game_characters WHERE game_id = ? AND server_id = ? AND uid = ?')
    .get(String(gameId || ''), String(serverId || ''), String(uid || '').trim())) as any;

  if (!charRow) {
    res.status(404).json({
      error: 'CHARACTER_NOT_FOUND',
      message:
        '未在该区服查询到对应玩家 ID（可试用演示 ID：简中服 10008888 / 10009999 / 国际服 80001001 / 日服 90002002 / 繁中服 70005678）',
    });
    return;
  }
  res.json({ character: charRow });
});

router.get('/user/bindings', requireAuth, async (req, res) => {
  const db = getDb();
  const rows = (await db
    .prepare(
      `SELECT b.*, g.name_json as game_name_json, g.code as game_code
       FROM user_game_bindings b
       JOIN games g ON b.game_id = g.id
       WHERE b.user_id = ?
       ORDER BY b.is_default DESC, b.verified_at DESC`
    )
    .all(req.user!.id)) as any[];

  res.json({
    bindings: rows.map((r) => ({
      id: r.id,
      gameId: r.game_id,
      gameCode: r.game_code,
      gameName: JSON.parse(r.game_name_json),
      serverId: r.server_id,
      serverName: r.server_name,
      characterUid: r.character_uid,
      characterName: r.character_name,
      characterLevel: r.character_level,
      isDefault: Boolean(r.is_default),
      verifiedAt: r.verified_at,
    })),
  });
});

router.post('/user/bindings', requireAuth, async (req, res) => {
  const { gameId, serverId, uid } = req.body || {};
  const db = getDb();
  const charRow = (await db
    .prepare('SELECT * FROM game_characters WHERE game_id = ? AND server_id = ? AND uid = ?')
    .get(String(gameId || ''), String(serverId || ''), String(uid || '').trim())) as any;

  if (!charRow) {
    res.status(404).json({
      error: 'CHARACTER_NOT_FOUND',
      message:
        '玩家 ID 校验失败：未在《少女乐团派对!》服务器找到该 ID（演示支持：10008888, 10009999, 10006666, 80001001, 90002002, 70005678）',
    });
    return;
  }

  const existing = (await db
    .prepare(
      'SELECT id FROM user_game_bindings WHERE user_id = ? AND game_id = ? AND server_id = ? AND character_uid = ?'
    )
    .get(req.user!.id, charRow.game_id, charRow.server_id, charRow.uid)) as any;

  if (existing) {
    await db.prepare('UPDATE user_game_bindings SET is_default = 0 WHERE user_id = ?').run(req.user!.id);
    await db.prepare('UPDATE user_game_bindings SET is_default = 1 WHERE id = ?').run(existing.id);
    res.json({ ok: true, id: existing.id, character: charRow });
    return;
  }

  const bindId = `bind_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  await db.prepare('UPDATE user_game_bindings SET is_default = 0 WHERE user_id = ?').run(req.user!.id);
  await db
    .prepare(`
      INSERT INTO user_game_bindings (id, user_id, game_id, server_id, server_name, character_uid, character_name, character_level, is_default)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
    `)
    .run(
      bindId,
      req.user!.id,
      charRow.game_id,
      charRow.server_id,
      charRow.server_name,
      charRow.uid,
      charRow.character_name,
      charRow.level
    );

  res.status(201).json({ ok: true, id: bindId, character: charRow });
});

router.patch('/user/bindings/:id/default', requireAuth, async (req, res) => {
  const db = getDb();
  await db.prepare('UPDATE user_game_bindings SET is_default = 0 WHERE user_id = ?').run(req.user!.id);
  await db
    .prepare('UPDATE user_game_bindings SET is_default = 1 WHERE id = ? AND user_id = ?')
    .run(String(req.params.id), req.user!.id);
  res.json({ ok: true });
});

router.delete('/user/bindings/:id', requireAuth, async (req, res) => {
  const db = getDb();
  await db
    .prepare('DELETE FROM user_game_bindings WHERE id = ? AND user_id = ?')
    .run(String(req.params.id), req.user!.id);
  res.json({ ok: true });
});

// In-Game Mailbox Inspector for user's bound characters (proves direct virtual delivery!)
router.get('/user/mailbox', requireAuth, async (req, res) => {
  const db = getDb();
  const bindings = (await db
    .prepare('SELECT game_id, server_id, character_uid FROM user_game_bindings WHERE user_id = ?')
    .all(req.user!.id)) as any[];
  if (bindings.length === 0) {
    res.json({ mails: [] });
    return;
  }
  const mails: any[] = [];
  const q = db.prepare(
    'SELECT * FROM game_mailbox WHERE game_id = ? AND server_id = ? AND uid = ? ORDER BY delivered_at DESC LIMIT 30'
  );
  for (const b of bindings) {
    const rows = (await q.all(b.game_id, b.server_id, b.character_uid)) as any[];
    mails.push(...rows);
  }
  mails.sort((a, b) => (a.delivered_at < b.delivered_at ? 1 : -1));
  res.json({ mails });
});

export default router;
