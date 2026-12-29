import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

export const config = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  appBaseUrl: process.env.APP_BASE_URL || 'http://127.0.0.1:4000',
  clientBaseUrl: process.env.CLIENT_BASE_URL || 'http://127.0.0.1:5173',
  databaseUrl: (process.env.DATABASE_URL || '').trim(),
  dbPath: path.resolve(process.cwd(), process.env.DB_PATH || './data/bangdream_store.db'),
  jwtSecret: process.env.JWT_SECRET || 'bangdream-dev-jwt-secret-change-in-production-32bytes',
  paymentWebhookSecret: process.env.PAYMENT_WEBHOOK_SECRET || 'bangdream-payment-hmac-secret-2026',
  gameWebhookSecret: process.env.GAME_WEBHOOK_SECRET || 'bangdream-game-hmac-secret-2026',
  cdkEncryptionKey: process.env.CDK_ENCRYPTION_KEY || 'bangdream-cdk-aes256-key-32char!',
  cnSiteHost: process.env.CN_SITE_HOST || 'cn.store.bangdream-shop.com',
  globalSiteHost: process.env.GLOBAL_SITE_HOST || 'global.store.bangdream-shop.com',
  orderTimeoutMinutes: Number(process.env.ORDER_TIMEOUT_MINUTES || 15),
};
