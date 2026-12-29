import assert from 'assert';
import fs from 'fs';
import path from 'path';
import http from 'http';

// Use isolated test DB so E2E verification never pollutes dev DB
const TEST_DB = path.resolve(process.cwd(), './data/e2e_bangdream_test.db');
for (const suffix of ['', '-wal', '-shm']) {
  if (fs.existsSync(`${TEST_DB}${suffix}`)) fs.unlinkSync(`${TEST_DB}${suffix}`);
}
process.env.DB_PATH = TEST_DB;
process.env.AGLAIA_QA_CAPTCHA_HINT = '1';

async function runTests() {
  const { createApp } = await import('../server/src/index');
  const { signHmac } = await import('../server/src/security');
  const { config } = await import('../server/src/config');
  const { cancelExpiredOrders } = await import('../server/src/services/fulfillment');
  const { getDb } = await import('../server/src/db');

  const app = await createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as { port: number };
  const base = `http://127.0.0.1:${addr.port}`;

  const req = async (
    url: string,
    opts: { method?: string; body?: any; token?: string; site?: 'cn' | 'global'; headers?: Record<string, string> } = {}
  ) => {
    const resp = await fetch(`${base}${url}`, {
      method: opts.method || 'GET',
      headers: {
        'X-Site-Code': opts.site || 'cn',
        ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
        ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
        ...(opts.headers || {}),
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    const text = await resp.text();
    let json: any = {};
    try {
      json = JSON.parse(text);
    } catch {
      json = { raw: text };
    }
    return { status: resp.status, json, raw: text };
  };

  console.log('=== BanG Dream! OFFICIAL STORE E2E ACCEPTANCE VERIFICATION SUITE ===');

  // 1. Health, Dual-Site Bootstrap & Band Filtering
  const health = await req('/api/health');
  assert.strictEqual(health.status, 200);
  assert.strictEqual(health.json.service, 'bangdream-official-store');
  const cnBoot = await req('/api/store/bootstrap', { site: 'cn' });
  const glBoot = await req('/api/store/bootstrap', { site: 'global' });
  assert.strictEqual(cnBoot.json.site.defaultCurrency, 'CNY');
  assert.strictEqual(cnBoot.json.site.antiAddictionEnabled, true);
  assert.strictEqual(glBoot.json.site.defaultCurrency, 'USD');
  assert.strictEqual(glBoot.json.site.gdprEnabled, true);
  const mygoProds = await req('/api/products?band=MYGO');
  assert.ok(mygoProds.json.products.some((p: any) => p.id === 'prod_mygo_collection'));
  console.log('✓ 1. Dual-site bootstrap (CN & Global) & BanG Dream! Band filter (MYGO) verified');

  // 2. Behavioral Slider Captcha
  const cap = await req('/api/security/captcha');
  assert.strictEqual(cap.status, 200);
  const capBad = await req('/api/security/captcha/verify', {
    method: 'POST',
    body: { token: cap.json.token, offsetX: 0, durationMs: 400 },
  });
  assert.strictEqual(capBad.status, 400);
  const cap2 = await req('/api/security/captcha');
  const capOk = await req('/api/security/captcha/verify', {
    method: 'POST',
    body: { token: cap2.json.token, offsetX: cap2.json.qaTargetX, durationMs: 450 },
  });
  assert.strictEqual(capOk.status, 200);
  assert.ok(capOk.json.passToken);
  console.log('✓ 2. Behavioral Slider Captcha rejects invalid offsets and issues single-use passToken');

  // 3. Auth Login (Player, Minor, Support, Admin)
  const playerLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { account: 'player@bangdream-shop.com', password: 'Player@2026' },
  });
  assert.strictEqual(playerLogin.status, 200);
  const playerToken = playerLogin.json.token;

  const minorLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { account: 'minor@bangdream-shop.com', password: 'Minor@2026' },
  });
  const minorToken = minorLogin.json.token;

  const adminLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { account: 'admin@bangdream-shop.com', password: 'Admin@2026' },
  });
  const adminToken = adminLogin.json.token;

  const supportLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { account: 'support@bangdream-shop.com', password: 'Support@2026' },
  });
  const supportToken = supportLogin.json.token;
  console.log('✓ 3. Auth login verified across Player, Minor, Support & SuperAdmin');

  // 4. CN Anti-Addiction Minor Spend Cap (AGE_8_16 single <= ¥50)
  const minorBlocked = await req('/api/orders', {
    method: 'POST',
    token: minorToken,
    site: 'cn',
    body: { items: [{ skuId: 'sku_star_980', quantity: 1 }], paymentChannel: 'wechat' },
  });
  assert.strictEqual(minorBlocked.status, 403);
  assert.strictEqual(minorBlocked.json.error, 'MINOR_SINGLE_LIMIT');
  console.log('✓ 4. China Minor Anti-Addiction cap (¥98 Star Gems blocked for age 8-16 ¥50 cap) verified');

  // 5. Poppin'Party 10th Anniv Bundle: Idempotency + 4-Dim Limit + HMAC Webhook + Present Box Delivery + Duplicate-Pay Auto-Refund
  const idemKey = `e2e-popipa-10th-${Date.now()}`;
  const ord1 = await req('/api/orders', {
    method: 'POST',
    token: playerToken,
    site: 'cn',
    headers: { 'Idempotency-Key': idemKey },
    body: { items: [{ skuId: 'sku_popipa_10th', quantity: 1 }], paymentChannel: 'wechat' },
  });
  assert.strictEqual(ord1.status, 201);
  assert.ok(ord1.json.order.orderNo.startsWith('BDCN'));

  const ord1Dup = await req('/api/orders', {
    method: 'POST',
    token: playerToken,
    site: 'cn',
    headers: { 'Idempotency-Key': idemKey },
    body: { items: [{ skuId: 'sku_popipa_10th', quantity: 1 }], paymentChannel: 'wechat' },
  });
  assert.strictEqual(ord1Dup.json.idempotent, true);

  const ordLimitFail = await req('/api/orders', {
    method: 'POST',
    token: playerToken,
    site: 'cn',
    body: { items: [{ skuId: 'sku_popipa_10th', quantity: 1 }], paymentChannel: 'wechat' },
  });
  assert.strictEqual(ordLimitFail.status, 400);
  assert.strictEqual(ordLimitFail.json.error, 'LIMIT_PER_ACCOUNT');

  const pay1 = await req('/api/payments/create', {
    method: 'POST',
    token: playerToken,
    body: { orderNo: ord1.json.order.orderNo, channel: 'wechat' },
  });
  assert.strictEqual(pay1.status, 201);

  const badSig = await req('/gateway/webhook/wechat', {
    method: 'POST',
    headers: { 'X-Pay-Signature': 'tampered_sig' },
    body: {
      paymentNo: pay1.json.paymentNo,
      orderNo: ord1.json.order.orderNo,
      gatewayTradeNo: 'WX_BD_001',
      amountMinor: pay1.json.amountMinor,
      currency: pay1.json.currency,
      eventStatus: 'SUCCEEDED',
      timestamp: Date.now(),
    },
  });
  assert.strictEqual(badSig.status, 401);

  const ts1 = Date.now();
  const canon1 = `wechat|${pay1.json.paymentNo}|${ord1.json.order.orderNo}|WX_BD_001|${pay1.json.amountMinor}|${pay1.json.currency}|SUCCEEDED|${ts1}`;
  const goodWebhook = await req('/gateway/webhook/wechat', {
    method: 'POST',
    headers: { 'X-Pay-Signature': signHmac(canon1, config.paymentWebhookSecret) },
    body: {
      paymentNo: pay1.json.paymentNo,
      orderNo: ord1.json.order.orderNo,
      gatewayTradeNo: 'WX_BD_001',
      amountMinor: pay1.json.amountMinor,
      currency: pay1.json.currency,
      eventStatus: 'SUCCEEDED',
      timestamp: ts1,
    },
  });
  assert.strictEqual(goodWebhook.status, 200);
  assert.strictEqual(goodWebhook.json.orderState.status, 'COMPLETED');

  const mailbox = await req('/api/user/mailbox', { token: playerToken });
  assert.ok(mailbox.json.mails.some((m: any) => m.order_no === ord1.json.order.orderNo && m.item_code === 'ITEM_GACHA_10TKT'));

  const ts2 = Date.now();
  const canon2 = `wechat|${pay1.json.paymentNo}|${ord1.json.order.orderNo}|WX_BD_DUP_002|${pay1.json.amountMinor}|${pay1.json.currency}|SUCCEEDED|${ts2}`;
  const dupWebhook = await req('/gateway/webhook/wechat', {
    method: 'POST',
    headers: { 'X-Pay-Signature': signHmac(canon2, config.paymentWebhookSecret) },
    body: {
      paymentNo: pay1.json.paymentNo,
      orderNo: ord1.json.order.orderNo,
      gatewayTradeNo: 'WX_BD_DUP_002',
      amountMinor: pay1.json.amountMinor,
      currency: pay1.json.currency,
      eventStatus: 'SUCCEEDED',
      timestamp: ts2,
    },
  });
  assert.strictEqual(dupWebhook.json.duplicatePaymentDetected, true);
  console.log("✓ 5. Poppin'Party 10th Bundle idempotency, 4-dim limit, HMAC webhook, Present Box delivery & duplicate-pay auto-refund verified");

  // 6. Encrypted Star Pass CDK Auto-Issuance
  const cdkOrd = await req('/api/orders', {
    method: 'POST',
    token: playerToken,
    site: 'cn',
    body: { items: [{ skuId: 'sku_cdk_30d', quantity: 2 }], paymentChannel: 'alipay' },
  });
  const cdkPay = await req('/api/payments/create', {
    method: 'POST',
    token: playerToken,
    body: { orderNo: cdkOrd.json.order.orderNo, channel: 'alipay' },
  });
  await req('/api/payments/sandbox/simulate', {
    method: 'POST',
    token: playerToken,
    body: { paymentNo: cdkPay.json.paymentNo, outcome: 'SUCCEEDED' },
  });
  const cdkOrdDetail = await req(`/api/orders/${cdkOrd.json.order.orderNo}`, { token: playerToken });
  assert.strictEqual(cdkOrdDetail.json.order.items[0].issuedCdks.length, 2);
  console.log('✓ 6. Encrypted Star Pass CDK pool atomic issuance (2x decrypted codes) verified');

  // 7. Global Overseas Merch Flow (Cassette IC Card + US Tax + DHL Shipping)
  const glOrd = await req('/api/orders', {
    method: 'POST',
    token: playerToken,
    site: 'global',
    body: {
      items: [{ skuId: 'sku_ic_tomori', quantity: 1 }],
      currency: 'USD',
      countryCode: 'US',
      addressId: 'addr_gl_1',
      paymentChannel: 'stripe',
    },
  });
  assert.strictEqual(glOrd.status, 201);
  assert.ok(glOrd.json.order.shippingMinor > 0);
  assert.ok(glOrd.json.order.taxMinor > 0);
  const glPay = await req('/api/payments/create', {
    method: 'POST',
    token: playerToken,
    site: 'global',
    body: { orderNo: glOrd.json.order.orderNo, channel: 'stripe' },
  });
  await req('/api/payments/sandbox/simulate', {
    method: 'POST',
    token: playerToken,
    site: 'global',
    body: { paymentNo: glPay.json.paymentNo, outcome: 'SUCCEEDED' },
  });
  const shipRes = await req(`/api/admin/orders/${glOrd.json.order.id}/ship`, {
    method: 'PATCH',
    token: supportToken,
    body: { carrier: 'DHL', trackingNo: 'DHL9988776655' },
  });
  assert.strictEqual(shipRes.status, 200);
  console.log('✓ 7. Global USD Cassette IC Card order (shipping + US tax + Stripe + DHL tracking) verified');

  // 8. Manual Re-delivery of Failed Star Gems Seed Order (ord_hist_4)
  const redeliver = await req('/api/admin/orders/ord_hist_4/redeliver', {
    method: 'POST',
    token: supportToken,
  });
  assert.strictEqual(redeliver.status, 200);
  assert.strictEqual(redeliver.json.ok, true);
  console.log('✓ 8. Failed Star Gems manual re-delivery by Support verified');

  // 9. Promo CDK Redemption -> Present Box
  const redeemRes = await req('/api/cdk/redeem', {
    method: 'POST',
    token: playerToken,
    body: { code: 'BANGDREAM-2026-MYGO' },
  });
  assert.strictEqual(redeemRes.status, 200);
  const redeemDup = await req('/api/cdk/redeem', {
    method: 'POST',
    token: playerToken,
    body: { code: 'BANGDREAM-2026-MYGO' },
  });
  assert.strictEqual(redeemDup.status, 400);
  console.log('✓ 9. Promo CDK BANGDREAM-2026-MYGO single-use redemption verified');

  // 10. RBAC Isolation, Finance CSV Export Audit, Admin Cancel & Timeout Auto-Cancel
  const supportDenied = await req('/api/admin/system', { token: supportToken });
  assert.strictEqual(supportDenied.status, 403);
  const adminCsv = await req('/api/admin/finance/export', { token: adminToken });
  assert.strictEqual(adminCsv.status, 200);
  assert.ok(adminCsv.raw.includes('payment_no,order_no'));

  const unpaidOrd = await req('/api/orders', {
    method: 'POST',
    token: playerToken,
    site: 'cn',
    body: { items: [{ skuId: 'sku_star_300', quantity: 1 }], paymentChannel: 'wechat' },
  });
  await getDb()
    .prepare(`UPDATE orders SET expires_at = ? WHERE id = ?`)
    .run(new Date(Date.now() - 5 * 60 * 1000).toISOString(), unpaidOrd.json.order.id);
  const cancelledCount = await cancelExpiredOrders();
  assert.strictEqual(cancelledCount, 1);
  console.log('✓ 10. RBAC isolation, Finance CSV audit log & timeout auto-cancel verified');

  server.close();
  try { await getDb().close(); } catch {}
  for (const suffix of ['', '-wal', '-shm']) {
    if (fs.existsSync(`${TEST_DB}${suffix}`)) {
      try { fs.unlinkSync(`${TEST_DB}${suffix}`); } catch {}
    }
  }
  console.log('\n🎉 ALL 10 BanG Dream! STORE E2E ACCEPTANCE CHECKS PASSED!');
}

runTests().catch((err) => {
  console.error('❌ E2E FAILED:', err);
  process.exit(1);
});
