import crypto from 'crypto';
import { getDb, writeAuditLog } from '../db';
import { encryptSecret, generateCode, hashPassword, maskCdk, maskEmail, maskPhone } from '../security';
import { createAsyncRouter, requirePermission, requireStaff } from '../middleware';
import { hydrateOrder, hydrateProduct } from './store';
import { generateTrackingTimeline, manualRedeliverOrder } from '../services/fulfillment';

const router = createAsyncRouter();
router.use(requireStaff);

// --- 1. Dashboard Analytics (PRD 4.2 数据看板) ---
router.get('/dashboard', requirePermission('dashboard:read'), async (_req, res) => {
  const db = getDb();
  const currencies = (await db.prepare('SELECT code, rate_to_usd, decimals FROM currencies').all()) as any[];
  const rateMap = new Map(currencies.map((c) => [c.code, c]));

  const toCnyMajor = (minor: number, currency: string) => {
    const cfg = rateMap.get(currency) || { rate_to_usd: 1, decimals: 2 };
    const cnyCfg = rateMap.get('CNY') || { rate_to_usd: 7.2, decimals: 2 };
    const major = cfg.decimals === 0 ? minor : minor / Math.pow(10, cfg.decimals);
    return (major / cfg.rate_to_usd) * cnyCfg.rate_to_usd;
  };

  const orders = (await db.prepare('SELECT * FROM orders').all()) as any[];
  const paidOrders = orders.filter((o) => o.payment_status === 'PAID');
  const gmvCny = paidOrders.reduce((acc, o) => acc + toCnyMajor(o.total_minor, o.currency), 0);
  const cnGmv = paidOrders
    .filter((o) => o.site_code === 'cn')
    .reduce((acc, o) => acc + toCnyMajor(o.total_minor, o.currency), 0);
  const glGmv = paidOrders
    .filter((o) => o.site_code === 'global')
    .reduce((acc, o) => acc + toCnyMajor(o.total_minor, o.currency), 0);

  const payments = (await db.prepare('SELECT status FROM payments').all()) as any[];
  const paySucceeded = payments.filter((p) => p.status === 'SUCCEEDED').length;
  const payRate = payments.length > 0 ? Math.round((paySucceeded / payments.length) * 1000) / 10 : 100;

  const jobs = (await db.prepare('SELECT status FROM fulfillment_jobs').all()) as any[];
  const jobOk = jobs.filter((j) => j.status === 'SUCCEEDED').length;
  const deliveryRate = jobs.length > 0 ? Math.round((jobOk / jobs.length) * 1000) / 10 : 100;

  const openTickets = Number(
    ((await db.prepare(`SELECT COUNT(*) as c FROM tickets WHERE status IN ('OPEN','IN_PROGRESS')`).get()) as any).c
  );
  const pendingRefunds = Number(
    ((await db.prepare(`SELECT COUNT(*) as c FROM refunds WHERE status = 'PENDING_REVIEW'`).get()) as any).c
  );
  const failedDeliveries = Number(
    ((await db.prepare(`SELECT COUNT(*) as c FROM orders WHERE status = 'FULFILLMENT_FAILED'`).get()) as any).c
  );
  const userCount = Number(
    ((await db.prepare(`SELECT COUNT(*) as c FROM users WHERE role = 'CUSTOMER'`).get()) as any).c
  );

  const trend: Array<{ date: string; gmvCny: number; orders: number }> = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400 * 1000);
    const dayStr = d.toISOString().slice(0, 10);
    const dayOrders = paidOrders.filter((o) => String(o.created_at).slice(0, 10) === dayStr);
    trend.push({
      date: dayStr.slice(5),
      gmvCny: Math.round(dayOrders.reduce((acc, o) => acc + toCnyMajor(o.total_minor, o.currency), 0) * 100) / 100,
      orders: dayOrders.length,
    });
  }

  const topProducts = ((await db
    .prepare(`SELECT id, title_json, product_type, sales_count FROM products ORDER BY sales_count DESC LIMIT 6`)
    .all()) as any[]).map((p) => ({
    id: p.id,
    title: JSON.parse(p.title_json)['zh-CN'],
    productType: p.product_type,
    salesCount: p.sales_count,
  }));

  res.json({
    kpis: {
      gmvCny: Math.round(gmvCny * 100) / 100,
      cnGmvCny: Math.round(cnGmv * 100) / 100,
      globalGmvCny: Math.round(glGmv * 100) / 100,
      totalOrders: orders.length,
      paidOrders: paidOrders.length,
      conversionRate: orders.length > 0 ? Math.round((paidOrders.length / orders.length) * 1000) / 10 : 0,
      aovCny: paidOrders.length > 0 ? Math.round((gmvCny / paidOrders.length) * 100) / 100 : 0,
      paymentSuccessRate: payRate,
      virtualDeliveryRate: deliveryRate,
      totalCustomers: userCount,
      openTickets,
      pendingRefunds,
      failedDeliveries,
    },
    trend,
    topProducts,
  });
});

// --- 2. Products, SKUs & CDK Inventory Management ---
router.get('/products', requirePermission('products:manage'), async (_req, res) => {
  const db = getDb();
  const rows = (await db.prepare('SELECT * FROM products ORDER BY sort_order ASC, created_at DESC').all()) as any[];
  res.json({ products: await Promise.all(rows.map((r) => hydrateProduct(r, true))) });
});

