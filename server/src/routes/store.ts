import crypto from 'crypto';
import { getDb, writeAuditLog } from '../db';
import { config } from '../config';
import { consumeCaptchaPass, generateOrderNo, rateLimit } from '../security';
import { createAsyncRouter, requireAuth } from '../middleware';
import {
  resolveSkuPriceMinor,
  type CurrencyCode,
  type CurrencyConfig,
  type Product,
  type ProductSku,
} from '../../../shared/types';
import { executeSandboxGameDeliver, manualRedeliverOrder } from '../services/fulfillment';

const router = createAsyncRouter();

async function getCurrencies(): Promise<CurrencyConfig[]> {
  const db = getDb();
  const rows = (await db.prepare('SELECT * FROM currencies').all()) as any[];
  return rows.map((r) => ({
    code: r.code as CurrencyCode,
    symbol: r.symbol,
    name: r.name,
    rateToUsd: Number(r.rate_to_usd),
    decimals: Number(r.decimals),
  }));
}

function convertMinorAmount(
  amountMinor: number,
  fromCurrency: CurrencyCode,
  toCurrency: CurrencyCode,
  currencies: CurrencyConfig[]
): number {
  if (fromCurrency === toCurrency) return amountMinor;
  const from = currencies.find((c) => c.code === fromCurrency);
  const to = currencies.find((c) => c.code === toCurrency);
  if (!from || !to) return amountMinor;
  const fromMajor = from.decimals === 0 ? amountMinor : amountMinor / Math.pow(10, from.decimals);
  const usdMajor = fromMajor / from.rateToUsd;
  const toMajor = usdMajor * to.rateToUsd;
  return to.decimals === 0 ? Math.round(toMajor) : Math.round(toMajor * Math.pow(10, to.decimals));
}

export async function hydrateProduct(row: any, includeDisabledSkus = false): Promise<Product> {
  const db = getDb();
  const skuRows = (await db
    .prepare(
      includeDisabledSkus
        ? 'SELECT * FROM product_skus WHERE product_id = ? ORDER BY id ASC'
        : `SELECT * FROM product_skus WHERE product_id = ? AND status = 'ACTIVE' ORDER BY id ASC`
    )
    .all(row.id)) as any[];

  const skus: ProductSku[] = await Promise.all(
    skuRows.map(async (s) => {
      let availableCdkCount: number | undefined;
      let effectiveStock = Number(s.stock);
      if (row.product_type === 'CDK') {
        const c = (await db
          .prepare(`SELECT COUNT(*) as cnt FROM cdk_inventory WHERE sku_id = ? AND status = 'AVAILABLE'`)
          .get(s.id)) as { cnt: number };
        availableCdkCount = Number(c.cnt);
        effectiveStock = Math.min(effectiveStock, availableCdkCount);
      }
      return {
        id: s.id,
        productId: s.product_id,
        skuCode: s.sku_code,
        name: JSON.parse(s.name_json),
        attributes: JSON.parse(s.attributes_json || '{}'),
        prices: JSON.parse(s.prices_json),
        originalPrices: JSON.parse(s.original_prices_json || '{}'),
        stock: effectiveStock,
        reservedStock: Number(s.reserved_stock || 0),
        weightGrams: Number(s.weight_grams || 0),
        gameItemPayload: JSON.parse(s.game_item_payload_json || '[]'),
        status: s.status,
        availableCdkCount,
      };
    })
  );

  const catRow = (await db.prepare('SELECT name_json FROM categories WHERE id = ?').get(row.category_id)) as any;
  const gameRow = row.game_id
    ? ((await db.prepare('SELECT name_json FROM games WHERE id = ?').get(row.game_id)) as any)
    : null;

  return {
    id: row.id,
    slug: row.slug,
    productType: row.product_type,
    categoryId: row.category_id,
    categoryName: catRow ? JSON.parse(catRow.name_json) : undefined,
    gameId: row.game_id,
    gameName: gameRow ? JSON.parse(gameRow.name_json) : undefined,
    bandCode: row.band_code || 'ALL_BANDS',
    siteScope: row.site_scope,
    title: JSON.parse(row.title_json),
    subtitle: JSON.parse(row.subtitle_json),
    description: JSON.parse(row.description_json),
    usageGuide: JSON.parse(row.usage_guide_json),
    deliveryInfo: JSON.parse(row.delivery_info_json),
    faq: JSON.parse(row.faq_json || '[]'),
    images: JSON.parse(row.images_json || '[]'),
    videoUrl: row.video_url || null,
    tags: JSON.parse(row.tags_json || '[]'),
    isFlashSale: Boolean(row.is_flash_sale),
    flashSaleEndAt: row.flash_sale_end_at || null,
    limitPerAccount: Number(row.limit_per_account || 0),
    limitPerCharacter: Number(row.limit_per_character || 0),
    limitPerPhone: Number(row.limit_per_phone || 0),
    limitPerIp: Number(row.limit_per_ip || 0),
    refundablePolicy: row.refundable_policy,
    status: row.status,
    salesCount: Number(row.sales_count || 0),
    sortOrder: Number(row.sort_order || 0),
    skus,
  };
}

function serializeSite(row: any) {
  return {
    code: row.code,
    name: JSON.parse(row.name_json),
    defaultLocale: row.default_locale,
    supportedLocales: JSON.parse(row.supported_locales_json),
    defaultCurrency: row.default_currency,
    supportedCurrencies: JSON.parse(row.supported_currencies_json),
    pricingMode: row.pricing_mode,
    paymentChannels: JSON.parse(row.payment_channels_json),
    oauthProviders: JSON.parse(row.oauth_providers_json),
    antiAddictionEnabled: Boolean(row.anti_addiction_enabled),
    gdprEnabled: Boolean(row.gdpr_enabled),
    icpFilingNo: row.icp_filing_no || '',
    ediLicenseNo: row.edi_license_no || '',
    policeFilingNo: row.police_filing_no || '',
    companyName: JSON.parse(row.company_name_json),
    supportEmail: row.support_email,
    domain: row.domain,
  };
}

// --- 1. Bootstrap (Site Config, Currencies, Taxes, Categories, Games, Page Decoration, i18n) ---
router.get('/store/bootstrap', async (req, res) => {
  const db = getDb();
  const sites = ((await db.prepare('SELECT * FROM sites').all()) as any[]).map(serializeSite);
  const currentSite = sites.find((s) => s.code === req.siteCode) || sites[0];
  const currencies = await getCurrencies();
  const taxRates = await db.prepare('SELECT * FROM tax_rates WHERE active = 1').all();
  const categories = ((await db.prepare('SELECT * FROM categories WHERE active = 1 ORDER BY sort_order ASC').all()) as any[]).map((c) => ({
    id: c.id,
    slug: c.slug,
    productType: c.product_type,
    name: JSON.parse(c.name_json),
    sortOrder: c.sort_order,
  }));
  const games = ((await db.prepare(`SELECT id, code, name_json, servers_json, status FROM games WHERE status = 'ACTIVE'`).all()) as any[]).map((g) => ({
    id: g.id,
    code: g.code,
    name: JSON.parse(g.name_json),
    servers: JSON.parse(g.servers_json),
  }));
  const decRow = (await db.prepare('SELECT config_json FROM page_decorations WHERE site_code = ?').get(currentSite.code)) as any;
  const decoration = decRow ? JSON.parse(decRow.config_json) : null;
  const shippingTemplates = ((await db.prepare('SELECT * FROM shipping_templates WHERE site_code = ? AND active = 1').all(currentSite.code)) as any[]).map((t) => ({
    id: t.id,
    name: JSON.parse(t.name_json),
    siteCode: t.site_code,
    regions: JSON.parse(t.regions_json),
    baseFeeMinor: t.base_fee_minor,
    freeThresholdMinor: t.free_threshold_minor,
    currency: t.currency,
    estimatedDays: t.estimated_days,
    tariffNotice: JSON.parse(t.tariff_notice_json),
  }));
  const i18nOverrides: Record<string, Record<string, string>> = {};
  const i18nRows = (await db.prepare('SELECT locale, t_key, t_value FROM i18n_translations').all()) as any[];
  for (const r of i18nRows) {
    if (!i18nOverrides[r.locale]) i18nOverrides[r.locale] = {};
    i18nOverrides[r.locale][r.t_key] = r.t_value;
  }

  res.json({
    site: currentSite,
    sites,
    currencies,
    taxRates,
    categories,
    games,
    decoration,
    shippingTemplates,
    i18nOverrides,
  });
});

