import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';
import { Pool, types, type PoolClient } from 'pg';
import { config } from './config';

// Configure node-postgres type parsers so BIGINT counts/minor-units are JS numbers
// and TIMESTAMPTZ values serialize consistently as ISO-8601 strings matching SQLite.
types.setTypeParser(20, (val: string) => Number(val));
types.setTypeParser(1184, (val: string) => new Date(val).toISOString());

export interface PreparedStatement {
  get<T = any>(...params: any[]): Promise<T | undefined>;
  all<T = any>(...params: any[]): Promise<T[]>;
  run(...params: any[]): Promise<{ changes: number }>;
}

export interface DbClient {
  readonly dialect: 'postgres' | 'sqlite';
  queryOne<T = any>(sql: string, ...params: any[]): Promise<T | undefined>;
  queryAll<T = any>(sql: string, ...params: any[]): Promise<T[]>;
  execute(sql: string, ...params: any[]): Promise<{ changes: number }>;
  exec(sql: string): Promise<void>;
  prepare(sql: string): PreparedStatement;
  transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/**
 * Quote-aware SQLite `?` placeholder converter -> PostgreSQL `$1, $2, ...`.
 */
function toPgSql(sql: string): string {
  let out = '';
  let idx = 1;
  let inSingleQuote = false;
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      out += ch;
      if (inSingleQuote && sql[i + 1] === "'") {
        out += "'";
        i++;
      } else {
        inSingleQuote = !inSingleQuote;
      }
      continue;
    }
    if (ch === '?' && !inSingleQuote) {
      out += `$${idx++}`;
    } else {
      out += ch;
    }
  }
  return out;
}

function createPgClientWrapper(executor: Pool | PoolClient, pool?: Pool): DbClient {
  const client: DbClient = {
    dialect: 'postgres',
    async queryOne<T = any>(sql: string, ...params: any[]): Promise<T | undefined> {
      const res = await executor.query(toPgSql(sql), params);
      return res.rows[0] as T | undefined;
    },
    async queryAll<T = any>(sql: string, ...params: any[]): Promise<T[]> {
      const res = await executor.query(toPgSql(sql), params);
      return res.rows as T[];
    },
    async execute(sql: string, ...params: any[]): Promise<{ changes: number }> {
      const res = await executor.query(toPgSql(sql), params);
      return { changes: res.rowCount ?? 0 };
    },
    async exec(sql: string): Promise<void> {
      await executor.query(sql);
    },
    prepare(sql: string): PreparedStatement {
      return {
        get: <T = any>(...params: any[]) => client.queryOne<T>(sql, ...params),
        all: <T = any>(...params: any[]) => client.queryAll<T>(sql, ...params),
        run: (...params: any[]) => client.execute(sql, ...params),
      };
    },
    async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
      if (!pool) {
        // Already inside a transaction client
        return fn(client);
      }
      const conn = await pool.connect();
      try {
        await conn.query('BEGIN');
        const tx = createPgClientWrapper(conn);
        const result = await fn(tx);
        await conn.query('COMMIT');
        return result;
      } catch (err) {
        await conn.query('ROLLBACK');
        throw err;
      } finally {
        conn.release();
      }
    },
    async close(): Promise<void> {
      if (pool) await pool.end();
    },
  };
  return client;
}

function createSqliteWrapper(sqliteDb: DatabaseSync): DbClient {
  const client: DbClient = {
    dialect: 'sqlite',
    async queryOne<T = any>(sql: string, ...params: any[]): Promise<T | undefined> {
      return sqliteDb.prepare(sql).get(...params) as T | undefined;
    },
    async queryAll<T = any>(sql: string, ...params: any[]): Promise<T[]> {
      return sqliteDb.prepare(sql).all(...params) as T[];
    },
    async execute(sql: string, ...params: any[]): Promise<{ changes: number }> {
      const res = sqliteDb.prepare(sql).run(...params);
      return { changes: Number(res.changes || 0) };
    },
    async exec(sql: string): Promise<void> {
      sqliteDb.exec(sql);
    },
    prepare(sql: string): PreparedStatement {
      return {
        get: <T = any>(...params: any[]) => client.queryOne<T>(sql, ...params),
        all: <T = any>(...params: any[]) => client.queryAll<T>(sql, ...params),
        run: (...params: any[]) => client.execute(sql, ...params),
      };
    },
    async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
      sqliteDb.exec('BEGIN IMMEDIATE');
      try {
        const result = await fn(client);
        sqliteDb.exec('COMMIT');
        return result;
      } catch (err) {
        sqliteDb.exec('ROLLBACK');
        throw err;
      }
    },
    async close(): Promise<void> {
      sqliteDb.close();
    },
  };
  return client;
}