router.post('/products', requirePermission('products:manage'), async (req, res) => {
  const b = req.body || {};
  const db = getDb();
  const id = `prod_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const slug = String(b.slug || `item-${Date.now()}`).toLowerCase().replace(/[^a-z0-9-]/g, '-');
  const catMap: Record<string, string> = {
    VIRTUAL_ITEM: 'cat_virtual',
    BUNDLE: 'cat_bundle',
    PHYSICAL: 'cat_physical',
    CDK: 'cat_cdk',
  };
  const productType = b.productType || 'VIRTUAL_ITEM';

  await db
    .prepare(`
      INSERT INTO products (
        id, slug, product_type, category_id, game_id, band_code, site_scope, title_json, subtitle_json,
        description_json, usage_guide_json, delivery_info_json, faq_json, images_json, tags_json,
        is_flash_sale, flash_sale_end_at, limit_per_account, limit_per_character, limit_per_phone,
        limit_per_ip, refundable_policy, status, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      id,
      slug,
      productType,
      b.categoryId || catMap[productType] || 'cat_virtual',
      b.gameId || 'game_garupa',
      b.bandCode || 'ALL_BANDS',
      b.siteScope || 'BOTH',
      JSON.stringify(b.title || { 'zh-CN': 'BanG Dream! 新品上架', 'en-US': 'BanG Dream! New Item' }),
      JSON.stringify(b.subtitle || { 'zh-CN': '官方直营正版商品 · 极速履约', 'en-US': 'Official Direct Item' }),
      JSON.stringify(b.description || { 'zh-CN': '《BanG Dream! 少女乐团派对!》官方直营正版商品。', 'en-US': 'Official BanG Dream! store direct item.' }),
      JSON.stringify(b.usageGuide || { 'zh-CN': '下单支付后按商品形态自动直发礼物箱或现货快递发出。', 'en-US': 'Automatically fulfilled after payment.' }),
      JSON.stringify(b.deliveryInfo || { 'zh-CN': '支持官方直发/快递配送与完善售后保障。', 'en-US': 'Official fulfillment & after-sales support.' }),
      JSON.stringify(b.faq || []),
      JSON.stringify(
        b.images?.length
          ? b.images
          : [
              productType === 'PHYSICAL'
                ? '/assets/studio-badges.jpg'
                : productType === 'CDK'
                ? '/assets/prod-cdk-monthly.jpg'
                : '/assets/prod-star-gems.jpg',
            ]
      ),
      JSON.stringify(b.tags || ['新品上架']),
      b.isFlashSale ? 1 : 0,
      b.flashSaleEndAt || null,
      Number(b.limitPerAccount || 0),
      Number(b.limitPerCharacter || 0),
      Number(b.limitPerPhone || 0),
      Number(b.limitPerIp || 0),
      b.refundablePolicy || (productType === 'PHYSICAL' ? 'STANDARD_7D' : 'VIRTUAL_FAIL_ONLY'),
      b.status || 'ACTIVE',
      Number(b.sortOrder || 50)
    );

  const skusInput =
    Array.isArray(b.skus) && b.skus.length > 0
      ? b.skus
      : [
          {
            skuCode: `SKU-${Date.now().toString().slice(-6)}`,
            name: { 'zh-CN': '默认规格', 'en-US': 'Standard' },
            prices: { CNY: Number(b.priceCnyMinor || 6800), USD: Number(b.priceUsdMinor || 999) },
            originalPrices: {
              CNY: Number(b.originalPriceCnyMinor || b.priceCnyMinor || 6800),
              USD: Number(b.originalPriceUsdMinor || b.priceUsdMinor || 999),
            },
            stock: Number(b.stock || 100),
            gameItemPayload:
              productType === 'VIRTUAL_ITEM' || productType === 'BUNDLE'
                ? [{ itemCode: 'ITEM_CUSTOM_01', itemName: b.title || { 'zh-CN': '虚拟道具', 'en-US': 'Virtual Item' }, quantity: 1 }]
                : [],
          },
        ];

  const insSku = db.prepare(`
    INSERT INTO product_skus (id, product_id, sku_code, name_json, attributes_json, prices_json, original_prices_json, stock, weight_grams, game_item_payload_json, status)
    VALUES (?, ?, ?, ?, '{}', ?, ?, ?, ?, ?, 'ACTIVE')
  `);
  for (const s of skusInput) {
    await insSku.run(
      `sku_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      id,
      s.skuCode || `SKU-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      JSON.stringify(s.name || { 'zh-CN': '标准版', 'en-US': 'Standard' }),
      JSON.stringify(s.prices || { CNY: 6800, USD: 999 }),
      JSON.stringify(s.originalPrices || s.prices || { CNY: 6800, USD: 999 }),
      Number(s.stock ?? 100),
      Number(s.weightGrams || 0),
      JSON.stringify(s.gameItemPayload || [])
    );
  }

  await writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.nickname,
    actorRole: req.user!.role,
    action: 'PRODUCT_CREATE',
    module: 'PRODUCTS',
    targetId: id,
    summary: `创建商品 [${b.title?.['zh-CN'] || slug}] (${productType})`,
    ipAddress: req.clientIp,
  });

  const created = await db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  res.status(201).json({ product: await hydrateProduct(created, true) });
});

router.put('/products/:id', requirePermission('products:manage'), async (req, res) => {
  const b = req.body || {};
  const db = getDb();
  const existing = (await db.prepare('SELECT * FROM products WHERE id = ?').get(String(req.params.id))) as any;
  if (!existing) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }

  await db
    .prepare(`
      UPDATE products SET
        status = ?, site_scope = ?, is_flash_sale = ?, limit_per_account = ?, limit_per_character = ?,
        limit_per_phone = ?, limit_per_ip = ?, title_json = ?, subtitle_json = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `)
    .run(
      b.status ?? existing.status,
      b.siteScope ?? existing.site_scope,
      b.isFlashSale !== undefined ? (b.isFlashSale ? 1 : 0) : existing.is_flash_sale,
      b.limitPerAccount ?? existing.limit_per_account,
      b.limitPerCharacter ?? existing.limit_per_character,
      b.limitPerPhone ?? existing.limit_per_phone,
      b.limitPerIp ?? existing.limit_per_ip,
      b.title ? JSON.stringify(b.title) : existing.title_json,
      b.subtitle ? JSON.stringify(b.subtitle) : existing.subtitle_json,
      existing.id
    );

  if (Array.isArray(b.skus)) {
    for (const s of b.skus) {
      if (s.id) {
        await db
          .prepare(`UPDATE product_skus SET prices_json = ?, original_prices_json = ?, stock = ?, status = ? WHERE id = ?`)
          .run(
            JSON.stringify(s.prices),
            JSON.stringify(s.originalPrices || s.prices),
            Number(s.stock),
            s.status || 'ACTIVE',
            s.id
          );
      }
    }
  }

  await writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.nickname,
    actorRole: req.user!.role,
    action: 'PRODUCT_UPDATE',
    module: 'PRODUCTS',
    targetId: existing.id,
    summary: `更新商品 [${existing.slug}] 状态=${b.status ?? existing.status}`,
    ipAddress: req.clientIp,
  });

  res.json({ product: await hydrateProduct(await db.prepare('SELECT * FROM products WHERE id = ?').get(existing.id), true) });
});