// --- 2. Product Catalog & Detail ---
router.get('/products', rateLimit({ windowMs: 60000, max: 180, keyPrefix: 'products' }), async (req, res) => {
  const db = getDb();
  const { q, type, category, gameId, band, flash, sort = 'popular', minPrice, maxPrice, currency } = req.query;
  const siteScopeTarget = req.siteCode === 'cn' ? 'CN' : 'GLOBAL';

  const conditions = [`status = 'ACTIVE'`, `(site_scope = 'BOTH' OR site_scope = ?)`];
  const params: any[] = [siteScopeTarget];

  if (type && type !== 'ALL') {
    conditions.push('product_type = ?');
    params.push(String(type));
  }
  if (category) {
    conditions.push('category_id = ?');
    params.push(String(category));
  }
  if (gameId) {
    conditions.push('game_id = ?');
    params.push(String(gameId));
  }
  if (band && band !== 'ALL' && band !== 'ALL_BANDS') {
    conditions.push(`(band_code = ? OR band_code = 'ALL_BANDS')`);
    params.push(String(band));
  }
  if (flash === '1' || flash === 'true') {
    conditions.push('is_flash_sale = 1');
  }

  const rows = (await db
    .prepare(`SELECT * FROM products WHERE ${conditions.join(' AND ')} ORDER BY sort_order ASC, sales_count DESC`)
    .all(...params)) as any[];
  const site = serializeSite(await db.prepare('SELECT * FROM sites WHERE code = ?').get(req.siteCode));
  const currencies = await getCurrencies();
  const targetCurrency = String(currency || site.defaultCurrency) as CurrencyCode;

  let products = await Promise.all(rows.map((r) => hydrateProduct(r)));

  if (q && String(q).trim()) {
    const needle = String(q).trim().toLowerCase();
    products = products.filter((p) => {
      const hay = [...Object.values(p.title), ...Object.values(p.subtitle), ...p.tags, p.slug]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(needle);
    });
  }

  const getMinSkuPrice = (p: Product) => {
    if (!p.skus.length) return 0;
    return Math.min(...p.skus.map((s) => resolveSkuPriceMinor(s.prices, targetCurrency, site.pricingMode, currencies)));
  };

  if (minPrice !== undefined && minPrice !== '') {
    const minVal = Number(minPrice);
    products = products.filter((p) => getMinSkuPrice(p) >= minVal);
  }
  if (maxPrice !== undefined && maxPrice !== '') {
    const maxVal = Number(maxPrice);
    products = products.filter((p) => getMinSkuPrice(p) <= maxVal);
  }

  if (sort === 'sales') {
    products.sort((a, b) => b.salesCount - a.salesCount);
  } else if (sort === 'price_asc') {
    products.sort((a, b) => getMinSkuPrice(a) - getMinSkuPrice(b));
  } else if (sort === 'price_desc') {
    products.sort((a, b) => getMinSkuPrice(b) - getMinSkuPrice(a));
  } else if (sort === 'newest') {
    products.sort((a, b) => (a.id < b.id ? 1 : -1));
  }

  res.json({ products, total: products.length });
});

router.get('/products/:slugOrId', async (req, res) => {
  const db = getDb();
  const key = String(req.params.slugOrId);
  const row = (await db.prepare('SELECT * FROM products WHERE slug = ? OR id = ?').get(key, key)) as any;
  if (!row) {
    res.status(404).json({ error: 'PRODUCT_NOT_FOUND', message: '商品不存在或已下架' });
    return;
  }
  res.json({ product: await hydrateProduct(row) });
});

// --- 3. Shopping Cart ---
router.get('/cart', requireAuth, async (req, res) => {
  const db = getDb();
  const rows = (await db
    .prepare('SELECT * FROM cart_items WHERE user_id = ? AND site_code = ? ORDER BY updated_at DESC')
    .all(req.user!.id, req.siteCode)) as any[];

  const items = await Promise.all(
    rows.map(async (ci) => {
      const prodRow = (await db.prepare('SELECT * FROM products WHERE id = ?').get(ci.product_id)) as any;
      const product = prodRow ? await hydrateProduct(prodRow) : null;
      const sku = product?.skus.find((s) => s.id === ci.sku_id) || null;
      const isValid = Boolean(
        product && product.status === 'ACTIVE' && sku && sku.status === 'ACTIVE' && sku.stock >= ci.quantity
      );
      const invalidReason = !product || product.status !== 'ACTIVE'
        ? '商品已下架'
        : !sku || sku.status !== 'ACTIVE'
        ? '规格已停售'
        : sku.stock < ci.quantity
        ? `库存不足（仅剩 ${sku.stock} 件）`
        : '';

      return {
        id: ci.id,
        productId: ci.product_id,
        skuId: ci.sku_id,
        quantity: ci.quantity,
        selected: Boolean(ci.selected) && isValid,
        isValid,
        invalidReason,
        product,
        sku,
      };
    })
  );

  res.json({ items });
});

