import crypto from 'crypto';
import { getDb, writeAuditLog, writeNotificationLog } from '../db';
import { config } from '../config';
import { decryptSecret, maskEmail, signHmac } from '../security';

/**
 * Delivers virtual items into the built-in sandbox game server (or external webhook).
 * Implements HMAC-SHA256 signing, idempotency keys, configurable sandbox failure rate,
 * exponential backoff retries, and dead-letter handoff for manual re-delivery.
 */
export async function dispatchGameDelivery(params: {
  gameId: string;
  serverId: string;
  uid: string;
  orderNo: string;
  orderItemId: string;
  items: Array<{ itemCode: string; itemName: any; quantity: number }>;
  forceSuccess?: boolean;
}): Promise<{ ok: boolean; error?: string; deliveredCount?: number }> {
  const db = getDb();
  const game = (await db.prepare('SELECT * FROM games WHERE id = ?').get(params.gameId)) as any;
  if (!game) {
    return { ok: false, error: `GAME_NOT_FOUND: ${params.gameId}` };
  }

  const payloadObj = {
    gameId: params.gameId,
    serverId: params.serverId,
    uid: params.uid,
    orderNo: params.orderNo,
    orderItemId: params.orderItemId,
    items: params.items,
    timestamp: Date.now(),
    forceSuccess: Boolean(params.forceSuccess),
  };
  const payloadStr = JSON.stringify(payloadObj);
  const signature = signHmac(payloadStr, game.webhook_secret || config.gameWebhookSecret);

  const isInternalSandbox =
    !game.webhook_url ||
    game.webhook_url.includes('127.0.0.1') ||
    game.webhook_url.includes('localhost') ||
    game.webhook_url.includes('/mock-game/deliver');

  if (!isInternalSandbox) {
    try {
      const resp = await fetch(game.webhook_url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Game-Signature': signature,
          'X-Idempotency-Key': `${params.orderNo}:${params.orderItemId}`,
        },
        body: payloadStr,
        signal: AbortSignal.timeout(8000),
      });
      if (!resp.ok) {
        return { ok: false, error: `EXTERNAL_WEBHOOK_HTTP_${resp.status}` };
      }
      return { ok: true, deliveredCount: params.items.length };
    } catch (err: any) {
      return { ok: false, error: `EXTERNAL_WEBHOOK_ERR: ${err?.message || 'timeout'}` };
    }
  }

  return executeSandboxGameDeliver(payloadObj, signature);
}