// Batch import/generate CDK codes into encrypted CDK pool
router.post('/skus/:skuId/cdks', requirePermission('products:manage'), async (req, res) => {
  const { count = 10, prefix = 'AGCD', codes } = req.body || {};
  const db = getDb();
  const sku = (await db.prepare('SELECT * FROM product_skus WHERE id = ?').get(String(req.params.skuId))) as any;
  if (!sku) {
    res.status(404).json({ error: 'SKU_NOT_FOUND' });
    return;
  }

  const batchNo = `BATCH-${Date.now()}`;
  const list: string[] =
    Array.isArray(codes) && codes.length > 0
      ? codes.map((c: string) => String(c).trim()).filter(Boolean)
      : Array.from({ length: Math.min(200, Math.max(1, Number(count))) }, () =>
          generateCode(String(prefix).slice(0, 4).toUpperCase(), 3)
        );

  const ins = db.prepare(
    `INSERT INTO cdk_inventory (id, sku_id, code_encrypted, code_masked, batch_no, status) VALUES (?, ?, ?, ?, ?, 'AVAILABLE')`
  );
  for (const plain of list) {
    await ins.run(
      `cdk_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      sku.id,
      encryptSecret(plain),
      maskCdk(plain),
      batchNo
    );
  }
  await db.prepare('UPDATE product_skus SET stock = stock + ? WHERE id = ?').run(list.length, sku.id);

  await writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.nickname,
    actorRole: req.user!.role,
    action: 'CDK_POOL_IMPORT',
    module: 'PRODUCTS',
    targetId: sku.sku_code,
    summary: `向卡密池 [${sku.sku_code}] 加密导入 ${list.length} 枚卡密 (批次 ${batchNo})`,
    ipAddress: req.clientIp,
  });

  res.status(201).json({ ok: true, importedCount: list.length, batchNo });
});

// --- 3. Games Integration & Built-in Game Server Sandbox ---
router.get('/games', requirePermission('games:manage'), async (_req, res) => {
  const db = getDb();
  const games = ((await db.prepare('SELECT * FROM games').all()) as any[]).map((g) => ({
    id: g.id,
    code: g.code,
    name: JSON.parse(g.name_json),
    webhookUrl: g.webhook_url,
    webhookSecretMasked: `${String(g.webhook_secret).slice(0, 4)}****${String(g.webhook_secret).slice(-4)}`,
    servers: JSON.parse(g.servers_json),
    sandboxFailRate: g.sandbox_fail_rate,
    status: g.status,
  }));
  const characters = await db.prepare('SELECT * FROM game_characters ORDER BY game_id, server_id').all();
  const mailbox = await db.prepare('SELECT * FROM game_mailbox ORDER BY delivered_at DESC LIMIT 50').all();
  res.json({ games, characters, mailbox });
});

router.put('/games/:id', requirePermission('games:manage'), async (req, res) => {
  const { webhookUrl, sandboxFailRate, status } = req.body || {};
  const db = getDb();
  const g = (await db.prepare('SELECT * FROM games WHERE id = ?').get(String(req.params.id))) as any;
  if (!g) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  await db
    .prepare('UPDATE games SET webhook_url = ?, sandbox_fail_rate = ?, status = ? WHERE id = ?')
    .run(
      webhookUrl ?? g.webhook_url,
      Math.max(0, Math.min(100, Number(sandboxFailRate ?? g.sandbox_fail_rate))),
      status ?? g.status,
      g.id
    );
  await writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.nickname,
    actorRole: req.user!.role,
    action: 'GAME_CONFIG_UPDATE',
    module: 'GAMES',
    targetId: g.code,
    summary: `更新游戏 [${g.code}] Webhook/沙盒故障率=${sandboxFailRate ?? g.sandbox_fail_rate}%`,
    ipAddress: req.clientIp,
  });
  res.json({ ok: true });
});

// --- 4. Orders Management ---
router.get('/orders', requirePermission('orders:read'), async (req, res) => {
  const db = getDb();
  const { status, site, q } = req.query;
  const conds: string[] = ['1=1'];
  const params: any[] = [];
  if (status && status !== 'ALL') {
    conds.push('o.status = ?');
    params.push(String(status));
  }
  if (site && site !== 'ALL') {
    conds.push('o.site_code = ?');
    params.push(String(site));
  }
  if (q && String(q).trim()) {
    const like = `%${String(q).trim()}%`;
    conds.push('(o.order_no LIKE ? OR o.game_binding_snapshot_json LIKE ? OR u.nickname LIKE ? OR u.email LIKE ?)');
    params.push(like, like, like, like);
  }
  const rows = (await db
    .prepare(
      `SELECT o.*, u.nickname as user_nickname, u.email as user_email, u.phone as user_phone
       FROM orders o
       JOIN users u ON o.user_id = u.id
       WHERE ${conds.join(' AND ')}
       ORDER BY o.created_at DESC
       LIMIT 100`
    )
    .all(...params)) as any[];

  const hydrated = await Promise.all(
    rows.map(async (r) => ({
      ...(await hydrateOrder(r)),
      userNickname: r.user_nickname,
      userEmailMasked: maskEmail(r.user_email),
      userPhoneMasked: maskPhone(r.user_phone),
    }))
  );
  res.json({ orders: hydrated });
});

router.patch('/orders/:id/ship', requirePermission('orders:ship'), async (req, res) => {
  const { carrier, trackingNo } = req.body || {};
  if (!carrier || !trackingNo) {
    res.status(400).json({ error: 'INVALID_SHIPPING', message: '请填写物流公司与运单号' });
    return;
  }
  const db = getDb();
  const ord = (await db.prepare('SELECT * FROM orders WHERE id = ?').get(String(req.params.id))) as any;
  if (!ord) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  const events = generateTrackingTimeline(String(carrier), String(trackingNo), ord.site_code);
  await db
    .prepare(`
      UPDATE orders
      SET status = 'SHIPPED', fulfillment_status = 'DELIVERED', shipping_carrier = ?, tracking_no = ?,
          tracking_events_json = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `)
    .run(String(carrier), String(trackingNo), JSON.stringify(events), ord.id);
  await db
    .prepare(`UPDATE order_items SET delivery_status = 'DELIVERED' WHERE order_id = ? AND product_type = 'PHYSICAL'`)
    .run(ord.id);

  await writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.nickname,
    actorRole: req.user!.role,
    action: 'ORDER_SHIP',
    module: 'ORDERS',
    targetId: ord.order_no,
    summary: `实体订单 ${ord.order_no} 发货：${carrier} / ${trackingNo}`,
    ipAddress: req.clientIp,
  });
  res.json({ ok: true, trackingEvents: events });
});

router.patch('/orders/:id/address', requirePermission('orders:address'), async (req, res) => {
  const { recipientName, phone, stateProvince, city, district, addressLine1, postalCode } = req.body || {};
  const db = getDb();
  const ord = (await db.prepare('SELECT * FROM orders WHERE id = ?').get(String(req.params.id))) as any;
  if (!ord) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  if (ord.status === 'SHIPPED' || ord.status === 'COMPLETED') {
    res.status(400).json({ error: 'ALREADY_SHIPPED', message: '已发货订单不可直接改址' });
    return;
  }
  const current = ord.address_snapshot_json ? JSON.parse(ord.address_snapshot_json) : {};
  const updated = {
    ...current,
    recipientName: recipientName ?? current.recipientName,
    phone: phone ?? current.phone,
    stateProvince: stateProvince ?? current.stateProvince,
    city: city ?? current.city,
    district: district ?? current.district,
    addressLine1: addressLine1 ?? current.addressLine1,
    postalCode: postalCode ?? current.postalCode,
  };
  await db
    .prepare('UPDATE orders SET address_snapshot_json = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
    .run(JSON.stringify(updated), ord.id);
  await writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.nickname,
    actorRole: req.user!.role,
    action: 'ORDER_ADDRESS_EDIT',
    module: 'ORDERS',
    targetId: ord.order_no,
    summary: `客服修改订单 ${ord.order_no} 收货地址`,
    ipAddress: req.clientIp,
  });
  res.json({ ok: true, address: updated });
});

router.patch('/orders/:id/note', requirePermission('orders:read'), async (req, res) => {
  const db = getDb();
  await db
    .prepare('UPDATE orders SET admin_note = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
    .run(String(req.body?.note || ''), String(req.params.id));
  res.json({ ok: true });
});

router.post('/orders/:id/cancel', requirePermission('orders:read'), async (req, res) => {
  const db = getDb();
  const ord = (await db.prepare('SELECT * FROM orders WHERE id = ?').get(String(req.params.id))) as any;
  if (!ord) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  if (ord.status !== 'PENDING_PAYMENT') {
    res.status(400).json({ error: 'CANNOT_CANCEL', message: '仅待支付订单可直接取消，已支付请走退款审核' });
    return;
  }
  await db
    .prepare(`UPDATE orders SET status = 'CANCELLED', admin_note = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`)
    .run(String(req.body?.reason || '运营后台取消订单'), ord.id);
  const items = (await db.prepare('SELECT sku_id, quantity FROM order_items WHERE order_id = ?').all(ord.id)) as any[];
  for (const it of items) {
    await db
      .prepare(
        `UPDATE product_skus SET stock = stock + ?, reserved_stock = CASE WHEN reserved_stock > ? THEN reserved_stock - ? ELSE 0 END WHERE id = ?`
      )
      .run(it.quantity, it.quantity, it.quantity, it.sku_id);
  }
  if (ord.user_coupon_id) {
    await db
      .prepare(`UPDATE user_coupons SET status = 'UNUSED', order_id = NULL, used_at = NULL WHERE id = ?`)
      .run(ord.user_coupon_id);
  }
  await writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.nickname,
    actorRole: req.user!.role,
    action: 'ORDER_ADMIN_CANCEL',
    module: 'ORDERS',
    targetId: ord.order_no,
    summary: `后台取消未支付订单 ${ord.order_no} 并释放库存`,
    ipAddress: req.clientIp,
  });
  res.json({ ok: true });
});

router.post('/orders/:id/redeliver', requirePermission('orders:redeliver'), async (req, res) => {
  const result = await manualRedeliverOrder(
    String(req.params.id),
    { id: req.user!.id, name: req.user!.nickname, role: req.user!.role },
    true
  );
  res.json(result);
});

router.post('/refunds/:id/review', requirePermission('orders:refund'), async (req, res) => {
  const { decision, reviewNote = '' } = req.body || {};
  const db = getDb();
  const ref = (await db.prepare('SELECT * FROM refunds WHERE id = ?').get(String(req.params.id))) as any;
  if (!ref || ref.status !== 'PENDING_REVIEW') {
    res.status(400).json({ error: 'INVALID_REFUND_STATE', message: '退款单不存在或已审核' });
    return;
  }

  if (decision === 'APPROVE') {
    const gwRefundNo = `GWREF${Date.now()}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    await db
      .prepare(`
        UPDATE refunds SET status = 'SUCCEEDED', reviewed_by = ?, review_note = ?, gateway_refund_no = ?, processed_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `)
      .run(req.user!.nickname, String(reviewNote), gwRefundNo, ref.id);
    await db
      .prepare(`UPDATE orders SET status = 'REFUNDED', payment_status = 'REFUNDED', updated_at = CURRENT_TIMESTAMP WHERE id = ?`)
      .run(ref.order_id);

    await writeAuditLog({
      actorId: req.user!.id,
      actorName: req.user!.nickname,
      actorRole: req.user!.role,
      action: 'REFUND_APPROVED',
      module: 'FINANCE',
      targetId: ref.refund_no,
      summary: `审核通过退款单 ${ref.refund_no} (订单 ${ref.order_no})，原路退款流水 ${gwRefundNo}`,
      ipAddress: req.clientIp,
    });
    res.json({ ok: true, status: 'SUCCEEDED', gatewayRefundNo: gwRefundNo });
  } else {
    await db
      .prepare(`
        UPDATE refunds SET status = 'REJECTED', reviewed_by = ?, review_note = ?, processed_at = CURRENT_TIMESTAMP WHERE id = ?
      `)
      .run(req.user!.nickname, String(reviewNote || '不符合退款条件'), ref.id);
    const ord = (await db.prepare('SELECT * FROM orders WHERE id = ?').get(ref.order_id)) as any;
    const restoredStatus = ord.tracking_no ? 'SHIPPED' : ord.fulfillment_status === 'DELIVERED' ? 'COMPLETED' : 'PAID';
    await db.prepare(`UPDATE orders SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(restoredStatus, ref.order_id);
    await writeAuditLog({
      actorId: req.user!.id,
      actorName: req.user!.nickname,
      actorRole: req.user!.role,
      action: 'REFUND_REJECTED',
      module: 'FINANCE',
      targetId: ref.refund_no,
      summary: `驳回退款单 ${ref.refund_no}：${reviewNote}`,
      ipAddress: req.clientIp,
    });
    res.json({ ok: true, status: 'REJECTED' });
  }
});

// --- 5. Finance, Reconciliation & Invoices ---
router.get('/finance/summary', requirePermission('finance:read'), async (_req, res) => {
  const db = getDb();
  const payments = (await db.prepare('SELECT * FROM payments ORDER BY created_at DESC LIMIT 100').all()) as any[];
  const refunds = (await db.prepare('SELECT * FROM refunds ORDER BY created_at DESC LIMIT 100').all()) as any[];
  const invoices = (await db.prepare('SELECT * FROM invoices ORDER BY created_at DESC LIMIT 100').all()) as any[];

  const reconMap = new Map<
    string,
    { siteCode: string; channel: string; currency: string; paidCount: number; paidMinor: number; refundCount: number; refundMinor: number }
  >();
  for (const p of payments) {
    if (p.status !== 'SUCCEEDED' && p.status !== 'DUPLICATE_REFUNDED') continue;
    const key = `${p.site_code}:${p.channel}:${p.currency}`;
    if (!reconMap.has(key)) {
      reconMap.set(key, {
        siteCode: p.site_code,
        channel: p.channel,
        currency: p.currency,
        paidCount: 0,
        paidMinor: 0,
        refundCount: 0,
        refundMinor: 0,
      });
    }
    const bucket = reconMap.get(key)!;
    bucket.paidCount++;
    bucket.paidMinor += Number(p.amount_minor);
  }
  for (const r of refunds) {
    if (r.status !== 'SUCCEEDED') continue;
    const pRow = r.payment_id
      ? ((await db.prepare('SELECT site_code, channel FROM payments WHERE id = ?').get(r.payment_id)) as any)
      : null;
    const key = `${pRow?.site_code || 'cn'}:${pRow?.channel || 'unknown'}:${r.currency}`;
    if (!reconMap.has(key)) {
      reconMap.set(key, {
        siteCode: pRow?.site_code || 'cn',
        channel: pRow?.channel || 'unknown',
        currency: r.currency,
        paidCount: 0,
        paidMinor: 0,
        refundCount: 0,
        refundMinor: 0,
      });
    }
    const bucket = reconMap.get(key)!;
    bucket.refundCount++;
    bucket.refundMinor += Number(r.amount_minor);
  }

  res.json({
    payments,
    refunds,
    invoices,
    reconciliation: Array.from(reconMap.values()),
  });
});

router.get('/finance/export', requirePermission('finance:export'), async (req, res) => {
  const db = getDb();
  const payments = (await db.prepare('SELECT * FROM payments ORDER BY created_at DESC').all()) as any[];
  const header = 'payment_no,order_no,site_code,channel,currency,amount_minor,status,gateway_trade_no,sig_valid,paid_at';
  const lines = payments.map((p) =>
    [
      p.payment_no,
      p.order_no,
      p.site_code,
      p.channel,
      p.currency,
      p.amount_minor,
      p.status,
      p.gateway_trade_no || '',
      p.callback_signature_valid,
      p.paid_at || '',
    ]
      .map((v) => `"${String(v).replace(/"/g, '""')}"`)
      .join(',')
  );

  await writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.nickname,
    actorRole: req.user!.role,
    action: 'FINANCE_RECON_EXPORT',
    module: 'FINANCE',
    targetId: 'reconciliation.csv',
    summary: `导出财务支付对账单 CSV（共 ${payments.length} 条流水）`,
    ipAddress: req.clientIp,
  });

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="bangdream-reconciliation-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send('\uFEFF' + [header, ...lines].join('\n'));
});