let dbInstance: DbClient | null = null;
let initPromise: Promise<DbClient> | null = null;

export function getDb(): DbClient {
  if (!dbInstance) {
    throw new Error('Database not initialized yet. Call await initDb() during startup.');
  }
  return dbInstance;
}

export async function initDb(): Promise<DbClient> {
  if (dbInstance) return dbInstance;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    if (config.databaseUrl) {
      const isLocalPg =
        config.databaseUrl.includes('localhost') || config.databaseUrl.includes('127.0.0.1');
      const pool = new Pool({
        connectionString: config.databaseUrl,
        ssl: isLocalPg ? undefined : { rejectUnauthorized: false },
        max: 10,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 10000,
      });
      const client = createPgClientWrapper(pool, pool);
      await initPostgresSchema(client);
      dbInstance = client;
      console.log('[DB] Connected to Supabase PostgreSQL via DATABASE_URL');
      return client;
    }

    const dir = path.dirname(config.dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const sqliteDb = new DatabaseSync(config.dbPath);
    sqliteDb.exec('PRAGMA journal_mode = WAL;');
    sqliteDb.exec('PRAGMA foreign_keys = ON;');
    sqliteDb.exec('PRAGMA busy_timeout = 5000;');
    const client = createSqliteWrapper(sqliteDb);
    await initSqliteSchema(client);
    dbInstance = client;
    console.log(`[DB] Connected to embedded SQLite at ${config.dbPath}`);
    return client;
  })();

  return initPromise;
}