export async function executeSandboxGameDeliver(
  payload: {
    gameId: string;
    serverId: string;
    uid: string;
    orderNo: string;
    orderItemId: string;
    items: Array<{ itemCode: string; itemName: any; quantity: number }>;
    forceSuccess?: boolean;
  },
  _signature?: string
): Promise<{ ok: boolean; error?: string; deliveredCount?: number }> {
  const db = getDb();
  const game = (await db.prepare('SELECT * FROM games WHERE id = ?').get(payload.gameId)) as any;
  if (!game) return { ok: false, error: 'GAME_NOT_FOUND' };

  const charRow = (await db
    .prepare('SELECT * FROM game_characters WHERE game_id = ? AND server_id = ? AND uid = ?')
    .get(payload.gameId, payload.serverId, payload.uid)) as any;
  if (!charRow) {
    return { ok: false, error: `CHARACTER_NOT_FOUND: ${payload.serverId}/${payload.uid}` };
  }

  if (!payload.forceSuccess && Number(game.sandbox_fail_rate) > 0) {
    const roll = crypto.randomInt(1, 101);
    if (roll <= Number(game.sandbox_fail_rate)) {
      return {
        ok: false,
        error: `SANDBOX_SIMULATED_503: 游戏服模拟故障(fail_rate=${game.sandbox_fail_rate}%)，已进入自动重试队列`,
      };
    }
  }

  const insertMail = db.prepare(`
    INSERT INTO game_mailbox (
      id, game_id, server_id, uid, order_no, idempotency_key, item_code, item_name, quantity, mail_title
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (idempotency_key) DO NOTHING
  `);

  let count = 0;
  for (let i = 0; i < payload.items.length; i++) {
    const item = payload.items[i];
    const idemKey = `${payload.orderNo}:${payload.orderItemId}:${i}`;
    const itemName =
      typeof item.itemName === 'string'
        ? item.itemName
        : item.itemName?.['zh-CN'] || item.itemName?.['en-US'] || item.itemCode;
    await insertMail.run(
      `mail_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      payload.gameId,
      payload.serverId,
      payload.uid,
      payload.orderNo,
      idemKey,
      item.itemCode,
      itemName,
      item.quantity,
      `BanG Dream! 官方商城直发到账（订单 ${payload.orderNo}）`
    );
    count++;
  }

  return { ok: true, deliveredCount: count };
}

/**
 * Triggered immediately after payment callback confirms PAID.
 * Issues CDKs from encrypted pool and enqueues virtual items for game delivery.
 */
export async function triggerOrderFulfillment(orderId: string) {
  const db = getDb();
  const order = (await db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId)) as any;
  if (!order) return;

  const items = (await db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId)) as any[];
  const binding = order.game_binding_snapshot_json ? JSON.parse(order.game_binding_snapshot_json) : null;

  let hasVirtualJobs = false;

  for (const item of items) {
    if (item.delivery_status === 'DELIVERED') continue;

    if (item.product_type === 'CDK') {
      const availableCodes = (await db
        .prepare(`SELECT * FROM cdk_inventory WHERE sku_id = ? AND status = 'AVAILABLE' LIMIT ?`)
        .all(item.sku_id, item.quantity)) as any[];

      if (availableCodes.length < item.quantity) {
        await db.prepare(`UPDATE order_items SET delivery_status = 'FAILED' WHERE id = ?`).run(item.id);
        continue;
      }

      const issuedPlainCodes: string[] = [];
      const markIssued = db.prepare(
        `UPDATE cdk_inventory SET status = 'ISSUED', order_id = ?, issued_to_user_id = ?, issued_at = CURRENT_TIMESTAMP WHERE id = ?`
      );
      for (const row of availableCodes) {
        await markIssued.run(order.id, order.user_id, row.id);
        issuedPlainCodes.push(decryptSecret(row.code_encrypted));
      }

      await db
        .prepare(`UPDATE order_items SET issued_cdks_json = ?, delivery_status = 'DELIVERED' WHERE id = ?`)
        .run(JSON.stringify(issuedPlainCodes), item.id);
    } else if (item.product_type === 'VIRTUAL_ITEM' || item.product_type === 'BUNDLE') {
      hasVirtualJobs = true;
      const payloadItems = JSON.parse(item.game_item_payload_json || '[]');
      const scaledItems = payloadItems.map((p: any) => ({
        ...p,
        quantity: Number(p.quantity || 1) * Number(item.quantity || 1),
      }));

      if (!binding) {
        await db.prepare(`UPDATE order_items SET delivery_status = 'FAILED' WHERE id = ?`).run(item.id);
        continue;
      }

      const jobId = `fjob_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
      const jobPayload = {
        gameId: binding.gameId,
        serverId: binding.serverId,
        uid: binding.characterUid,
        items: scaledItems,
      };
      await db
        .prepare(`
          INSERT INTO fulfillment_jobs (id, order_id, order_no, order_item_id, job_type, payload_json, status, attempts, max_attempts)
          VALUES (?, ?, ?, ?, 'GAME_DIRECT', ?, 'QUEUED', 0, 4)
        `)
        .run(jobId, order.id, order.order_no, item.id, JSON.stringify(jobPayload));

      await processFulfillmentJobById(jobId);
    }
  }

  await recomputeOrderFulfillmentStatus(orderId);

  const user = (await db.prepare('SELECT email, phone FROM users WHERE id = ?').get(order.user_id)) as any;
  if (user?.email) {
    await writeNotificationLog({
      channel: 'EMAIL',
      recipientMasked: maskEmail(user.email),
      template: 'ORDER_PAID_FULFILLMENT',
      contentPreview: `订单 ${order.order_no} 支付成功，已启动${hasVirtualJobs ? '游戏直发/' : ''}履约流程。`,
    });
  }
}