router.patch('/invoices/:id', requirePermission('finance:invoice'), async (req, res) => {
  const { status } = req.body || {};
  const db = getDb();
  await db
    .prepare(
      `UPDATE invoices SET status = ?, issued_at = CASE WHEN ? = 'ISSUED' THEN CURRENT_TIMESTAMP ELSE issued_at END WHERE id = ?`
    )
    .run(String(status || 'ISSUED'), String(status || 'ISSUED'), String(req.params.id));
  await writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.nickname,
    actorRole: req.user!.role,
    action: 'INVOICE_UPDATE',
    module: 'FINANCE',
    targetId: String(req.params.id),
    summary: `发票单 ${req.params.id} 状态变更为 ${status}`,
    ipAddress: req.clientIp,
  });
  res.json({ ok: true });
});

// --- 6. Marketing: Coupons & Promo CDK Batches ---
router.get('/marketing', requirePermission('marketing:manage'), async (_req, res) => {
  const db = getDb();
  const coupons = ((await db.prepare('SELECT * FROM coupons ORDER BY id DESC').all()) as any[]).map((c) => ({
    ...c,
    title: JSON.parse(c.title_json),
    applicableTypes: JSON.parse(c.applicable_types_json),
  }));
  const rawBatches = (await db.prepare('SELECT * FROM promo_cdk_batches ORDER BY created_at DESC').all()) as any[];
  const promoBatches = await Promise.all(
    rawBatches.map(async (b) => ({
      ...b,
      rewardPayload: JSON.parse(b.reward_payload_json),
      codes: await db
        .prepare('SELECT code, status, character_uid, redeemed_at FROM promo_cdk_codes WHERE batch_id = ? LIMIT 30')
        .all(b.id),
    }))
  );
  res.json({ coupons, promoBatches });
});