async function initPostgresSchema(db: DbClient) {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS public.sites (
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
      updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS public.currencies (
      code TEXT PRIMARY KEY,
      symbol TEXT NOT NULL,
      name TEXT NOT NULL,
      rate_to_usd DOUBLE PRECISION NOT NULL,
      decimals INTEGER NOT NULL DEFAULT 2,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS public.tax_rates (
      id TEXT PRIMARY KEY,
      country_code TEXT NOT NULL UNIQUE,
      country_name TEXT NOT NULL,
      tax_type TEXT NOT NULL,
      rate_bps INTEGER NOT NULL,
      applies_to_virtual INTEGER NOT NULL DEFAULT 1,
      applies_to_physical INTEGER NOT NULL DEFAULT 1,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS public.i18n_translations (
      id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      locale TEXT NOT NULL,
      t_key TEXT NOT NULL,
      t_value TEXT NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(locale, t_key)
    );

    CREATE TABLE IF NOT EXISTS public.rbac_roles (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      permissions_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS public.users (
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
      monthly_virtual_spend_cny BIGINT NOT NULL DEFAULT 0,
      gdpr_consent_json TEXT DEFAULT '{}',
      risk_score INTEGER NOT NULL DEFAULT 0,
      risk_tags_json TEXT DEFAULT '[]',
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      last_login_at TIMESTAMPTZ
    );

    CREATE TABLE IF NOT EXISTS public.otp_codes (
      id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      target TEXT NOT NULL,
      channel TEXT NOT NULL,
      code TEXT NOT NULL,
      purpose TEXT NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS public.oauth_identities (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
      provider TEXT NOT NULL,
      provider_uid TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(provider, provider_uid)
    );

    CREATE TABLE IF NOT EXISTS public.games (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name_json TEXT NOT NULL,
      webhook_url TEXT NOT NULL,
      webhook_secret TEXT NOT NULL,
      servers_json TEXT NOT NULL,
      sandbox_fail_rate INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS public.game_characters (
      id TEXT PRIMARY KEY,
      game_id TEXT NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
      server_id TEXT NOT NULL,
      server_name TEXT NOT NULL,
      uid TEXT NOT NULL,
      character_name TEXT NOT NULL,
      level INTEGER NOT NULL DEFAULT 1,
      job_class TEXT NOT NULL DEFAULT 'Vanguard',
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      UNIQUE(game_id, server_id, uid)
    );

    CREATE TABLE IF NOT EXISTS public.game_mailbox (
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
      delivered_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS public.user_game_bindings (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
      game_id TEXT NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
      server_id TEXT NOT NULL,
      server_name TEXT NOT NULL,
      character_uid TEXT NOT NULL,
      character_name TEXT NOT NULL,
      character_level INTEGER NOT NULL DEFAULT 1,
      is_default INTEGER NOT NULL DEFAULT 0,
      verified_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, game_id, server_id, character_uid)
    );

    CREATE TABLE IF NOT EXISTS public.categories (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      product_type TEXT NOT NULL,
      name_json TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS public.products (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      product_type TEXT NOT NULL,
      category_id TEXT NOT NULL REFERENCES public.categories(id),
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
      flash_sale_end_at TIMESTAMPTZ,
      limit_per_account INTEGER NOT NULL DEFAULT 0,
      limit_per_character INTEGER NOT NULL DEFAULT 0,
      limit_per_phone INTEGER NOT NULL DEFAULT 0,
      limit_per_ip INTEGER NOT NULL DEFAULT 0,
      refundable_policy TEXT NOT NULL DEFAULT 'VIRTUAL_FAIL_ONLY',
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      sales_count INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS public.product_skus (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
      sku_code TEXT NOT NULL UNIQUE,
      name_json TEXT NOT NULL,
      attributes_json TEXT NOT NULL DEFAULT '{}',
      prices_json TEXT NOT NULL,
      original_prices_json TEXT NOT NULL DEFAULT '{}',
      stock INTEGER NOT NULL DEFAULT 0,
      reserved_stock INTEGER NOT NULL DEFAULT 0,
      weight_grams INTEGER NOT NULL DEFAULT 0,
      game_item_payload_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'ACTIVE'
    );

    CREATE TABLE IF NOT EXISTS public.cdk_inventory (
      id TEXT PRIMARY KEY,
      sku_id TEXT NOT NULL REFERENCES public.product_skus(id) ON DELETE CASCADE,
      code_encrypted TEXT NOT NULL,
      code_masked TEXT NOT NULL,
      batch_no TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'AVAILABLE',
      order_id TEXT,
      issued_to_user_id TEXT,
      issued_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS public.cart_items (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
      site_code TEXT NOT NULL,
      product_id TEXT NOT NULL,
      sku_id TEXT NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 1,
      selected INTEGER NOT NULL DEFAULT 1,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, site_code, sku_id)
    );

    CREATE TABLE IF NOT EXISTS public.addresses (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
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
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS public.shipping_templates (
      id TEXT PRIMARY KEY,
      name_json TEXT NOT NULL,
      site_code TEXT NOT NULL,
      regions_json TEXT NOT NULL,
      base_fee_minor BIGINT NOT NULL,
      free_threshold_minor BIGINT NOT NULL,
      currency TEXT NOT NULL,
      estimated_days TEXT NOT NULL,
      tariff_notice_json TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS public.carriers (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      site_code TEXT NOT NULL,
      tracking_url_template TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS public.coupons (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      title_json TEXT NOT NULL,
      site_code TEXT NOT NULL,
      discount_type TEXT NOT NULL,
      discount_value BIGINT NOT NULL,
      min_spend_minor BIGINT NOT NULL DEFAULT 0,
      currency TEXT NOT NULL,
      applicable_types_json TEXT NOT NULL DEFAULT '["ALL"]',
      total_quota INTEGER NOT NULL DEFAULT 1000,
      claimed_count INTEGER NOT NULL DEFAULT 0,
      starts_at TIMESTAMPTZ NOT NULL,
      ends_at TIMESTAMPTZ NOT NULL,
      status TEXT NOT NULL DEFAULT 'ACTIVE'
    );

    CREATE TABLE IF NOT EXISTS public.user_coupons (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
      coupon_id TEXT NOT NULL REFERENCES public.coupons(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'UNUSED',
      order_id TEXT,
      claimed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      used_at TIMESTAMPTZ
    );

    CREATE TABLE IF NOT EXISTS public.promo_cdk_batches (
      id TEXT PRIMARY KEY,
      batch_no TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      site_code TEXT NOT NULL,
      reward_type TEXT NOT NULL,
      reward_payload_json TEXT NOT NULL,
      game_id TEXT,
      total_count INTEGER NOT NULL,
      redeemed_count INTEGER NOT NULL DEFAULT 0,
      expires_at TIMESTAMPTZ NOT NULL,
      created_by TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS public.promo_cdk_codes (
      id TEXT PRIMARY KEY,
      batch_id TEXT NOT NULL REFERENCES public.promo_cdk_batches(id) ON DELETE CASCADE,
      code TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'UNUSED',
      redeemed_by_user_id TEXT,
      character_uid TEXT,
      redeemed_at TIMESTAMPTZ
    );

    CREATE TABLE IF NOT EXISTS public.orders (
      id TEXT PRIMARY KEY,
      order_no TEXT NOT NULL UNIQUE,
      idempotency_key TEXT UNIQUE,
      user_id TEXT NOT NULL REFERENCES public.users(id),
      site_code TEXT NOT NULL,
      currency TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING_PAYMENT',
      payment_status TEXT NOT NULL DEFAULT 'UNPAID',
      fulfillment_status TEXT NOT NULL DEFAULT 'PENDING',
      has_virtual INTEGER NOT NULL DEFAULT 0,
      has_physical INTEGER NOT NULL DEFAULT 0,
      has_cdk INTEGER NOT NULL DEFAULT 0,
      subtotal_minor BIGINT NOT NULL,
      discount_minor BIGINT NOT NULL DEFAULT 0,
      shipping_minor BIGINT NOT NULL DEFAULT 0,
      tax_minor BIGINT NOT NULL DEFAULT 0,
      tax_rate_bps INTEGER NOT NULL DEFAULT 0,
      total_minor BIGINT NOT NULL,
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
      expires_at TIMESTAMPTZ NOT NULL,
      paid_at TIMESTAMPTZ,
      completed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS public.order_items (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL,
      sku_id TEXT NOT NULL,
      product_type TEXT NOT NULL,
      title_snapshot TEXT NOT NULL,
      sku_name_snapshot TEXT NOT NULL,
      image_snapshot TEXT DEFAULT '',
      unit_price_minor BIGINT NOT NULL,
      quantity INTEGER NOT NULL,
      total_minor BIGINT NOT NULL,
      game_item_payload_json TEXT DEFAULT '[]',
      issued_cdks_json TEXT DEFAULT '[]',
      delivery_status TEXT NOT NULL DEFAULT 'PENDING'
    );

    CREATE TABLE IF NOT EXISTS public.payments (
      id TEXT PRIMARY KEY,
      payment_no TEXT NOT NULL UNIQUE,
      order_id TEXT NOT NULL REFERENCES public.orders(id),
      order_no TEXT NOT NULL,
      site_code TEXT NOT NULL,
      channel TEXT NOT NULL,
      amount_minor BIGINT NOT NULL,
      currency TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'INITIATED',
      gateway_trade_no TEXT UNIQUE,
      callback_signature_valid INTEGER NOT NULL DEFAULT 0,
      raw_callback_masked_json TEXT DEFAULT '{}',
      paid_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS public.refunds (
      id TEXT PRIMARY KEY,
      refund_no TEXT NOT NULL UNIQUE,
      order_id TEXT NOT NULL REFERENCES public.orders(id),
      order_no TEXT NOT NULL,
      payment_id TEXT,
      user_id TEXT NOT NULL,
      amount_minor BIGINT NOT NULL,
      currency TEXT NOT NULL,
      reason TEXT NOT NULL,
      refund_type TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING_REVIEW',
      reviewed_by TEXT,
      review_note TEXT DEFAULT '',
      gateway_refund_no TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      processed_at TIMESTAMPTZ
    );

    CREATE TABLE IF NOT EXISTS public.fulfillment_jobs (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
      order_no TEXT NOT NULL,
      order_item_id TEXT NOT NULL,
      job_type TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'QUEUED',
      attempts INTEGER NOT NULL DEFAULT 0,
      max_attempts INTEGER NOT NULL DEFAULT 4,
      next_retry_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      last_error TEXT DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS public.invoices (
      id TEXT PRIMARY KEY,
      invoice_no TEXT NOT NULL UNIQUE,
      order_id TEXT NOT NULL REFERENCES public.orders(id),
      order_no TEXT NOT NULL,
      user_id TEXT NOT NULL,
      site_code TEXT NOT NULL,
      invoice_type TEXT NOT NULL,
      title TEXT NOT NULL,
      tax_id TEXT DEFAULT '',
      email TEXT NOT NULL,
      amount_minor BIGINT NOT NULL,
      currency TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'REQUESTED',
      issued_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS public.tickets (
      id TEXT PRIMARY KEY,
      ticket_no TEXT NOT NULL UNIQUE,
      user_id TEXT NOT NULL REFERENCES public.users(id),
      order_id TEXT,
      order_no TEXT,
      site_code TEXT NOT NULL,
      category TEXT NOT NULL,
      subject TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'OPEN',
      priority TEXT NOT NULL DEFAULT 'NORMAL',
      assigned_to TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS public.ticket_messages (
      id TEXT PRIMARY KEY,
      ticket_id TEXT NOT NULL REFERENCES public.tickets(id) ON DELETE CASCADE,
      sender_id TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      sender_role TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS public.page_decorations (
      site_code TEXT PRIMARY KEY,
      config_json TEXT NOT NULL,
      updated_by TEXT NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS public.risk_blacklist (
      id TEXT PRIMARY KEY,
      target_type TEXT NOT NULL,
      target_value TEXT NOT NULL,
      reason TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_by TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(target_type, target_value)
    );

    CREATE TABLE IF NOT EXISTS public.audit_logs (
      id TEXT PRIMARY KEY,
      actor_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      module TEXT NOT NULL,
      target_id TEXT DEFAULT '',
      summary TEXT NOT NULL,
      ip_address TEXT DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS public.notification_logs (
      id TEXT PRIMARY KEY,
      channel TEXT NOT NULL,
      recipient_masked TEXT NOT NULL,
      template TEXT NOT NULL,
      content_preview TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'SENT',
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_orders_user ON public.orders(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_orders_site_status ON public.orders(site_code, status);
    CREATE INDEX IF NOT EXISTS idx_orders_expires ON public.orders(status, expires_at);
    CREATE INDEX IF NOT EXISTS idx_order_items_order ON public.order_items(order_id);
    CREATE INDEX IF NOT EXISTS idx_fulfillment_status ON public.fulfillment_jobs(status, next_retry_at);
    CREATE INDEX IF NOT EXISTS idx_payments_order ON public.payments(order_id);
    CREATE INDEX IF NOT EXISTS idx_products_type_status ON public.products(product_type, status);
    CREATE INDEX IF NOT EXISTS idx_cdk_sku_status ON public.cdk_inventory(sku_id, status);
  `);
}

async function initSqliteSchema(db: DbClient) {
  await db.exec(`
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

export async function writeAuditLog(params: {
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
  await db
    .prepare(
      `INSERT INTO audit_logs (id, actor_id, actor_name, actor_role, action, module, target_id, summary, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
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

export async function writeNotificationLog(params: {
  channel: 'SMS' | 'EMAIL' | 'WEBHOOK';
  recipientMasked: string;
  template: string;
  contentPreview: string;
  status?: string;
}) {
  const db = getDb();
  const id = `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  await db
    .prepare(
      `INSERT INTO notification_logs (id, channel, recipient_masked, template, content_preview, status)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      params.channel,
      params.recipientMasked,
      params.template,
      params.contentPreview,
      params.status || 'SENT'
    );
}