export async function processFulfillmentJobById(jobId: string, forceSuccess = false): Promise<boolean> {
  const db = getDb();
  const job = (await db.prepare('SELECT * FROM fulfillment_jobs WHERE id = ?').get(jobId)) as any;
  if (!job || job.status === 'SUCCEEDED') return true;

  const attempts = Number(job.attempts) + 1;
  await db
    .prepare(`UPDATE fulfillment_jobs SET status = 'RUNNING', attempts = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`)
    .run(attempts, jobId);

  const payload = JSON.parse(job.payload_json);
  const result = await dispatchGameDelivery({
    gameId: payload.gameId,
    serverId: payload.serverId,
    uid: payload.uid,
    orderNo: job.order_no,
    orderItemId: job.order_item_id,
    items: payload.items,
    forceSuccess,
  });

  if (result.ok) {
    await db
      .prepare(
        `UPDATE fulfillment_jobs SET status = 'SUCCEEDED', last_error = '', updated_at = CURRENT_TIMESTAMP WHERE id = ?`
      )
      .run(jobId);
    await db.prepare(`UPDATE order_items SET delivery_status = 'DELIVERED' WHERE id = ?`).run(job.order_item_id);
    await recomputeOrderFulfillmentStatus(job.order_id);
    return true;
  }

  const maxAttempts = Number(job.max_attempts || 4);
  if (attempts >= maxAttempts) {
    await db
      .prepare(
        `UPDATE fulfillment_jobs SET status = 'DEAD_LETTER', last_error = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`
      )
      .run(result.error || 'UNKNOWN_ERROR', jobId);
    await db.prepare(`UPDATE order_items SET delivery_status = 'FAILED' WHERE id = ?`).run(job.order_item_id);
  } else {
    const delaySec = 5 * Math.pow(3, attempts - 1);
    const nextRetry = new Date(Date.now() + delaySec * 1000).toISOString();
    await db
      .prepare(
        `UPDATE fulfillment_jobs SET status = 'RETRY_WAIT', next_retry_at = ?, last_error = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`
      )
      .run(nextRetry, result.error || 'TRANSIENT_ERROR', jobId);
  }

  await recomputeOrderFulfillmentStatus(job.order_id);
  return false;
}

export async function recomputeOrderFulfillmentStatus(orderId: string) {
  const db = getDb();
  const order = (await db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId)) as any;
  if (!order || order.payment_status !== 'PAID') return;

  const items = (await db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId)) as any[];
  const hasPhysical = items.some((i) => i.product_type === 'PHYSICAL');
  const digitalItems = items.filter((i) => i.product_type !== 'PHYSICAL');
  const anyDigitalFailed = digitalItems.some((i) => i.delivery_status === 'FAILED');
  const allDigitalDelivered = digitalItems.every((i) => i.delivery_status === 'DELIVERED');

  if (anyDigitalFailed) {
    await db
      .prepare(
        `UPDATE orders SET status = 'FULFILLMENT_FAILED', fulfillment_status = 'FAILED', updated_at = CURRENT_TIMESTAMP WHERE id = ?`
      )
      .run(orderId);
    return;
  }

  if (!hasPhysical) {
    if (allDigitalDelivered) {
      await db
        .prepare(
          `UPDATE orders SET status = 'COMPLETED', fulfillment_status = 'DELIVERED', completed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?`
        )
        .run(orderId);
    } else {
      await db
        .prepare(
          `UPDATE orders SET status = 'FULFILLING', fulfillment_status = 'PROCESSING', updated_at = CURRENT_TIMESTAMP WHERE id = ?`
        )
        .run(orderId);
    }
  } else {
    if (order.status === 'SHIPPED' || order.status === 'COMPLETED') return;
    await db
      .prepare(`UPDATE orders SET status = 'PAID', fulfillment_status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`)
      .run(digitalItems.length > 0 && allDigitalDelivered ? 'PARTIAL' : 'PENDING', orderId);
  }
}