router.post('/coupons', requirePermission('marketing:manage'), async (req, res) => {
  const b = req.body || {};
  const db = getDb();
  const id = `cpn_${Date.now()}`;
  const code = String(b.code || `AG${Date.now().toString().slice(-6)}`).toUpperCase();
  const nowIso = new Date().toISOString();
  const endsAt = b.endsAt || new Date(Date.now() + 30 * 86400 * 1000).toISOString();
  await db
    .prepare(`
      INSERT INTO coupons (id, code, title_json, site_code, discount_type, discount_value, min_spend_minor, currency, applicable_types_json, total_quota, starts_at, ends_at, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')
    `)
    .run(
      id,
      code,
      JSON.stringify({ 'zh-CN': b.titleZh || code, 'en-US': b.titleEn || b.titleZh || code }),
      b.siteCode || 'cn',
      b.discountType || 'FIXED',
      Number(b.discountValue || 1000),
      Number(b.minSpendMinor || 5000),
      b.currency || (b.siteCode === 'global' ? 'USD' : 'CNY'),
      JSON.stringify(b.applicableTypes || ['ALL']),
      Number(b.totalQuota || 500),
      nowIso,
      endsAt
    );
  await writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.nickname,
    actorRole: req.user!.role,
    action: 'COUPON_CREATE',
    module: 'MARKETING',
    targetId: code,
    summary: `新建优惠券 [${code}] (${b.siteCode || 'cn'})`,
    ipAddress: req.clientIp,
  });
  res.status(201).json({ ok: true, id, code });
});

