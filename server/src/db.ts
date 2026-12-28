import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config';

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  const dir = path.dirname(config.dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const db = new DatabaseSync(config.dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  initSchema(db);
  dbInstance = db;
  return db;
}

export function initSchema(db: DatabaseSync) {
  db.exec(`
    -- 1. Sites & Multi-Region Configuration (Plan A: Single Core, CN + Global Sites)
    CREATE TABLE IF NOT EXISTS sites (
      code TEXT PRIMARY KEY,
      name_json TEXT NOT NULL,
      default_locale TEXT NOT NULL,
      supported_locales_json TEXT NOT NULL,
      default_currency TEXT NOT NULL,
      supported_currencies_json TEXT NOT NULL,
      pricing_mode TEXT NOT NULL DEFAULT 'LOCAL_PRICE',
      payment_channels_json TEXT NOT NULL,
      oauth_providers_json TEXT NOT NULL,
      anti_addiction_enabled INTEGER NOT NULL DEFAULT 0,
      gdpr_enabled INTEGER NOT NULL DEFAULT 0,
      icp_filing_no TEXT DEFAULT '',
      edi_license_no TEXT DEFAULT '',
      police_filing_no TEXT DEFAULT '',
      company_name_json TEXT NOT NULL,
      support_email TEXT NOT NULL,
      domain TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS currencies (
      code TEXT PRIMARY KEY,
      symbol TEXT NOT NULL,
      name TEXT NOT NULL,
      rate_to_usd REAL NOT NULL,
      decimals INTEGER NOT NULL DEFAULT 2,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS tax_rates (
      id TEXT PRIMARY KEY,
      country_code TEXT NOT NULL UNIQUE,
      country_name TEXT NOT NULL,
      tax_type TEXT NOT NULL,
      rate_bps INTEGER NOT NULL,
      applies_to_virtual INTEGER NOT NULL DEFAULT 1,
      applies_to_physical INTEGER NOT NULL DEFAULT 1,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS i18n_translations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      locale TEXT NOT NULL,
      t_key TEXT NOT NULL,
      t_value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(locale, t_key)
    );

    -- 2. RBAC & Users
    CREATE TABLE IF NOT EXISTS rbac_roles (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      permissions_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE,
      phone TEXT UNIQUE,
      password_hash TEXT NOT NULL,
      nickname TEXT NOT NULL,
      avatar TEXT DEFAULT '',
      site_code TEXT NOT NULL DEFAULT 'cn',
      role TEXT NOT NULL DEFAULT 'CUSTOMER',
      rbac_role_id TEXT,
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      real_name_verified INTEGER NOT NULL DEFAULT 0,
      real_name_masked TEXT DEFAULT '',
      id_card_hash TEXT DEFAULT '',
      age_group TEXT NOT NULL DEFAULT 'UNKNOWN',
      monthly_virtual_spend_cny INTEGER NOT NULL DEFAULT 0,
      gdpr_consent_json TEXT DEFAULT '{}',
      risk_score INTEGER NOT NULL DEFAULT 0,
      risk_tags_json TEXT DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      last_login_at TEXT
    );

    CREATE TABLE IF NOT EXISTS otp_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      target TEXT NOT NULL,
      channel TEXT NOT NULL,
      code TEXT NOT NULL,
      purpose TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS oauth_identities (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      provider TEXT NOT NULL,
      provider_uid TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(provider, provider_uid),
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    -- 3. Games & Built-in Game Server Sandbox
    CREATE TABLE IF NOT EXISTS games (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name_json TEXT NOT NULL,
      webhook_url TEXT NOT NULL,
      webhook_secret TEXT NOT NULL,
      servers_json TEXT NOT NULL,
      sandbox_fail_rate INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS game_characters (
      id TEXT PRIMARY KEY,
      game_id TEXT NOT NULL,
      server_id TEXT NOT NULL,
      server_name TEXT NOT NULL,
      uid TEXT NOT NULL,
      character_name TEXT NOT NULL,
      level INTEGER NOT NULL DEFAULT 1,
      job_class TEXT NOT NULL DEFAULT 'Vanguard',
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      UNIQUE(game_id, server_id, uid),
      FOREIGN KEY(game_id) REFERENCES games(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS game_mailbox (
      id TEXT PRIMARY KEY,
      game_id TEXT NOT NULL,
      server_id TEXT NOT NULL,
      uid TEXT NOT NULL,
      order_no TEXT NOT NULL,
      idempotency_key TEXT NOT NULL UNIQUE,
      item_code TEXT NOT NULL,
      item_name TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      mail_title TEXT NOT NULL,
      claimed INTEGER NOT NULL DEFAULT 0,
      delivered_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_game_bindings (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      game_id TEXT NOT NULL,
      server_id TEXT NOT NULL,
      server_name TEXT NOT NULL,
      character_uid TEXT NOT NULL,
      character_name TEXT NOT NULL,
      character_level INTEGER NOT NULL DEFAULT 1,
      is_default INTEGER NOT NULL DEFAULT 0,
      verified_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, game_id, server_id, character_uid),
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY(game_id) REFERENCES games(id) ON DELETE CASCADE
    );

    -- 4. Catalog, Categories, Products, SKUs & CDK Inventory Pool
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      product_type TEXT NOT NULL,
      name_json TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      product_type TEXT NOT NULL,
      category_id TEXT NOT NULL,
      game_id TEXT,
      band_code TEXT NOT NULL DEFAULT 'ALL_BANDS',
      site_scope TEXT NOT NULL DEFAULT 'BOTH',
      title_json TEXT NOT NULL,
      subtitle_json TEXT NOT NULL,
      description_json TEXT NOT NULL,
      usage_guide_json TEXT NOT NULL,
      delivery_info_json TEXT NOT NULL,
      faq_json TEXT NOT NULL DEFAULT '[]',
      images_json TEXT NOT NULL DEFAULT '[]',
      video_url TEXT,
      tags_json TEXT NOT NULL DEFAULT '[]',
      is_flash_sale INTEGER NOT NULL DEFAULT 0,
      flash_sale_end_at TEXT,
      limit_per_account INTEGER NOT NULL DEFAULT 0,
      limit_per_character INTEGER NOT NULL DEFAULT 0,
      limit_per_phone INTEGER NOT NULL DEFAULT 0,
      limit_per_ip INTEGER NOT NULL DEFAULT 0,
      refundable_policy TEXT NOT NULL DEFAULT 'VIRTUAL_FAIL_ONLY',
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      sales_count INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(category_id) REFERENCES categories(id)
    );

    CREATE TABLE IF NOT EXISTS product_skus (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      sku_code TEXT NOT NULL UNIQUE,
      name_json TEXT NOT NULL,
      attributes_json TEXT NOT NULL DEFAULT '{}',
      prices_json TEXT NOT NULL,
      original_prices_json TEXT NOT NULL DEFAULT '{}',
      stock INTEGER NOT NULL DEFAULT 0,
      reserved_stock INTEGER NOT NULL DEFAULT 0,
      weight_grams INTEGER NOT NULL DEFAULT 0,
      game_item_payload_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      FOREIGN KEY(product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS cdk_inventory (
      id TEXT PRIMARY KEY,
      sku_id TEXT NOT NULL,
      code_encrypted TEXT NOT NULL,
      code_masked TEXT NOT NULL,
      batch_no TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'AVAILABLE',
      order_id TEXT,
      issued_to_user_id TEXT,
      issued_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(sku_id) REFERENCES product_skus(id) ON DELETE CASCADE
    );

    -- 5. Cart, Addresses & Logistics
    CREATE TABLE IF NOT EXISTS cart_items (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      site_code TEXT NOT NULL,
      product_id TEXT NOT NULL,
      sku_id TEXT NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 1,
      selected INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, site_code, sku_id),
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS addresses (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      region_type TEXT NOT NULL DEFAULT 'CN',
      recipient_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      country_code TEXT NOT NULL DEFAULT 'CN',
      country_name TEXT NOT NULL DEFAULT '中国大陆',
      state_province TEXT NOT NULL,
      city TEXT NOT NULL,
      district TEXT DEFAULT '',
      address_line1 TEXT NOT NULL,
      address_line2 TEXT DEFAULT '',
      postal_code TEXT DEFAULT '',
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS shipping_templates (
      id TEXT PRIMARY KEY,
      name_json TEXT NOT NULL,
      site_code TEXT NOT NULL,
      regions_json TEXT NOT NULL,
      base_fee_minor INTEGER NOT NULL,
      free_threshold_minor INTEGER NOT NULL,
      currency TEXT NOT NULL,
      estimated_days TEXT NOT NULL,
      tariff_notice_json TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS carriers (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      site_code TEXT NOT NULL,
      tracking_url_template TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1
    );

    -- 6. Marketing: Coupons & Promo CDK Redemption
    CREATE TABLE IF NOT EXISTS coupons (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      title_json TEXT NOT NULL,
      site_code TEXT NOT NULL,
      discount_type TEXT NOT NULL,
      discount_value INTEGER NOT NULL,
      min_spend_minor INTEGER NOT NULL DEFAULT 0,
      currency TEXT NOT NULL,
      applicable_types_json TEXT NOT NULL DEFAULT '["ALL"]',
      total_quota INTEGER NOT NULL DEFAULT 1000,
      claimed_count INTEGER NOT NULL DEFAULT 0,
      starts_at TEXT NOT NULL,
      ends_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ACTIVE'
    );

    CREATE TABLE IF NOT EXISTS user_coupons (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      coupon_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'UNUSED',
      order_id TEXT,
      claimed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      used_at TEXT,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY(coupon_id) REFERENCES coupons(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS promo_cdk_batches (
      id TEXT PRIMARY KEY,
      batch_no TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      site_code TEXT NOT NULL,
      reward_type TEXT NOT NULL,
      reward_payload_json TEXT NOT NULL,
      game_id TEXT,
      total_count INTEGER NOT NULL,
      redeemed_count INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS promo_cdk_codes (
      id TEXT PRIMARY KEY,
      batch_id TEXT NOT NULL,
      code TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'UNUSED',
      redeemed_by_user_id TEXT,
      character_uid TEXT,
      redeemed_at TEXT,
      FOREIGN KEY(batch_id) REFERENCES promo_cdk_batches(id) ON DELETE CASCADE
    );

    -- 7. Orders, Payments, Refunds, Fulfillment Queue & Invoices
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      order_no TEXT NOT NULL UNIQUE,
      idempotency_key TEXT UNIQUE,
      user_id TEXT NOT NULL,
      site_code TEXT NOT NULL,
      currency TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING_PAYMENT',
      payment_status TEXT NOT NULL DEFAULT 'UNPAID',
      fulfillment_status TEXT NOT NULL DEFAULT 'PENDING',
      has_virtual INTEGER NOT NULL DEFAULT 0,
      has_physical INTEGER NOT NULL DEFAULT 0,
      has_cdk INTEGER NOT NULL DEFAULT 0,
      subtotal_minor INTEGER NOT NULL,
      discount_minor INTEGER NOT NULL DEFAULT 0,
      shipping_minor INTEGER NOT NULL DEFAULT 0,
      tax_minor INTEGER NOT NULL DEFAULT 0,
      tax_rate_bps INTEGER NOT NULL DEFAULT 0,
      total_minor INTEGER NOT NULL,
      coupon_id TEXT,
      user_coupon_id TEXT,
      game_binding_snapshot_json TEXT,
      address_snapshot_json TEXT,
      shipping_carrier TEXT,
      tracking_no TEXT,
      tracking_events_json TEXT DEFAULT '[]',
      ip_address TEXT DEFAULT '',
      phone_snapshot TEXT DEFAULT '',
      payment_channel TEXT DEFAULT '',
      admin_note TEXT DEFAULT '',
      expires_at TEXT NOT NULL,
      paid_at TEXT,
      completed_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      sku_id TEXT NOT NULL,
      product_type TEXT NOT NULL,
      title_snapshot TEXT NOT NULL,
      sku_name_snapshot TEXT NOT NULL,
      image_snapshot TEXT DEFAULT '',
      unit_price_minor INTEGER NOT NULL,
      quantity INTEGER NOT NULL,
      total_minor INTEGER NOT NULL,
      game_item_payload_json TEXT DEFAULT '[]',
      issued_cdks_json TEXT DEFAULT '[]',
      delivery_status TEXT NOT NULL DEFAULT 'PENDING',
      FOREIGN KEY(order_id) REFERENCES orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      payment_no TEXT NOT NULL UNIQUE,
      order_id TEXT NOT NULL,
      order_no TEXT NOT NULL,
      site_code TEXT NOT NULL,
      channel TEXT NOT NULL,
      amount_minor INTEGER NOT NULL,
      currency TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'INITIATED',
      gateway_trade_no TEXT UNIQUE,
      callback_signature_valid INTEGER NOT NULL DEFAULT 0,
      raw_callback_masked_json TEXT DEFAULT '{}',
      paid_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(order_id) REFERENCES orders(id)
    );

    CREATE TABLE IF NOT EXISTS refunds (
      id TEXT PRIMARY KEY,
      refund_no TEXT NOT NULL UNIQUE,
      order_id TEXT NOT NULL,
      order_no TEXT NOT NULL,
      payment_id TEXT,
      user_id TEXT NOT NULL,
      amount_minor INTEGER NOT NULL,
      currency TEXT NOT NULL,
      reason TEXT NOT NULL,
      refund_type TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING_REVIEW',
      reviewed_by TEXT,
      review_note TEXT DEFAULT '',
      gateway_refund_no TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      processed_at TEXT,
      FOREIGN KEY(order_id) REFERENCES orders(id)
    );

    CREATE TABLE IF NOT EXISTS fulfillment_jobs (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      order_no TEXT NOT NULL,
      order_item_id TEXT NOT NULL,
      job_type TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'QUEUED',
      attempts INTEGER NOT NULL DEFAULT 0,
      max_attempts INTEGER NOT NULL DEFAULT 4,
      next_retry_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      last_error TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(order_id) REFERENCES orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS invoices (
      id TEXT PRIMARY KEY,
      invoice_no TEXT NOT NULL UNIQUE,
      order_id TEXT NOT NULL,
      order_no TEXT NOT NULL,
      user_id TEXT NOT NULL,
      site_code TEXT NOT NULL,
      invoice_type TEXT NOT NULL,
      title TEXT NOT NULL,
      tax_id TEXT DEFAULT '',
      email TEXT NOT NULL,
      amount_minor INTEGER NOT NULL,
      currency TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'REQUESTED',
      issued_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(order_id) REFERENCES orders(id)
    );

    -- 8. Support Tickets, Page Decoration, Risk & Audit Logs
    CREATE TABLE IF NOT EXISTS tickets (
      id TEXT PRIMARY KEY,
      ticket_no TEXT NOT NULL UNIQUE,
      user_id TEXT NOT NULL,
      order_id TEXT,
      order_no TEXT,
      site_code TEXT NOT NULL,
      category TEXT NOT NULL,
      subject TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'OPEN',
      priority TEXT NOT NULL DEFAULT 'NORMAL',
      assigned_to TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS ticket_messages (
      id TEXT PRIMARY KEY,
      ticket_id TEXT NOT NULL,
      sender_id TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      sender_role TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(ticket_id) REFERENCES tickets(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS page_decorations (
      site_code TEXT PRIMARY KEY,
      config_json TEXT NOT NULL,
      updated_by TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS risk_blacklist (
      id TEXT PRIMARY KEY,
      target_type TEXT NOT NULL,
      target_value TEXT NOT NULL,
      reason TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(target_type, target_value)
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      module TEXT NOT NULL,
      target_id TEXT DEFAULT '',
      summary TEXT NOT NULL,
      ip_address TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS notification_logs (
      id TEXT PRIMARY KEY,
      channel TEXT NOT NULL,
      recipient_masked TEXT NOT NULL,
      template TEXT NOT NULL,
      content_preview TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'SENT',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    -- Performance indexes
    CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_orders_site_status ON orders(site_code, status);
    CREATE INDEX IF NOT EXISTS idx_orders_expires ON orders(status, expires_at);
    CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
    CREATE INDEX IF NOT EXISTS idx_fulfillment_status ON fulfillment_jobs(status, next_retry_at);
    CREATE INDEX IF NOT EXISTS idx_payments_order ON payments(order_id);
    CREATE INDEX IF NOT EXISTS idx_products_type_status ON products(product_type, status);
    CREATE INDEX IF NOT EXISTS idx_cdk_sku_status ON cdk_inventory(sku_id, status);
  `);
}

export function writeAuditLog(params: {
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  module: string;
  targetId?: string;
  summary: string;
  ipAddress?: string;
}) {
  const db = getDb();
  const id = `aud_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  db.prepare(
    `INSERT INTO audit_logs (id, actor_id, actor_name, actor_role, action, module, target_id, summary, ip_address)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    params.actorId,
    params.actorName,
    params.actorRole,
    params.action,
    params.module,
    params.targetId || '',
    params.summary,
    params.ipAddress || ''
  );
}

export function writeNotificationLog(params: {
  channel: 'SMS' | 'EMAIL' | 'WEBHOOK';
  recipientMasked: string;
  template: string;
  contentPreview: string;
  status?: string;
}) {
  const db = getDb();
  const id = `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  db.prepare(
    `INSERT INTO notification_logs (id, channel, recipient_masked, template, content_preview, status)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    params.channel,
    params.recipientMasked,
    params.template,
    params.contentPreview,
    params.status || 'SENT'
  );
}
