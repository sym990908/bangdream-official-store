import { Router } from 'express';
import crypto from 'crypto';
import { getDb, writeAuditLog } from '../db';
import { config } from '../config';
import { signHmac, verifyHmac } from '../security';
import { requireAuth } from '../middleware';
import { executeSandboxGameDeliver, triggerOrderFulfillment } from '../services/fulfillment';

const router = Router();

/**
 * Create a payment intent for an unpaid order.
 * Validates site-supported payment channels (CN: WeChat/Alipay/UnionPay; Global: Stripe/PayPal/Card/ApplePay/GooglePay).
 */
router.post('/api/payments/create', requireAuth, (req, res) => {
  const { orderNo, channel } = req.body || {};
  const db = getDb();
  const order = db
    .prepare('SELECT * FROM orders WHERE order_no = ? AND user_id = ?')
    .get(String(orderNo || ''), req.user!.id) as any;

  if (!order) {
    res.status(404).json({ error: 'ORDER_NOT_FOUND', message: '订单不存在' });
    return;
  }
  if (order.status === 'CANCELLED') {
    res.status(400).json({ error: 'ORDER_CANCELLED', message: '订单已取消或超时关闭，请重新下单' });
    return;
  }
  if (order.payment_status === 'PAID') {
    res.status(400).json({ error: 'ALREADY_PAID', message: '该订单已完成支付，无需重复付款' });
    return;
  }
  if (new Date(order.expires_at).getTime() < Date.now()) {
    res.status(400).json({ error: 'ORDER_EXPIRED', message: '订单已超时关闭' });
    return;
  }

  const site = db.prepare('SELECT payment_channels_json FROM sites WHERE code = ?').get(order.site_code) as any;
  const allowedChannels: string[] = site ? JSON.parse(site.payment_channels_json) : [];
  const chosenChannel = String(channel || order.payment_channel || allowedChannels[0] || 'wechat');
  if (!allowedChannels.includes(chosenChannel)) {
    res.status(400).json({
      error: 'CHANNEL_NOT_SUPPORTED',
      message: `当前站点(${order.site_code})不支持支付方式 ${chosenChannel}`,
    });
    return;
  }

  const paymentNo = `PAY${order.site_code.toUpperCase()}${Date.now()}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const payId = `pay_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

  db.prepare(`
    INSERT INTO payments (id, payment_no, order_id, order_no, site_code, channel, amount_minor, currency, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'INITIATED')
  `).run(payId, paymentNo, order.id, order.order_no, order.site_code, chosenChannel, order.total_minor, order.currency);

  db.prepare(`UPDATE orders SET payment_channel = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(
    chosenChannel,
    order.id
  );

  res.status(201).json({
    paymentId: payId,
    paymentNo,
    orderNo: order.order_no,
    channel: chosenChannel,
    amountMinor: order.total_minor,
    currency: order.currency,
    expiresAt: order.expires_at,
    checkoutMode: 'HOSTED_SANDBOX',
  });
});

/**
 * Core Payment Webhook Processor (used by real external gateway callbacks AND sandbox simulator).
 * Features:
 * 1. HMAC-SHA256 signature verification (timingSafeEqual) + 5-min anti-replay timestamp check
 * 2. Strict idempotency by gatewayTradeNo
 * 3. Duplicate payment detection (if paid twice via different gateway trade numbers -> automatic DUPLICATE_PAY refund!)
 * 4. Atomic stock commit, CN minor monthly spend accounting, and immediate fulfillment dispatch
 */
export async function processVerifiedPaymentCallback(params: {
  channel: string;
  paymentNo: string;
  orderNo: string;
  gatewayTradeNo: string;
  amountMinor: number;
  currency: string;
  eventStatus: 'SUCCEEDED' | 'FAILED';
  timestamp: number;
  signature: string;
}): Promise<{ status: number; body: Record<string, any> }> {
  // 1. Verify anti-replay timestamp (within 5 min)
  if (Math.abs(Date.now() - Number(params.timestamp)) > 5 * 60 * 1000) {
    return { status: 400, body: { error: 'TIMESTAMP_EXPIRED', message: '回调时间戳过期，拒绝防重放' } };
  }

  // 2. Verify HMAC-SHA256 signature
  const canonical = `${params.channel}|${params.paymentNo}|${params.orderNo}|${params.gatewayTradeNo}|${params.amountMinor}|${params.currency}|${params.eventStatus}|${params.timestamp}`;
  if (!verifyHmac(canonical, params.signature, config.paymentWebhookSecret)) {
    return { status: 401, body: { error: 'INVALID_SIGNATURE', message: '支付回调签名校验失败' } };
  }

  const db = getDb();
  const order = db.prepare('SELECT * FROM orders WHERE order_no = ?').get(params.orderNo) as any;
  if (!order) {
    return { status: 404, body: { error: 'ORDER_NOT_FOUND', message: '回调订单不存在' } };
  }

  // Verify amount matches order total
  if (Number(params.amountMinor) !== Number(order.total_minor) || params.currency !== order.currency) {
    return { status: 400, body: { error: 'AMOUNT_MISMATCH', message: '支付金额或币种与订单不一致' } };
  }

  // 3. Idempotent check on gatewayTradeNo
  const existingTrade = db
    .prepare('SELECT * FROM payments WHERE gateway_trade_no = ?')
    .get(params.gatewayTradeNo) as any;
  if (existingTrade && existingTrade.status === 'SUCCEEDED') {
    return { status: 200, body: { ok: true, idempotent: true, message: '重复回调已幂等忽略', orderNo: order.order_no } };
  }

  const paymentRow = db.prepare('SELECT * FROM payments WHERE payment_no = ?').get(params.paymentNo) as any;

  if (params.eventStatus === 'FAILED') {
    if (paymentRow) {
      db.prepare(`UPDATE payments SET status = 'FAILED', callback_signature_valid = 1, raw_callback_masked_json = ? WHERE id = ?`).run(
        JSON.stringify({ channel: params.channel, status: 'FAILED', gatewayTradeNo: params.gatewayTradeNo }),
        paymentRow.id
      );
    }
    return { status: 200, body: { ok: true, status: 'FAILED', orderNo: order.order_no } };
  }

  // 4. Duplicate Payment Guard (order ALREADY paid by another trade!)
  if (order.payment_status === 'PAID') {
    const dupPayId = `pay_dup_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    db.prepare(`
      INSERT INTO payments (id, payment_no, order_id, order_no, site_code, channel, amount_minor, currency, status, gateway_trade_no, callback_signature_valid, raw_callback_masked_json, paid_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'DUPLICATE_REFUNDED', ?, 1, ?, CURRENT_TIMESTAMP)
    `).run(
      dupPayId,
      `${params.paymentNo}_DUP_${Date.now().toString().slice(-4)}`,
      order.id,
      order.order_no,
      order.site_code,
      params.channel,
      params.amountMinor,
      params.currency,
      params.gatewayTradeNo,
      JSON.stringify({ duplicate: true, autoRefunded: true })
    );

    // Automatically issue full refund for the duplicate payment
    const refNo = `REF_DUP_${Date.now()}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    db.prepare(`
      INSERT INTO refunds (id, refund_no, order_id, order_no, payment_id, user_id, amount_minor, currency, reason, refund_type, status, reviewed_by, review_note, gateway_refund_no, processed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'DUPLICATE_PAY', 'SUCCEEDED', 'system_guard', '系统检测到重复支付，已自动原路退回重复款项', ?, CURRENT_TIMESTAMP)
    `).run(
      `ref_${Date.now()}`,
      refNo,
      order.id,
      order.order_no,
      dupPayId,
      order.user_id,
      params.amountMinor,
      params.currency,
      `重复支付自动退款 (原单已支付，重复流水 ${params.gatewayTradeNo})`,
      `GWREF_${Date.now()}`
    );

    writeAuditLog({
      actorId: 'payment_gateway',
      actorName: 'Payment Gateway Guard',
      actorRole: 'SYSTEM',
      action: 'DUPLICATE_PAYMENT_AUTO_REFUND',
      module: 'FINANCE',
      targetId: order.order_no,
      summary: `拦截重复支付 ${params.gatewayTradeNo}，已自动创建原路退款单 ${refNo}`,
    });

    return {
      status: 200,
      body: {
        ok: true,
        duplicatePaymentDetected: true,
        autoRefundNo: refNo,
        message: '检测到重复支付，系统已自动触发原路退款保护！',
      },
    };
  }

  // 5. Commit Payment & Order State
  if (paymentRow) {
    db.prepare(`
      UPDATE payments
      SET status = 'SUCCEEDED', gateway_trade_no = ?, callback_signature_valid = 1,
          raw_callback_masked_json = ?, paid_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      params.gatewayTradeNo,
      JSON.stringify({ channel: params.channel, gatewayTradeNo: params.gatewayTradeNo, sigVerified: true }),
      paymentRow.id
    );
  } else {
    db.prepare(`
      INSERT INTO payments (id, payment_no, order_id, order_no, site_code, channel, amount_minor, currency, status, gateway_trade_no, callback_signature_valid, raw_callback_masked_json, paid_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'SUCCEEDED', ?, 1, ?, CURRENT_TIMESTAMP)
    `).run(
      `pay_${Date.now()}`,
      params.paymentNo,
      order.id,
      order.order_no,
      order.site_code,
      params.channel,
      params.amountMinor,
      params.currency,
      params.gatewayTradeNo,
      JSON.stringify({ channel: params.channel, sigVerified: true })
    );
  }

  db.prepare(`
    UPDATE orders
    SET status = 'PAID', payment_status = 'PAID', payment_channel = ?, paid_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(params.channel, order.id);

  // Release reserved_stock counter & increment product sales_count
  const items = db.prepare('SELECT product_id, sku_id, quantity FROM order_items WHERE order_id = ?').all(order.id) as any[];
  for (const it of items) {
    db.prepare(`UPDATE product_skus SET reserved_stock = MAX(0, reserved_stock - ?) WHERE id = ?`).run(it.quantity, it.sku_id);
    db.prepare(`UPDATE products SET sales_count = sales_count + ? WHERE id = ?`).run(it.quantity, it.product_id);
  }

  // Update CN monthly virtual spend accumulator for anti-addiction compliance
  if (order.site_code === 'cn' && (order.has_virtual || order.has_cdk)) {
    db.prepare(`UPDATE users SET monthly_virtual_spend_cny = monthly_virtual_spend_cny + ? WHERE id = ?`).run(
      order.total_minor,
      order.user_id
    );
  }

  // 6. Trigger Fulfillment (CDK issuance + Game Direct Delivery Queue)
  await triggerOrderFulfillment(order.id);

  const refreshedOrder = db.prepare('SELECT status, payment_status, fulfillment_status FROM orders WHERE id = ?').get(order.id);
  return {
    status: 200,
    body: {
      ok: true,
      orderNo: order.order_no,
      orderState: refreshedOrder,
      gatewayTradeNo: params.gatewayTradeNo,
    },
  };
}

// Public Payment Gateway Webhook Endpoint (requires valid HMAC-SHA256 X-Pay-Signature header)
router.post('/gateway/webhook/:channel', async (req, res) => {
  const { paymentNo, orderNo, gatewayTradeNo, amountMinor, currency, eventStatus = 'SUCCEEDED', timestamp } = req.body || {};
  const signature = String(req.headers['x-pay-signature'] || '');
  const result = await processVerifiedPaymentCallback({
    channel: req.params.channel,
    paymentNo: String(paymentNo || ''),
    orderNo: String(orderNo || ''),
    gatewayTradeNo: String(gatewayTradeNo || ''),
    amountMinor: Number(amountMinor || 0),
    currency: String(currency || ''),
    eventStatus: eventStatus === 'FAILED' ? 'FAILED' : 'SUCCEEDED',
    timestamp: Number(timestamp || 0),
    signature,
  });
  res.status(result.status).json(result.body);
});

// Hosted Sandbox Checkout Action (signs payload server-side with gateway secret & executes verified webhook)
router.post('/api/payments/sandbox/simulate', requireAuth, async (req, res) => {
  const { paymentNo, outcome = 'SUCCEEDED' } = req.body || {};
  const db = getDb();
  const payment = db.prepare('SELECT * FROM payments WHERE payment_no = ?').get(String(paymentNo || '')) as any;
  if (!payment) {
    res.status(404).json({ error: 'PAYMENT_NOT_FOUND', message: '支付单不存在' });
    return;
  }
  const order = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?').get(payment.order_id, req.user!.id) as any;
  if (!order) {
    res.status(403).json({ error: 'FORBIDDEN', message: '无权操作该支付单' });
    return;
  }

  const timestamp = Date.now();
  const gwPrefix: Record<string, string> = {
    wechat: 'WX4200',
    alipay: 'ALI2026',
    unionpay: 'UP900',
    stripe: 'pi_3Aglaia',
    paypal: 'PP-8AG',
    card: 'ch_3Card',
    apple_pay: 'ap_3Pay',
    google_pay: 'gp_3Pay',
  };
  const gatewayTradeNo = `${gwPrefix[payment.channel] || 'GW'}${timestamp}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const eventStatus = outcome === 'FAILED' ? 'FAILED' : 'SUCCEEDED';
  const canonical = `${payment.channel}|${payment.payment_no}|${order.order_no}|${gatewayTradeNo}|${payment.amount_minor}|${payment.currency}|${eventStatus}|${timestamp}`;
  const signature = signHmac(canonical, config.paymentWebhookSecret);

  const result = await processVerifiedPaymentCallback({
    channel: payment.channel,
    paymentNo: payment.payment_no,
    orderNo: order.order_no,
    gatewayTradeNo,
    amountMinor: payment.amount_minor,
    currency: payment.currency,
    eventStatus,
    timestamp,
    signature,
  });

  // If user specifically clicked "Simulate Duplicate Pay" button in sandbox UI
  if (outcome === 'DUPLICATE_PAY' && result.status === 200) {
    const dupTradeNo = `${gwPrefix[payment.channel] || 'GW'}DUP${Date.now()}`;
    const dupTs = Date.now();
    const dupCanonical = `${payment.channel}|${payment.payment_no}|${order.order_no}|${dupTradeNo}|${payment.amount_minor}|${payment.currency}|SUCCEEDED|${dupTs}`;
    const dupSig = signHmac(dupCanonical, config.paymentWebhookSecret);
    const dupRes = await processVerifiedPaymentCallback({
      channel: payment.channel,
      paymentNo: payment.payment_no,
      orderNo: order.order_no,
      gatewayTradeNo: dupTradeNo,
      amountMinor: payment.amount_minor,
      currency: payment.currency,
      eventStatus: 'SUCCEEDED',
      timestamp: dupTs,
      signature: dupSig,
    });
    res.status(dupRes.status).json(dupRes.body);
    return;
  }

  res.status(result.status).json(result.body);
});

// --- Built-in Game Server Sandbox Endpoints (/mock-game/*) ---
router.post('/mock-game/verify-character', (req, res) => {
  const { gameId, serverId, uid } = req.body || {};
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM game_characters WHERE game_id = ? AND server_id = ? AND uid = ?')
    .get(String(gameId || ''), String(serverId || ''), String(uid || '')) as any;
  if (!row) {
    res.status(404).json({ ok: false, error: 'CHARACTER_NOT_FOUND' });
    return;
  }
  res.json({ ok: true, character: row });
});

router.post('/mock-game/deliver', (req, res) => {
  const signature = String(req.headers['x-game-signature'] || '');
  const raw = JSON.stringify(req.body || {});
  if (!verifyHmac(raw, signature, config.gameWebhookSecret)) {
    res.status(401).json({ ok: false, error: 'INVALID_GAME_SIGNATURE' });
    return;
  }
  const result = executeSandboxGameDeliver(req.body, signature);
  res.status(result.ok ? 200 : 503).json(result);
});

export default router;