router.post('/promo-cdks', requirePermission('marketing:manage'), async (req, res) => {
  const { title, siteCode = 'BOTH', count = 10, itemCode = 'CURR_STAR_GEM', itemName = '免费星石', quantity = 500 } =
    req.body || {};
  const db = getDb();
  const batchId = `pbatch_${Date.now()}`;
  const batchNo = `BDCDK-${Date.now().toString().slice(-6)}`;
  const safeCount = Math.max(1, Math.min(100, Number(count)));
  const expiresAt = new Date(Date.now() + 60 * 86400 * 1000).toISOString();

  await db
    .prepare(`
      INSERT INTO promo_cdk_batches (id, batch_no, title, site_code, reward_type, reward_payload_json, game_id, total_count, expires_at, created_by)
      VALUES (?, ?, ?, ?, 'GAME_ITEM', ?, 'game_garupa', ?, ?, ?)
    `)
    .run(
      batchId,
      batchNo,
      String(title || `BanG Dream! 活动兑换码批次 ${batchNo}`),
      siteCode,
      JSON.stringify([{ itemCode, itemName: { 'zh-CN': itemName, 'en-US': itemName }, quantity: Number(quantity) }]),
      safeCount,
      expiresAt,
      req.user!.id
    );

  const insCode = db.prepare(`INSERT INTO promo_cdk_codes (id, batch_id, code, status) VALUES (?, ?, ?, 'UNUSED')`);
  const generated: string[] = [];
  for (let i = 0; i < safeCount; i++) {
    const c = generateCode('BANG', 2);
    await insCode.run(`pcode_${Date.now()}_${i}`, batchId, c);
    generated.push(c);
  }

  await writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.nickname,
    actorRole: req.user!.role,
    action: 'PROMO_CDK_BATCH_CREATE',
    module: 'MARKETING',
    targetId: batchNo,
    summary: `生成营销兑换码批次 ${batchNo}，数量 ${safeCount} 枚`,
    ipAddress: req.clientIp,
  });

  res.status(201).json({ ok: true, batchId, batchNo, codes: generated });
});

// --- 7. Users & Risk Control Blacklist ---
router.get('/users', requirePermission('users:read'), async (_req, res) => {
  const db = getDb();
  const rawUsers = (await db
    .prepare(`SELECT * FROM users WHERE role = 'CUSTOMER' ORDER BY created_at DESC LIMIT 100`)
    .all()) as any[];
  const users = await Promise.all(
    rawUsers.map(async (u) => ({
      id: u.id,
      nickname: u.nickname,
      emailMasked: maskEmail(u.email),
      phoneMasked: maskPhone(u.phone),
      siteCode: u.site_code,
      status: u.status,
      realNameVerified: Boolean(u.real_name_verified),
      ageGroup: u.age_group,
      monthlyVirtualSpendCny: u.monthly_virtual_spend_cny,
      riskScore: u.risk_score,
      createdAt: u.created_at,
      bindings: await db
        .prepare('SELECT server_name, character_uid, character_name, character_level FROM user_game_bindings WHERE user_id = ?')
        .all(u.id),
    }))
  );
  const blacklist = await db.prepare('SELECT * FROM risk_blacklist ORDER BY created_at DESC').all();
  res.json({ users, blacklist });
});