router.post('/cart', requireAuth, async (req, res) => {
  const { productId, skuId, quantity = 1 } = req.body || {};
  const qty = Math.max(1, Math.min(99, Number(quantity || 1)));
  const db = getDb();
  const prodRow = (await db
    .prepare(`SELECT * FROM products WHERE id = ? AND status = 'ACTIVE'`)
    .get(String(productId || ''))) as any;
  if (!prodRow) {
    res.status(404).json({ error: 'PRODUCT_UNAVAILABLE', message: '商品不存在或已下架' });
    return;
  }
  const prod = await hydrateProduct(prodRow);
  const sku = prod.skus.find((s) => s.id === skuId);
  if (!sku || sku.stock < qty) {
    res.status(400).json({ error: 'INSUFFICIENT_STOCK', message: '该规格库存不足' });
    return;
  }

  const existing = (await db
    .prepare('SELECT * FROM cart_items WHERE user_id = ? AND site_code = ? AND sku_id = ?')
    .get(req.user!.id, req.siteCode, sku.id)) as any;

  if (existing) {
    const newQty = Math.min(sku.stock, existing.quantity + qty);
    await db
      .prepare('UPDATE cart_items SET quantity = ?, selected = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
      .run(newQty, existing.id);
    res.json({ ok: true, id: existing.id, quantity: newQty });
  } else {
    const id = `ci_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    await db
      .prepare(`
        INSERT INTO cart_items (id, user_id, site_code, product_id, sku_id, quantity, selected)
        VALUES (?, ?, ?, ?, ?, ?, 1)
      `)
      .run(id, req.user!.id, req.siteCode, prod.id, sku.id, qty);
    res.status(201).json({ ok: true, id, quantity: qty });
  }
});

router.patch('/cart/:id', requireAuth, async (req, res) => {
  const { quantity, selected } = req.body || {};
  const db = getDb();
  const row = (await db
    .prepare('SELECT * FROM cart_items WHERE id = ? AND user_id = ?')
    .get(String(req.params.id), req.user!.id)) as any;
  if (!row) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  if (quantity !== undefined) {
    const q = Math.max(1, Math.min(99, Number(quantity)));
    await db.prepare('UPDATE cart_items SET quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(q, row.id);
  }
  if (selected !== undefined) {
    await db
      .prepare('UPDATE cart_items SET selected = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
      .run(selected ? 1 : 0, row.id);
  }
  res.json({ ok: true });
});

router.delete('/cart/:id', requireAuth, async (req, res) => {
  const db = getDb();
  await db.prepare('DELETE FROM cart_items WHERE id = ? AND user_id = ?').run(String(req.params.id), req.user!.id);
  res.json({ ok: true });
});

router.post('/cart/clean-invalid', requireAuth, async (req, res) => {
  const db = getDb();
  const rows = (await db
    .prepare('SELECT * FROM cart_items WHERE user_id = ? AND site_code = ?')
    .all(req.user!.id, req.siteCode)) as any[];
  let removed = 0;
  for (const ci of rows) {
    const prodRow = (await db.prepare('SELECT * FROM products WHERE id = ?').get(ci.product_id)) as any;
    const prod = prodRow ? await hydrateProduct(prodRow) : null;
    const sku = prod?.skus.find((s) => s.id === ci.sku_id);
    if (!prod || prod.status !== 'ACTIVE' || !sku || sku.stock < ci.quantity) {
      await db.prepare('DELETE FROM cart_items WHERE id = ?').run(ci.id);
      removed++;
    }
  }
  res.json({ ok: true, removed });
});

// --- 4. Addresses (CN Domestic & Global International) ---
router.get('/addresses', requireAuth, async (req, res) => {
  const db = getDb();
  const rows = await db
    .prepare('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, created_at DESC')
    .all(req.user!.id);
  res.json({ addresses: rows });
});

router.post('/addresses', requireAuth, async (req, res) => {
  const b = req.body || {};
  if (!b.recipientName || !b.phone || !b.addressLine1 || !b.city) {
    res.status(400).json({ error: 'INVALID_ADDRESS', message: '请填写完整的收件人、电话、城市与详细地址' });
    return;
  }
  const db = getDb();
  const id = `addr_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  if (b.isDefault) {
    await db.prepare('UPDATE addresses SET is_default = 0 WHERE user_id = ?').run(req.user!.id);
  }
  await db
    .prepare(`
      INSERT INTO addresses (
        id, user_id, region_type, recipient_name, phone, country_code, country_name,
        state_province, city, district, address_line1, address_line2, postal_code, is_default
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      id,
      req.user!.id,
      b.regionType || (b.countryCode === 'CN' ? 'CN' : 'GLOBAL'),
      String(b.recipientName).trim(),
      String(b.phone).trim(),
      String(b.countryCode || 'CN').toUpperCase(),
      String(b.countryName || (b.countryCode === 'CN' ? '中国大陆' : 'United States')),
      String(b.stateProvince || ''),
      String(b.city).trim(),
      String(b.district || ''),
      String(b.addressLine1).trim(),
      String(b.addressLine2 || ''),
      String(b.postalCode || ''),
      b.isDefault ? 1 : 0
    );
  const created = await db.prepare('SELECT * FROM addresses WHERE id = ?').get(id);
  res.status(201).json({ address: created });
});

router.delete('/addresses/:id', requireAuth, async (req, res) => {
  const db = getDb();
  await db.prepare('DELETE FROM addresses WHERE id = ? AND user_id = ?').run(String(req.params.id), req.user!.id);
  res.json({ ok: true });
});

// --- 5. Coupons & Promo CDK Redemption ---
router.get('/coupons', async (req, res) => {
  const db = getDb();
  const nowIso = new Date().toISOString();
  const rows = (await db
    .prepare(`SELECT * FROM coupons WHERE site_code = ? AND status = 'ACTIVE' AND ends_at > ? ORDER BY min_spend_minor ASC`)
    .all(req.siteCode, nowIso)) as any[];

  const claimedSet = new Set<string>();
  if (req.user) {
    const uc = (await db.prepare('SELECT coupon_id FROM user_coupons WHERE user_id = ?').all(req.user.id)) as any[];
    uc.forEach((r) => claimedSet.add(r.coupon_id));
  }

  res.json({
    coupons: rows.map((c) => ({
      id: c.id,
      code: c.code,
      title: JSON.parse(c.title_json),
      siteCode: c.site_code,
      discountType: c.discount_type,
      discountValue: c.discount_value,
      minSpendMinor: c.min_spend_minor,
      currency: c.currency,
      applicableTypes: JSON.parse(c.applicable_types_json),
      totalQuota: c.total_quota,
      claimedCount: c.claimed_count,
      endsAt: c.ends_at,
      alreadyClaimed: claimedSet.has(c.id),
    })),
  });
});

router.post('/coupons/:id/claim', requireAuth, async (req, res) => {
  const db = getDb();
  const cpn = (await db
    .prepare(`SELECT * FROM coupons WHERE id = ? AND status = 'ACTIVE'`)
    .get(String(req.params.id))) as any;
  if (!cpn) {
    res.status(404).json({ error: 'COUPON_NOT_FOUND', message: '优惠券不存在或已结束' });
    return;
  }
  if (cpn.claimed_count >= cpn.total_quota) {
    res.status(400).json({ error: 'COUPON_EXHAUSTED', message: '优惠券已被领完' });
    return;
  }
  const existing = await db
    .prepare('SELECT id FROM user_coupons WHERE user_id = ? AND coupon_id = ?')
    .get(req.user!.id, cpn.id);
  if (existing) {
    res.status(409).json({ error: 'ALREADY_CLAIMED', message: '您已领取过该优惠券' });
    return;
  }
  const id = `uc_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  await db
    .prepare(`INSERT INTO user_coupons (id, user_id, coupon_id, status) VALUES (?, ?, ?, 'UNUSED')`)
    .run(id, req.user!.id, cpn.id);
  await db.prepare('UPDATE coupons SET claimed_count = claimed_count + 1 WHERE id = ?').run(cpn.id);
  res.status(201).json({ ok: true, userCouponId: id });
});

router.get('/user/coupons', requireAuth, async (req, res) => {
  const db = getDb();
  const rows = (await db
    .prepare(
      `SELECT uc.*, c.code, c.title_json, c.site_code, c.discount_type, c.discount_value, c.min_spend_minor, c.currency, c.applicable_types_json, c.ends_at
       FROM user_coupons uc
       JOIN coupons c ON uc.coupon_id = c.id
       WHERE uc.user_id = ?
       ORDER BY uc.claimed_at DESC`
    )
    .all(req.user!.id)) as any[];

  res.json({
    coupons: rows.map((r) => ({
      id: r.id,
      couponId: r.coupon_id,
      code: r.code,
      title: JSON.parse(r.title_json),
      siteCode: r.site_code,
      discountType: r.discount_type,
      discountValue: r.discount_value,
      minSpendMinor: r.min_spend_minor,
      currency: r.currency,
      applicableTypes: JSON.parse(r.applicable_types_json),
      status: r.status,
      endsAt: r.ends_at,
      orderId: r.order_id,
    })),
  });
});

// Promo CDK Code Redemption (PRD 4.1.7)
router.post(
  '/cdk/redeem',
  requireAuth,
  rateLimit({ windowMs: 60000, max: 15, keyPrefix: 'cdk_redeem' }),
  async (req, res) => {
    const { code, bindingId } = req.body || {};
    const cleanCode = String(code || '').trim().toUpperCase();
    if (!cleanCode) {
      res.status(400).json({ error: 'CODE_REQUIRED', message: '请输入兑换码' });
      return;
    }

    const db = getDb();
    const codeRow = (await db
      .prepare(
        `SELECT pc.*, b.title, b.reward_type, b.reward_payload_json, b.game_id, b.expires_at
         FROM promo_cdk_codes pc
         JOIN promo_cdk_batches b ON pc.batch_id = b.id
         WHERE pc.code = ?`
      )
      .get(cleanCode)) as any;

    if (!codeRow) {
      res
        .status(404)
        .json({ error: 'CODE_INVALID', message: '兑换码无效，请检查输入（可试演示码：BANGDREAM-2026-MYGO）' });
      return;
    }
    if (codeRow.status !== 'UNUSED') {
      res.status(400).json({ error: 'CODE_USED', message: '该兑换码已被使用或已作废' });
      return;
    }
    if (new Date(codeRow.expires_at).getTime() < Date.now()) {
      res.status(400).json({ error: 'CODE_EXPIRED', message: '该兑换码已过期' });
      return;
    }

    const rewardPayload = JSON.parse(codeRow.reward_payload_json);

    if (codeRow.reward_type === 'GAME_ITEM') {
      let binding: any;
      if (bindingId) {
        binding = await db
          .prepare('SELECT * FROM user_game_bindings WHERE id = ? AND user_id = ?')
          .get(bindingId, req.user!.id);
      } else {
        binding = await db
          .prepare('SELECT * FROM user_game_bindings WHERE user_id = ? ORDER BY is_default DESC LIMIT 1')
          .get(req.user!.id);
      }
      if (!binding) {
        res.status(400).json({ error: 'BINDING_REQUIRED', message: '请先绑定游戏角色 UID 后再兑换游戏道具码' });
        return;
      }

      const deliverRes = await executeSandboxGameDeliver({
        gameId: binding.game_id,
        serverId: binding.server_id,
        uid: binding.character_uid,
        orderNo: `CDK-${cleanCode}`,
        orderItemId: codeRow.id,
        items: rewardPayload,
        forceSuccess: true,
      });

      if (!deliverRes.ok) {
        res.status(502).json({ error: 'DELIVERY_FAILED', message: deliverRes.error || '游戏服发放失败，请稍后重试' });
        return;
      }

      await db
        .prepare(
          `UPDATE promo_cdk_codes SET status = 'REDEEMED', redeemed_by_user_id = ?, character_uid = ?, redeemed_at = CURRENT_TIMESTAMP WHERE id = ?`
        )
        .run(req.user!.id, binding.character_uid, codeRow.id);
      await db
        .prepare('UPDATE promo_cdk_batches SET redeemed_count = redeemed_count + 1 WHERE id = ?')
        .run(codeRow.batch_id);

      res.json({
        ok: true,
        title: codeRow.title,
        rewardType: 'GAME_ITEM',
        rewards: rewardPayload,
        deliveredTo: `${binding.server_name} · ${binding.character_name} (UID ${binding.character_uid})`,
      });
      return;
    }

    await db
      .prepare(
        `UPDATE promo_cdk_codes SET status = 'REDEEMED', redeemed_by_user_id = ?, redeemed_at = CURRENT_TIMESTAMP WHERE id = ?`
      )
      .run(req.user!.id, codeRow.id);
    await db
      .prepare('UPDATE promo_cdk_batches SET redeemed_count = redeemed_count + 1 WHERE id = ?')
      .run(codeRow.batch_id);
    res.json({ ok: true, title: codeRow.title, rewardType: codeRow.reward_type, rewards: rewardPayload });
  }
);

// --- 6. Checkout Pricing Calculator & Order Creation ---
async function computeCheckoutPlan(params: {
  user: any;
  siteCode: 'cn' | 'global';
  currency: CurrencyCode;
  itemsInput: Array<{ skuId: string; quantity: number }>;
  userCouponId?: string;
  addressId?: string;
  bindingId?: string;
  countryCode?: string;
  clientIp: string;
}) {
  const db = getDb();
  const site = serializeSite(await db.prepare('SELECT * FROM sites WHERE code = ?').get(params.siteCode));
  const currencies = await getCurrencies();
  const currency: CurrencyCode = site.supportedCurrencies.includes(params.currency)
    ? params.currency
    : (site.defaultCurrency as CurrencyCode);

  if (!params.itemsInput || params.itemsInput.length === 0) {
    return { error: 'EMPTY_ITEMS', message: '请选择要购买的商品' };
  }

  const resolvedItems: Array<{
    product: Product;
    sku: ProductSku;
    quantity: number;
    unitPriceMinor: number;
    totalMinor: number;
  }> = [];

  let subtotalMinor = 0;
  let physicalSubtotalMinor = 0;
  let hasVirtual = false;
  let hasPhysical = false;
  let hasCdk = false;

  for (const inp of params.itemsInput) {
    const skuRow = (await db.prepare('SELECT * FROM product_skus WHERE id = ?').get(inp.skuId)) as any;
    if (!skuRow) return { error: 'SKU_NOT_FOUND', message: '商品规格不存在' };
    const prodRow = (await db.prepare('SELECT * FROM products WHERE id = ?').get(skuRow.product_id)) as any;
    if (!prodRow || prodRow.status !== 'ACTIVE') return { error: 'PRODUCT_OFFLINE', message: '部分商品已下架' };
    const product = await hydrateProduct(prodRow);
    const sku = product.skus.find((s) => s.id === skuRow.id);
    const qty = Math.max(1, Number(inp.quantity || 1));
    if (!sku || sku.stock < qty) {
      return { error: 'INSUFFICIENT_STOCK', message: `商品【${product.title['zh-CN']}】库存不足` };
    }

    const unitPriceMinor = resolveSkuPriceMinor(sku.prices, currency, site.pricingMode, currencies);
    const lineTotal = unitPriceMinor * qty;
    subtotalMinor += lineTotal;
    if (product.productType === 'PHYSICAL') {
      hasPhysical = true;
      physicalSubtotalMinor += lineTotal;
    } else if (product.productType === 'CDK') {
      hasCdk = true;
    } else {
      hasVirtual = true;
    }

    resolvedItems.push({ product, sku, quantity: qty, unitPriceMinor, totalMinor: lineTotal });
  }

  let discountMinor = 0;
  let appliedCoupon: any = null;
  if (params.userCouponId) {
    const ucRow = (await db
      .prepare(
        `SELECT uc.*, c.code, c.title_json, c.site_code, c.discount_type, c.discount_value, c.min_spend_minor, c.currency as cpn_currency, c.applicable_types_json, c.ends_at
         FROM user_coupons uc
         JOIN coupons c ON uc.coupon_id = c.id
         WHERE uc.id = ? AND uc.user_id = ? AND uc.status = 'UNUSED'`
      )
      .get(params.userCouponId, params.user.id)) as any;

    if (ucRow && ucRow.site_code === params.siteCode && new Date(ucRow.ends_at).getTime() > Date.now()) {
      const appTypes: string[] = JSON.parse(ucRow.applicable_types_json);
      const eligibleSubtotal = resolvedItems
        .filter((it) => appTypes.includes('ALL') || appTypes.includes(it.product.productType))
        .reduce((acc, it) => acc + it.totalMinor, 0);
      const minSpendConverted = convertMinorAmount(ucRow.min_spend_minor, ucRow.cpn_currency, currency, currencies);
      if (eligibleSubtotal >= minSpendConverted && eligibleSubtotal > 0) {
        if (ucRow.discount_type === 'FIXED') {
          discountMinor = Math.min(
            eligibleSubtotal,
            convertMinorAmount(ucRow.discount_value, ucRow.cpn_currency, currency, currencies)
          );
        } else if (ucRow.discount_type === 'PERCENT') {
          discountMinor = Math.round((eligibleSubtotal * Number(ucRow.discount_value)) / 100);
        }
        appliedCoupon = ucRow;
      }
    }
  }

  let shippingMinor = 0;
  let freeShippingApplied = false;
  let shippingTemplate: any = null;
  if (hasPhysical) {
    const tplRow = (await db
      .prepare('SELECT * FROM shipping_templates WHERE site_code = ? AND active = 1 LIMIT 1')
      .get(params.siteCode)) as any;
    if (tplRow) {
      shippingTemplate = {
        id: tplRow.id,
        name: JSON.parse(tplRow.name_json),
        estimatedDays: tplRow.estimated_days,
        tariffNotice: JSON.parse(tplRow.tariff_notice_json),
        freeThresholdMinor: convertMinorAmount(tplRow.free_threshold_minor, tplRow.currency, currency, currencies),
        baseFeeMinor: convertMinorAmount(tplRow.base_fee_minor, tplRow.currency, currency, currencies),
      };
      if (physicalSubtotalMinor >= shippingTemplate.freeThresholdMinor) {
        shippingMinor = 0;
        freeShippingApplied = true;
      } else {
        shippingMinor = shippingTemplate.baseFeeMinor;
      }
    }
  }

  let address: any = null;
  if (params.addressId) {
    address = await db.prepare('SELECT * FROM addresses WHERE id = ? AND user_id = ?').get(params.addressId, params.user.id);
  } else if (hasPhysical) {
    address = await db
      .prepare('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC LIMIT 1')
      .get(params.user.id);
  }

  const taxCountry = (params.countryCode || address?.country_code || (params.siteCode === 'cn' ? 'CN' : 'US')).toUpperCase();
  const taxRow = (await db.prepare('SELECT * FROM tax_rates WHERE country_code = ? AND active = 1').get(taxCountry)) as any;
  const taxRateBps = params.siteCode === 'global' && taxRow ? Number(taxRow.rate_bps) : 0;
  const taxableBase = Math.max(0, subtotalMinor - discountMinor);
  const taxMinor = taxRateBps > 0 ? Math.round((taxableBase * taxRateBps) / 10000) : 0;

  const totalMinor = Math.max(0, subtotalMinor - discountMinor + shippingMinor + taxMinor);

  let binding: any = null;
  if (params.bindingId) {
    binding = await db
      .prepare('SELECT * FROM user_game_bindings WHERE id = ? AND user_id = ?')
      .get(params.bindingId, params.user.id);
  } else if (hasVirtual) {
    binding = await db
      .prepare('SELECT * FROM user_game_bindings WHERE user_id = ? ORDER BY is_default DESC LIMIT 1')
      .get(params.user.id);
  }

  let antiAddictionCheck: { ok: boolean; code?: string; message?: string } = { ok: true };
  if (site.antiAddictionEnabled && (hasVirtual || hasCdk)) {
    const totalCnyMinor = convertMinorAmount(totalMinor, currency, 'CNY', currencies);
    if (!params.user.realNameVerified) {
      antiAddictionCheck = {
        ok: false,
        code: 'REAL_NAME_REQUIRED',
        message: '根据国家新闻出版署防沉迷规定，购买虚拟道具/礼包/卡密前需完成实名认证。',
      };
    } else if (params.user.ageGroup === 'UNDER_8') {
      antiAddictionCheck = {
        ok: false,
        code: 'MINOR_UNDER_8_BLOCKED',
        message: '防沉迷拦截：未满 8 周岁未成年人不可购买付费虚拟商品。',
      };
    } else if (params.user.ageGroup === 'AGE_8_16') {
      if (totalCnyMinor > 5000) {
        antiAddictionCheck = {
          ok: false,
          code: 'MINOR_SINGLE_LIMIT',
          message: '防沉迷拦截：8–16周岁未成年人单笔虚拟消费不得超过 ¥50.00。',
        };
      } else if (params.user.monthlyVirtualSpendCny + totalCnyMinor > 20000) {
        const remain = Math.max(0, 20000 - params.user.monthlyVirtualSpendCny) / 100;
        antiAddictionCheck = {
          ok: false,
          code: 'MINOR_MONTHLY_LIMIT',
          message: `防沉迷拦截：8–16周岁每月虚拟消费上限 ¥200.00（本月剩余额度 ¥${remain.toFixed(2)}）。`,
        };
      }
    } else if (params.user.ageGroup === 'AGE_16_18') {
      if (totalCnyMinor > 10000) {
        antiAddictionCheck = {
          ok: false,
          code: 'MINOR_SINGLE_LIMIT',
          message: '防沉迷拦截：16–18周岁未成年人单笔虚拟消费不得超过 ¥100.00。',
        };
      } else if (params.user.monthlyVirtualSpendCny + totalCnyMinor > 40000) {
        const remain = Math.max(0, 40000 - params.user.monthlyVirtualSpendCny) / 100;
        antiAddictionCheck = {
          ok: false,
          code: 'MINOR_MONTHLY_LIMIT',
          message: `防沉迷拦截：16–18周岁每月虚拟消费上限 ¥400.00（本月剩余额度 ¥${remain.toFixed(2)}）。`,
        };
      }
    }
  }

  return {
    site,
    currency,
    resolvedItems,
    hasVirtual,
    hasPhysical,
    hasCdk,
    subtotalMinor,
    discountMinor,
    shippingMinor,
    freeShippingApplied,
    shippingTemplate,
    taxMinor,
    taxRateBps,
    taxCountry,
    taxType: taxRow?.tax_type || 'NONE',
    totalMinor,
    appliedCoupon,
    address,
    binding,
    antiAddictionCheck,
  };
}

router.post('/orders/preview', requireAuth, async (req, res) => {
  const { items, userCouponId, addressId, bindingId, currency, countryCode } = req.body || {};
  const plan = await computeCheckoutPlan({
    user: req.user!,
    siteCode: req.siteCode,
    currency: currency || (req.siteCode === 'cn' ? 'CNY' : 'USD'),
    itemsInput: items || [],
    userCouponId,
    addressId,
    bindingId,
    countryCode,
    clientIp: req.clientIp,
  });
  if ('error' in plan) {
    res.status(400).json(plan);
    return;
  }
  res.json(plan);
});

router.post(
  '/orders',
  requireAuth,
  rateLimit({ windowMs: 60000, max: 20, keyPrefix: 'create_order' }),
  async (req, res) => {
    const {
      items,
      userCouponId,
      addressId,
      bindingId,
      currency,
      countryCode,
      paymentChannel,
      fromCart = false,
      captchaPassToken,
    } = req.body || {};

    const db = getDb();
    const idempotencyKey = String(req.headers['idempotency-key'] || req.body?.idempotencyKey || '').trim() || null;

    if (idempotencyKey) {
      const existing = (await db.prepare('SELECT * FROM orders WHERE idempotency_key = ?').get(idempotencyKey)) as any;
      if (existing) {
        res.status(200).json({ idempotent: true, order: await hydrateOrder(existing) });
        return;
      }
    }

    if (captchaPassToken && !consumeCaptchaPass(captchaPassToken)) {
      res.status(400).json({ error: 'CAPTCHA_INVALID', message: '行为验证码已失效，请重新拖动验证' });
      return;
    }

    const riskHit = (await db
      .prepare(
        `SELECT * FROM risk_blacklist WHERE active = 1 AND (
          (target_type = 'USER' AND target_value = ?) OR
          (target_type = 'IP' AND target_value = ?) OR
          (target_type = 'PHONE' AND target_value = ?)
        ) LIMIT 1`
      )
      .get(req.user!.id, req.clientIp, req.user!.phone || '__none__')) as any;
    if (riskHit) {
      res.status(403).json({
        error: 'RISK_BLACKLIST_BLOCKED',
        message: `订单触发风控拦截：${riskHit.reason}`,
      });
      return;
    }

    const plan = await computeCheckoutPlan({
      user: req.user!,
      siteCode: req.siteCode,
      currency: currency || (req.siteCode === 'cn' ? 'CNY' : 'USD'),
      itemsInput: items || [],
      userCouponId,
      addressId,
      bindingId,
      countryCode,
      clientIp: req.clientIp,
    });

    if ('error' in plan) {
      res.status(400).json(plan);
      return;
    }

    if (plan.hasVirtual && !plan.binding) {
      res.status(400).json({
        error: 'CHARACTER_BINDING_REQUIRED',
        message: '购买虚拟道具/礼包必须先绑定并确认接收游戏角色 UID',
      });
      return;
    }

    if (plan.binding) {
      const charBlocked = (await db
        .prepare(
          `SELECT reason FROM risk_blacklist WHERE active = 1 AND target_type = 'CHARACTER_UID' AND target_value = ?`
        )
        .get(plan.binding.character_uid)) as any;
      if (charBlocked) {
        res.status(403).json({ error: 'CHARACTER_BLOCKED', message: `该游戏角色被风控限制购买：${charBlocked.reason}` });
        return;
      }
    }

    if (plan.hasPhysical && !plan.address) {
      res.status(400).json({
        error: 'ADDRESS_REQUIRED',
        message: '购买实体周边请先选择或新增收货地址',
      });
      return;
    }

    if (!plan.antiAddictionCheck.ok) {
      res.status(403).json({
        error: plan.antiAddictionCheck.code,
        message: plan.antiAddictionCheck.message,
      });
      return;
    }

    const activeStatuses = `('PENDING_PAYMENT','PAID','FULFILLING','SHIPPED','COMPLETED','FULFILLMENT_FAILED')`;
    const oneDayAgoIso = new Date(Date.now() - 24 * 3600 * 1000).toISOString();

    for (const it of plan.resolvedItems) {
      const p = it.product;
      if (p.limitPerAccount > 0) {
        const r = (await db
          .prepare(
            `SELECT COALESCE(SUM(oi.quantity),0) as q FROM order_items oi JOIN orders o ON oi.order_id = o.id
             WHERE oi.product_id = ? AND o.user_id = ? AND o.status IN ${activeStatuses}`
          )
          .get(p.id, req.user!.id)) as { q: number };
        if (Number(r.q) + it.quantity > p.limitPerAccount) {
          res.status(400).json({
            error: 'LIMIT_PER_ACCOUNT',
            message: `商品【${p.title['zh-CN']}】每账号限购 ${p.limitPerAccount} 件（您已购 ${r.q} 件）`,
          });
          return;
        }
      }
      if (p.limitPerCharacter > 0 && plan.binding) {
        const r = (await db
          .prepare(
            `SELECT COALESCE(SUM(oi.quantity),0) as q FROM order_items oi JOIN orders o ON oi.order_id = o.id
             WHERE oi.product_id = ? AND o.game_binding_snapshot_json LIKE ? AND o.status IN ${activeStatuses}`
          )
          .get(p.id, `%"characterUid":"${plan.binding.character_uid}"%`)) as { q: number };
        if (Number(r.q) + it.quantity > p.limitPerCharacter) {
          res.status(400).json({
            error: 'LIMIT_PER_CHARACTER',
            message: `商品【${p.title['zh-CN']}】每游戏角色限购 ${p.limitPerCharacter} 件（角色 ${plan.binding.character_name} 已购 ${r.q} 件）`,
          });
          return;
        }
      }
      if (p.limitPerPhone > 0 && req.user!.phone) {
        const r = (await db
          .prepare(
            `SELECT COALESCE(SUM(oi.quantity),0) as q FROM order_items oi JOIN orders o ON oi.order_id = o.id
             WHERE oi.product_id = ? AND o.phone_snapshot = ? AND o.status IN ${activeStatuses}`
          )
          .get(p.id, req.user!.phone)) as { q: number };
        if (Number(r.q) + it.quantity > p.limitPerPhone) {
          res.status(400).json({
            error: 'LIMIT_PER_PHONE',
            message: `商品【${p.title['zh-CN']}】同手机号限购 ${p.limitPerPhone} 件`,
          });
          return;
        }
      }
      if (p.limitPerIp > 0) {
        const r = (await db
          .prepare(
            `SELECT COALESCE(SUM(oi.quantity),0) as q FROM order_items oi JOIN orders o ON oi.order_id = o.id
             WHERE oi.product_id = ? AND o.ip_address = ? AND o.status IN ${activeStatuses}
             AND o.created_at >= ?`
          )
          .get(p.id, req.clientIp, oneDayAgoIso)) as { q: number };
        if (Number(r.q) + it.quantity > p.limitPerIp) {
          res.status(400).json({
            error: 'LIMIT_PER_IP',
            message: `风控拦截：当前 IP 24小时内购买【${p.title['zh-CN']}】已达上限 ${p.limitPerIp} 件`,
          });
          return;
        }
      }
    }

    const orderId = `ord_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const orderNo = generateOrderNo(req.siteCode);
    const expiresAt = new Date(Date.now() + config.orderTimeoutMinutes * 60 * 1000).toISOString();

    const bindingSnapshot = plan.binding
      ? {
          gameId: plan.binding.game_id,
          serverId: plan.binding.server_id,
          serverName: plan.binding.server_name,
          characterUid: plan.binding.character_uid,
          characterName: plan.binding.character_name,
        }
      : null;

    const addressSnapshot = plan.address
      ? {
          recipientName: plan.address.recipient_name,
          phone: plan.address.phone,
          countryCode: plan.address.country_code,
          countryName: plan.address.country_name,
          stateProvince: plan.address.state_province,
          city: plan.address.city,
          district: plan.address.district,
          addressLine1: plan.address.address_line1,
          addressLine2: plan.address.address_line2,
          postalCode: plan.address.postal_code,
        }
      : null;

    try {
      await db.transaction(async (tx) => {
        for (const it of plan.resolvedItems) {
          const upd = await tx
            .prepare(
              `UPDATE product_skus SET stock = stock - ?, reserved_stock = reserved_stock + ? WHERE id = ? AND stock >= ?`
            )
            .run(it.quantity, it.quantity, it.sku.id, it.quantity);
          if (upd.changes === 0) {
            throw new Error(`库存并发扣减失败：${it.product.title['zh-CN']}`);
          }
        }

        await tx
          .prepare(`
            INSERT INTO orders (
              id, order_no, idempotency_key, user_id, site_code, currency, status, payment_status, fulfillment_status,
              has_virtual, has_physical, has_cdk, subtotal_minor, discount_minor, shipping_minor, tax_minor, tax_rate_bps,
              total_minor, coupon_id, user_coupon_id, game_binding_snapshot_json, address_snapshot_json,
              ip_address, phone_snapshot, payment_channel, expires_at
            ) VALUES (?, ?, ?, ?, ?, ?, 'PENDING_PAYMENT', 'UNPAID', 'PENDING', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `)
          .run(
            orderId,
            orderNo,
            idempotencyKey,
            req.user!.id,
            req.siteCode,
            plan.currency,
            plan.hasVirtual ? 1 : 0,
            plan.hasPhysical ? 1 : 0,
            plan.hasCdk ? 1 : 0,
            plan.subtotalMinor,
            plan.discountMinor,
            plan.shippingMinor,
            plan.taxMinor,
            plan.taxRateBps,
            plan.totalMinor,
            plan.appliedCoupon ? plan.appliedCoupon.coupon_id : null,
            plan.appliedCoupon ? plan.appliedCoupon.id : null,
            bindingSnapshot ? JSON.stringify(bindingSnapshot) : null,
            addressSnapshot ? JSON.stringify(addressSnapshot) : null,
            req.clientIp,
            req.user!.phone || '',
            String(paymentChannel || plan.site.paymentChannels[0] || 'wechat'),
            expiresAt
          );

        const insItem = tx.prepare(`
          INSERT INTO order_items (
            id, order_id, product_id, sku_id, product_type, title_snapshot, sku_name_snapshot, image_snapshot,
            unit_price_minor, quantity, total_minor, game_item_payload_json, issued_cdks_json, delivery_status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', 'PENDING')
        `);

        for (const it of plan.resolvedItems) {
          await insItem.run(
            `oi_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
            orderId,
            it.product.id,
            it.sku.id,
            it.product.productType,
            it.product.title['zh-CN'] || it.product.title['en-US'],
            it.sku.name['zh-CN'] || it.sku.name['en-US'],
            it.product.images[0] || '',
            it.unitPriceMinor,
            it.quantity,
            it.totalMinor,
            JSON.stringify(it.sku.gameItemPayload)
          );
        }

        if (plan.appliedCoupon) {
          await tx
            .prepare(`UPDATE user_coupons SET status = 'USED', order_id = ?, used_at = CURRENT_TIMESTAMP WHERE id = ?`)
            .run(orderId, plan.appliedCoupon.id);
        }

        if (fromCart) {
          const skuIds = plan.resolvedItems.map((it) => it.sku.id);
          const delCart = tx.prepare('DELETE FROM cart_items WHERE user_id = ? AND site_code = ? AND sku_id = ?');
          for (const sid of skuIds) await delCart.run(req.user!.id, req.siteCode, sid);
        }
      });
    } catch (err: any) {
      res.status(400).json({ error: 'ORDER_CREATE_FAILED', message: err?.message || '下单失败，请重试' });
      return;
    }

    const created = (await db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId)) as any;
    res.status(201).json({ order: await hydrateOrder(created) });
  }
);