export async function manualRedeliverOrder(
  orderId: string,
  actor: { id: string; name: string; role: string },
  forceSuccess = true
): Promise<{ ok: boolean; retriedCount: number; message: string }> {
  const db = getDb();
  const order = (await db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId)) as any;
  if (!order) return { ok: false, retriedCount: 0, message: '订单不存在' };
  if (order.payment_status !== 'PAID') return { ok: false, retriedCount: 0, message: '未支付订单无法补发' };

  const jobs = (await db
    .prepare(`SELECT * FROM fulfillment_jobs WHERE order_id = ? AND status != 'SUCCEEDED'`)
    .all(orderId)) as any[];

  let retried = 0;
  let allOk = true;

  if (jobs.length === 0) {
    const failedItems = (await db
      .prepare(
        `SELECT * FROM order_items WHERE order_id = ? AND product_type IN ('VIRTUAL_ITEM','BUNDLE') AND delivery_status != 'DELIVERED'`
      )
      .all(orderId)) as any[];
    if (failedItems.length === 0) {
      return { ok: true, retriedCount: 0, message: '所有虚拟商品均已发货成功，无需补发' };
    }
    const binding = order.game_binding_snapshot_json ? JSON.parse(order.game_binding_snapshot_json) : null;
    if (!binding) return { ok: false, retriedCount: 0, message: '订单缺少游戏角色绑定信息' };
    for (const item of failedItems) {
      const jobId = `fjob_man_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
      const payloadItems = JSON.parse(item.game_item_payload_json || '[]');
      await db
        .prepare(`
          INSERT INTO fulfillment_jobs (id, order_id, order_no, order_item_id, job_type, payload_json, status, attempts, max_attempts)
          VALUES (?, ?, ?, ?, 'GAME_DIRECT', ?, 'QUEUED', 0, 4)
        `)
        .run(
          jobId,
          order.id,
          order.order_no,
          item.id,
          JSON.stringify({
            gameId: binding.gameId,
            serverId: binding.serverId,
            uid: binding.characterUid,
            items: payloadItems,
          })
        );
      const ok = await processFulfillmentJobById(jobId, forceSuccess);
      if (!ok) allOk = false;
      retried++;
    }
  } else {
    for (const j of jobs) {
      await db.prepare(`UPDATE fulfillment_jobs SET max_attempts = max_attempts + 1 WHERE id = ?`).run(j.id);
      const ok = await processFulfillmentJobById(j.id, forceSuccess);
      if (!ok) allOk = false;
      retried++;
    }
  }

  await writeAuditLog({
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: 'ORDER_MANUAL_REDELIVER',
    module: 'ORDERS',
    targetId: order.order_no,
    summary: `人工补发订单 ${order.order_no}，共重试 ${retried} 个虚拟道具任务，结果：${allOk ? '全部直发成功' : '部分仍失败'}`,
  });

  return {
    ok: allOk,
    retriedCount: retried,
    message: allOk ? `已成功人工补发 ${retried} 项虚拟道具至游戏邮箱！` : '部分任务补发失败，请检查游戏服连通性。',
  };
}

export function generateTrackingTimeline(carrierCode: string, trackingNo: string, siteCode: string) {
  const now = Date.now();
  if (siteCode === 'cn') {
    return [
      {
        time: new Date(now - 2 * 3600 * 1000).toISOString(),
        location: '上海官方正版国谷仓',
        status: `BanG Dream! 周边包裹已加固打包出库，运单号 ${trackingNo} 已交付 ${carrierCode}`,
      },
      {
        time: new Date(now - 30 * 60 * 1000).toISOString(),
        location: '上海航空集散中心',
        status: '快件已完成揽收扫描，正在发往目的地城市',
      },
    ];
  }
  return [
    {
      time: new Date(now - 3 * 3600 * 1000).toISOString(),
      location: 'Tokyo / Hong Kong BanG Dream! Fulfillment Hub',
      status: `Official Band Merch packed and handed over to ${carrierCode} (AWB: ${trackingNo})`,
    },
    {
      time: new Date(now - 45 * 60 * 1000).toISOString(),
      location: 'International Air Cargo Hub',
      status: 'Export customs cleared, departed origin facility',
    },
  ];
}

// --- Background Workers (Order Timeout Auto-Cancel + Fulfillment Retry Queue) ---
export async function cancelExpiredOrders(): Promise<number> {
  const db = getDb();
  const nowIso = new Date().toISOString();
  const expired = (await db
    .prepare(`SELECT * FROM orders WHERE status = 'PENDING_PAYMENT' AND expires_at < ?`)
    .all(nowIso)) as any[];

  for (const ord of expired) {
    await db
      .prepare(
        `UPDATE orders SET status = 'CANCELLED', admin_note = CASE WHEN admin_note = '' THEN '支付超时自动关单' ELSE admin_note || ' | 支付超时自动关单' END, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'PENDING_PAYMENT'`
      )
      .run(ord.id);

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
  }
  return expired.length;
}

export async function runPendingFulfillmentRetries(): Promise<number> {
  const db = getDb();
  const nowIso = new Date().toISOString();
  const jobs = (await db
    .prepare(
      `SELECT id FROM fulfillment_jobs WHERE status IN ('QUEUED', 'RETRY_WAIT') AND next_retry_at <= ? LIMIT 20`
    )
    .all(nowIso)) as Array<{ id: string }>;

  for (const j of jobs) {
    await processFulfillmentJobById(j.id);
  }
  return jobs.length;
}

let workerTimersStarted = false;
export function startBackgroundWorkers() {
  if (workerTimersStarted) return;
  workerTimersStarted = true;
  setInterval(() => {
    cancelExpiredOrders()
      .then((n) => {
        if (n > 0) console.log(`[Worker] Auto-cancelled ${n} expired unpaid orders.`);
      })
      .catch((e) => console.error('[Worker] Timeout cancel error:', e));
  }, 10000);

  setInterval(() => {
    runPendingFulfillmentRetries().catch((e) => console.error('[Worker] Retry worker error:', e));
  }, 5000);
}