router.patch('/users/:id/status', requirePermission('users:read'), async (req, res) => {
  const { status } = req.body || {};
  const db = getDb();
  await db.prepare('UPDATE users SET status = ? WHERE id = ?').run(String(status || 'ACTIVE'), String(req.params.id));
  await writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.nickname,
    actorRole: req.user!.role,
    action: 'USER_STATUS_CHANGE',
    module: 'USERS',
    targetId: String(req.params.id),
    summary: `用户 ${req.params.id} 状态修改为 ${status}`,
    ipAddress: req.clientIp,
  });
  res.json({ ok: true });
});

router.post('/risk/blacklist', requirePermission('users:read'), async (req, res) => {
  const { targetType, targetValue, reason } = req.body || {};
  if (!targetType || !targetValue) {
    res.status(400).json({ error: 'INVALID_BLACKLIST' });
    return;
  }
  const db = getDb();
  const id = `blk_${Date.now()}`;
  await db
    .prepare(`
      INSERT INTO risk_blacklist (id, target_type, target_value, reason, active, created_by)
      VALUES (?, ?, ?, ?, 1, ?)
      ON CONFLICT (target_type, target_value) DO UPDATE SET
        reason = excluded.reason,
        active = excluded.active,
        created_by = excluded.created_by
    `)
    .run(id, String(targetType), String(targetValue).trim(), String(reason || '风控规则拦截'), req.user!.nickname);
  await writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.nickname,
    actorRole: req.user!.role,
    action: 'RISK_BLACKLIST_ADD',
    module: 'RISK',
    targetId: `${targetType}:${targetValue}`,
    summary: `加入风控黑名单 ${targetType}=${targetValue} (${reason || '人工封控'})`,
    ipAddress: req.clientIp,
  });
  res.status(201).json({ ok: true, id });
});

router.delete('/risk/blacklist/:id', requirePermission('users:read'), async (req, res) => {
  const db = getDb();
  await db.prepare('DELETE FROM risk_blacklist WHERE id = ?').run(String(req.params.id));
  res.json({ ok: true });
});

// --- 8. Logistics Management ---
router.get('/logistics', requirePermission('logistics:manage'), async (_req, res) => {
  const db = getDb();
  const templates = ((await db.prepare('SELECT * FROM shipping_templates').all()) as any[]).map((t) => ({
    ...t,
    name: JSON.parse(t.name_json),
    regions: JSON.parse(t.regions_json),
    tariffNotice: JSON.parse(t.tariff_notice_json),
  }));
  const carriers = await db.prepare('SELECT * FROM carriers').all();
  res.json({ templates, carriers });
});

router.put('/logistics/templates/:id', requirePermission('logistics:manage'), async (req, res) => {
  const { baseFeeMinor, freeThresholdMinor, estimatedDays, active } = req.body || {};
  const db = getDb();
  await db
    .prepare(
      'UPDATE shipping_templates SET base_fee_minor = ?, free_threshold_minor = ?, estimated_days = ?, active = ? WHERE id = ?'
    )
    .run(
      Number(baseFeeMinor),
      Number(freeThresholdMinor),
      String(estimatedDays || '2-5天'),
      active ? 1 : 0,
      String(req.params.id)
    );
  res.json({ ok: true });
});

// --- 9. Homepage Page Decoration ---
router.get('/decoration/:siteCode', requirePermission('decoration:manage'), async (req, res) => {
  const db = getDb();
  const row = (await db.prepare('SELECT * FROM page_decorations WHERE site_code = ?').get(String(req.params.siteCode))) as any;
  res.json({ siteCode: String(req.params.siteCode), config: row ? JSON.parse(row.config_json) : null });
});

router.put('/decoration/:siteCode', requirePermission('decoration:manage'), async (req, res) => {
  const db = getDb();
  const sc = String(req.params.siteCode);
  await db
    .prepare(`
      INSERT INTO page_decorations (site_code, config_json, updated_by, updated_at)
      VALUES (?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(site_code) DO UPDATE SET config_json = excluded.config_json, updated_by = excluded.updated_by, updated_at = CURRENT_TIMESTAMP
    `)
    .run(sc, JSON.stringify(req.body), req.user!.nickname);

  await writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.nickname,
    actorRole: req.user!.role,
    action: 'PAGE_DECORATION_SAVE',
    module: 'DECORATION',
    targetId: sc,
    summary: `发布 [${sc}] 站点首页装修配置`,
    ipAddress: req.clientIp,
  });
  res.json({ ok: true });
});

// --- 10. Support Tickets ---
router.get('/tickets', requirePermission('tickets:manage'), async (_req, res) => {
  const db = getDb();
  const rows = (await db
    .prepare(
      `SELECT t.*, u.nickname as user_nickname, u.email as user_email
       FROM tickets t JOIN users u ON t.user_id = u.id
       ORDER BY CASE WHEN t.status = 'OPEN' THEN 0 ELSE 1 END, t.updated_at DESC`
    )
    .all()) as any[];
  const tickets = await Promise.all(
    rows.map(async (t) => ({
      ...t,
      userEmailMasked: maskEmail(t.user_email),
      messages: await db.prepare('SELECT * FROM ticket_messages WHERE ticket_id = ? ORDER BY created_at ASC').all(t.id),
    }))
  );
  res.json({ tickets });
});