export async function hydrateOrder(row: any) {
  const db = getDb();
  const items = ((await db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(row.id)) as any[]).map((it) => ({
    id: it.id,
    productId: it.product_id,
    skuId: it.sku_id,
    productType: it.product_type,
    title: it.title_snapshot,
    skuName: it.sku_name_snapshot,
    image: it.image_snapshot,
    unitPriceMinor: it.unit_price_minor,
    quantity: it.quantity,
    totalMinor: it.total_minor,
    gameItemPayload: JSON.parse(it.game_item_payload_json || '[]'),
    issuedCdks: JSON.parse(it.issued_cdks_json || '[]'),
    deliveryStatus: it.delivery_status,
  }));
  const payments = await db.prepare('SELECT * FROM payments WHERE order_id = ? ORDER BY created_at DESC').all(row.id);
  const refunds = await db.prepare('SELECT * FROM refunds WHERE order_id = ? ORDER BY created_at DESC').all(row.id);
  const jobs = await db.prepare('SELECT * FROM fulfillment_jobs WHERE order_id = ? ORDER BY created_at DESC').all(row.id);
  const invoice = (await db.prepare('SELECT * FROM invoices WHERE order_id = ?').get(row.id)) || null;

  return {
    id: row.id,
    orderNo: row.order_no,
    userId: row.user_id,
    siteCode: row.site_code,
    currency: row.currency,
    status: row.status,
    paymentStatus: row.payment_status,
    fulfillmentStatus: row.fulfillment_status,
    hasVirtual: Boolean(row.has_virtual),
    hasPhysical: Boolean(row.has_physical),
    hasCdk: Boolean(row.has_cdk),
    subtotalMinor: row.subtotal_minor,
    discountMinor: row.discount_minor,
    shippingMinor: row.shipping_minor,
    taxMinor: row.tax_minor,
    taxRateBps: row.tax_rate_bps,
    totalMinor: row.total_minor,
    gameBinding: row.game_binding_snapshot_json ? JSON.parse(row.game_binding_snapshot_json) : null,
    address: row.address_snapshot_json ? JSON.parse(row.address_snapshot_json) : null,
    shippingCarrier: row.shipping_carrier,
    trackingNo: row.tracking_no,
    trackingEvents: JSON.parse(row.tracking_events_json || '[]'),
    paymentChannel: row.payment_channel,
    adminNote: row.admin_note,
    expiresAt: row.expires_at,
    paidAt: row.paid_at,
    completedAt: row.completed_at,
    createdAt: row.created_at,
    items,
    payments,
    refunds,
    fulfillmentJobs: jobs,
    invoice,
  };
}