router.post('/tickets/:id/reply', requirePermission('tickets:manage'), async (req, res) => {
  const { content, status } = req.body || {};
  const db = getDb();
  if (content && String(content).trim()) {
    await db
      .prepare(`
        INSERT INTO ticket_messages (id, ticket_id, sender_id, sender_name, sender_role, content)
        VALUES (?, ?, ?, ?, 'SUPPORT', ?)
      `)
      .run(`tmsg_${Date.now()}`, String(req.params.id), req.user!.id, req.user!.nickname, String(content).trim());
  }
  await db
    .prepare(`UPDATE tickets SET status = ?, assigned_to = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`)
    .run(String(status || 'IN_PROGRESS'), req.user!.id, String(req.params.id));
  res.json({ ok: true });
});

// --- 11. Multi-Language, Multi-Currency, Tax & Site Compliance ---
router.get('/i18n-compliance', requirePermission('i18n:manage'), async (_req, res) => {
  const db = getDb();
  const sites = await db.prepare('SELECT * FROM sites').all();
  const currencies = await db.prepare('SELECT * FROM currencies').all();
  const taxRates = await db.prepare('SELECT * FROM tax_rates').all();
  const translations = await db.prepare('SELECT * FROM i18n_translations ORDER BY locale, t_key').all();
  res.json({ sites, currencies, taxRates, translations });
});

router.put('/sites/:siteCode', requirePermission('i18n:manage'), async (req, res) => {
  const b = req.body || {};
  const db = getDb();
  const s = (await db.prepare('SELECT * FROM sites WHERE code = ?').get(String(req.params.siteCode))) as any;
  if (!s) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  await db
    .prepare(`
      UPDATE sites SET
        pricing_mode = ?, anti_addiction_enabled = ?, gdpr_enabled = ?,
        icp_filing_no = ?, edi_license_no = ?, police_filing_no = ?, updated_at = CURRENT_TIMESTAMP
      WHERE code = ?
    `)
    .run(
      b.pricingMode ?? s.pricing_mode,
      b.antiAddictionEnabled !== undefined ? (b.antiAddictionEnabled ? 1 : 0) : s.anti_addiction_enabled,
      b.gdprEnabled !== undefined ? (b.gdprEnabled ? 1 : 0) : s.gdpr_enabled,
      b.icpFilingNo ?? s.icp_filing_no,
      b.ediLicenseNo ?? s.edi_license_no,
      b.policeFilingNo ?? s.police_filing_no,
      s.code
    );
  await writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.nickname,
    actorRole: req.user!.role,
    action: 'SITE_COMPLIANCE_UPDATE',
    module: 'COMPLIANCE',
    targetId: s.code,
    summary: `更新 [${s.code}] 站点定价/合规设置`,
    ipAddress: req.clientIp,
  });
  res.json({ ok: true });
});

router.put('/currencies/:code', requirePermission('i18n:manage'), async (req, res) => {
  const db = getDb();
  await db
    .prepare('UPDATE currencies SET rate_to_usd = ?, updated_at = CURRENT_TIMESTAMP WHERE code = ?')
    .run(Number(req.body?.rateToUsd || 1), String(req.params.code));
  res.json({ ok: true });
});

router.put('/taxes/:id', requirePermission('i18n:manage'), async (req, res) => {
  const db = getDb();
  await db
    .prepare('UPDATE tax_rates SET rate_bps = ?, active = ? WHERE id = ?')
    .run(Number(req.body?.rateBps ?? 0), req.body?.active ? 1 : 0, String(req.params.id));
  res.json({ ok: true });
});

router.put('/i18n', requirePermission('i18n:manage'), async (req, res) => {
  const { locale, key, value } = req.body || {};
  if (!locale || !key) {
    res.status(400).json({ error: 'INVALID_I18N' });
    return;
  }
  const db = getDb();
  await db
    .prepare(`
      INSERT INTO i18n_translations (locale, t_key, t_value, updated_at)
      VALUES (?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(locale, t_key) DO UPDATE SET t_value = excluded.t_value, updated_at = CURRENT_TIMESTAMP
    `)
    .run(String(locale), String(key), String(value || ''));
  res.json({ ok: true });
});

// --- 12. System RBAC Roles, Staff Accounts & Audit Logs ---
router.get('/system', requirePermission('*'), async (_req, res) => {
  const db = getDb();
  const roles = ((await db.prepare('SELECT * FROM rbac_roles').all()) as any[]).map((r) => ({
    ...r,
    permissions: JSON.parse(r.permissions_json),
  }));
  const staff = await db
    .prepare(
      `SELECT id, email, phone, nickname, role, rbac_role_id, status, last_login_at, created_at FROM users WHERE role != 'CUSTOMER'`
    )
    .all();
  const auditLogs = await db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 100').all();
  const notificationLogs = await db.prepare('SELECT * FROM notification_logs ORDER BY created_at DESC LIMIT 50').all();
  res.json({ roles, staff, auditLogs, notificationLogs });
});

router.post('/system/staff', requirePermission('*'), async (req, res) => {
  const { email, password, nickname, role = 'OPERATOR' } = req.body || {};
  if (!email || !password) {
    res.status(400).json({ error: 'INVALID_STAFF' });
    return;
  }
  const db = getDb();
  const roleRow = (await db.prepare('SELECT id FROM rbac_roles WHERE code = ?').get(role)) as any;
  const id = `usr_staff_${Date.now()}`;
  await db
    .prepare(`
      INSERT INTO users (id, email, password_hash, nickname, site_code, role, rbac_role_id, status, real_name_verified, age_group)
      VALUES (?, ?, ?, ?, 'cn', ?, ?, 'ACTIVE', 1, 'ADULT')
    `)
    .run(id, String(email).trim(), hashPassword(String(password)), String(nickname || email), role, roleRow?.id || null);
  await writeAuditLog({
    actorId: req.user!.id,
    actorName: req.user!.nickname,
    actorRole: req.user!.role,
    action: 'STAFF_CREATE',
    module: 'SYSTEM',
    targetId: email,
    summary: `新增后台管理员 ${email} (角色 ${role})`,
    ipAddress: req.clientIp,
  });
  res.status(201).json({ ok: true, id });
});

export default router;