// --- 7. User Order Actions ---
router.get('/orders', requireAuth, async (req, res) => {
  const db = getDb();
  const { status } = req.query;
  const rows =
    status && status !== 'ALL'
      ? ((await db
          .prepare('SELECT * FROM orders WHERE user_id = ? AND status = ? ORDER BY created_at DESC')
          .all(req.user!.id, String(status))) as any[])
      : ((await db.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC').all(req.user!.id)) as any[]);
  res.json({ orders: await Promise.all(rows.map(hydrateOrder)) });
});

router.get('/orders/:orderNo', requireAuth, async (req, res) => {
  const db = getDb();
  const row = (await db
    .prepare('SELECT * FROM orders WHERE order_no = ? AND user_id = ?')
    .get(String(req.params.orderNo), req.user!.id)) as any;
  if (!row) {
    res.status(404).json({ error: 'ORDER_NOT_FOUND' });
    return;
  }
  res.json({ order: await hydrateOrder(row) });
});

router.post('/orders/:orderNo/cancel', requireAuth, async (req, res) => {
  const db = getDb();
  const row = (await db
    .prepare('SELECT * FROM orders WHERE order_no = ? AND user_id = ?')
    .get(String(req.params.orderNo), req.user!.id)) as any;
  if (!row) {
    res.status(404).json({ error: 'ORDER_NOT_FOUND' });
    return;
  }
  if (row.status !== 'PENDING_PAYMENT') {
    res.status(400).json({ error: 'CANNOT_CANCEL', message: '仅待支付订单可直接取消，已支付订单请申请售后退款' });
    return;
  }
  await db.prepare(`UPDATE orders SET status = 'CANCELLED', updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(row.id);
  const items = (await db.prepare('SELECT sku_id, quantity FROM order_items WHERE order_id = ?').all(row.id)) as any[];
  for (const it of items) {
    await db
      .prepare(
        `UPDATE product_skus SET stock = stock + ?, reserved_stock = CASE WHEN reserved_stock > ? THEN reserved_stock - ? ELSE 0 END WHERE id = ?`
      )
      .run(it.quantity, it.quantity, it.quantity, it.sku_id);
  }
  if (row.user_coupon_id) {
    await db
      .prepare(`UPDATE user_coupons SET status = 'UNUSED', order_id = NULL, used_at = NULL WHERE id = ?`)
      .run(row.user_coupon_id);
  }
  res.json({ ok: true });
});

router.post('/orders/:orderNo/refund', requireAuth, async (req, res) => {
  const { reason } = req.body || {};
  const db = getDb();
  const row = (await db
    .prepare('SELECT * FROM orders WHERE order_no = ? AND user_id = ?')
    .get(String(req.params.orderNo), req.user!.id)) as any;
  if (!row) {
    res.status(404).json({ error: 'ORDER_NOT_FOUND' });
    return;
  }
  if (row.payment_status !== 'PAID') {
    res.status(400).json({ error: 'NOT_PAID', message: '未支付或已退款订单不可重复申请' });
    return;
  }

  if (row.has_cdk && row.fulfillment_status === 'DELIVERED') {
    res.status(400).json({
      error: 'CDK_NON_REFUNDABLE',
      message: '数字卡密/激活码一经发放展示不支持自助退款，如有异常请提交客服工单核实。',
    });
    return;
  }
  if (row.has_virtual && !row.has_physical && row.fulfillment_status === 'DELIVERED') {
    res.status(400).json({
      error: 'VIRTUAL_DELIVERED_NON_REFUNDABLE',
      message: '虚拟道具已成功直发至游戏角色邮箱，不支持无理由自助退款；如遇未到账或异常请提交售后工单由客服核实处理。',
    });
    return;
  }

  const existing = await db
    .prepare(`SELECT id FROM refunds WHERE order_id = ? AND status IN ('PENDING_REVIEW','APPROVED','SUCCEEDED')`)
    .get(row.id);
  if (existing) {
    res.status(409).json({ error: 'REFUND_EXISTS', message: '该订单已存在处理中的退款申请' });
    return;
  }

  const payRow = (await db
    .prepare(`SELECT id FROM payments WHERE order_id = ? AND status = 'SUCCEEDED' LIMIT 1`)
    .get(row.id)) as any;
  const refundType = row.status === 'FULFILLMENT_FAILED' ? 'FULFILLMENT_FAIL' : 'RETURN_REFUND';
  const refNo = `REF${Date.now()}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  await db
    .prepare(`
      INSERT INTO refunds (id, refund_no, order_id, order_no, payment_id, user_id, amount_minor, currency, reason, refund_type, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_REVIEW')
    `)
    .run(
      `ref_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      refNo,
      row.id,
      row.order_no,
      payRow?.id || null,
      req.user!.id,
      row.total_minor,
      row.currency,
      String(reason || '用户申请售后退款').trim(),
      refundType
    );

  await db.prepare(`UPDATE orders SET status = 'REFUNDING', updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(row.id);
  res.status(201).json({ ok: true, refundNo: refNo });
});

router.post('/orders/:orderNo/redeliver-request', requireAuth, async (req, res) => {
  const db = getDb();
  const row = (await db
    .prepare('SELECT * FROM orders WHERE order_no = ? AND user_id = ?')
    .get(String(req.params.orderNo), req.user!.id)) as any;
  if (!row) {
    res.status(404).json({ error: 'ORDER_NOT_FOUND' });
    return;
  }
  if (row.status !== 'FULFILLMENT_FAILED') {
    res.status(400).json({ error: 'NOT_FAILED', message: '当前订单无需补发' });
    return;
  }
  const result = await manualRedeliverOrder(row.id, { id: req.user!.id, name: req.user!.nickname, role: 'CUSTOMER' }, true);
  res.json(result);
});

router.post('/orders/:orderNo/invoice', requireAuth, async (req, res) => {
  const { invoiceType = 'PERSONAL', title, taxId = '', email } = req.body || {};
  const db = getDb();
  const row = (await db
    .prepare('SELECT * FROM orders WHERE order_no = ? AND user_id = ?')
    .get(String(req.params.orderNo), req.user!.id)) as any;
  if (!row || row.payment_status !== 'PAID') {
    res.status(400).json({ error: 'INVALID_ORDER', message: '仅已支付订单支持申请发票/收据' });
    return;
  }
  const existing = await db.prepare('SELECT id FROM invoices WHERE order_id = ?').get(row.id);
  if (existing) {
    res.status(409).json({ error: 'INVOICE_EXISTS', message: '该订单已提交过发票申请' });
    return;
  }
  const invNo = `INV${Date.now()}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  await db
    .prepare(`
      INSERT INTO invoices (id, invoice_no, order_id, order_no, user_id, site_code, invoice_type, title, tax_id, email, amount_minor, currency, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'REQUESTED')
    `)
    .run(
      `inv_${Date.now()}`,
      invNo,
      row.id,
      row.order_no,
      req.user!.id,
      row.site_code,
      String(invoiceType),
      String(title || req.user!.nickname),
      String(taxId),
      String(email || req.user!.email || 'receipt@bangdream-shop.local'),
      row.total_minor,
      row.currency
    );
  res.status(201).json({ ok: true, invoiceNo: invNo });
});

// --- 8. Customer Support Tickets (PRD 4.1.6) ---
router.get('/tickets', requireAuth, async (req, res) => {
  const db = getDb();
  const rows = (await db.prepare('SELECT * FROM tickets WHERE user_id = ? ORDER BY updated_at DESC').all(req.user!.id)) as any[];
  const tickets = await Promise.all(
    rows.map(async (t) => ({
      ...t,
      messages: await db.prepare('SELECT * FROM ticket_messages WHERE ticket_id = ? ORDER BY created_at ASC').all(t.id),
    }))
  );
  res.json({ tickets });
});

router.post('/tickets', requireAuth, async (req, res) => {
  const { orderNo, category = 'ORDER', subject, content } = req.body || {};
  if (!subject || !content) {
    res.status(400).json({ error: 'INVALID_TICKET', message: '请填写工单标题与详细问题描述' });
    return;
  }
  const db = getDb();
  const orderRow = orderNo
    ? ((await db.prepare('SELECT id, order_no FROM orders WHERE order_no = ?').get(String(orderNo))) as any)
    : null;
  const id = `tkt_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const ticketNo = `TK${Date.now().toString().slice(-8)}`;
  await db
    .prepare(`
      INSERT INTO tickets (id, ticket_no, user_id, order_id, order_no, site_code, category, subject, status, priority)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?)
    `)
    .run(
      id,
      ticketNo,
      req.user!.id,
      orderRow?.id || null,
      orderRow?.order_no || (orderNo ? String(orderNo) : null),
      req.siteCode,
      String(category),
      String(subject).trim(),
      category === 'DELIVERY' || category === 'REFUND' ? 'HIGH' : 'NORMAL'
    );
  await db
    .prepare(`
      INSERT INTO ticket_messages (id, ticket_id, sender_id, sender_name, sender_role, content)
      VALUES (?, ?, ?, ?, 'USER', ?)
    `)
    .run(`tmsg_${Date.now()}`, id, req.user!.id, req.user!.nickname, String(content).trim());

  res.status(201).json({ ok: true, id, ticketNo });
});

router.post('/tickets/:id/messages', requireAuth, async (req, res) => {
  const { content } = req.body || {};
  if (!content || !String(content).trim()) {
    res.status(400).json({ error: 'EMPTY_MESSAGE' });
    return;
  }
  const db = getDb();
  const tkt = (await db
    .prepare('SELECT * FROM tickets WHERE id = ? AND user_id = ?')
    .get(String(req.params.id), req.user!.id)) as any;
  if (!tkt) {
    res.status(404).json({ error: 'TICKET_NOT_FOUND' });
    return;
  }
  await db
    .prepare(`
      INSERT INTO ticket_messages (id, ticket_id, sender_id, sender_name, sender_role, content)
      VALUES (?, ?, ?, ?, 'USER', ?)
    `)
    .run(`tmsg_${Date.now()}`, tkt.id, req.user!.id, req.user!.nickname, String(content).trim());
  await db.prepare(`UPDATE tickets SET status = 'OPEN', updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(tkt.id);
  res.status(201).json({ ok: true });
});

export default router;
