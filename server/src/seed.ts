import { getDb, writeAuditLog } from './db';
import { config } from './config';
import { encryptSecret, generateCode, hashPassword, maskCdk } from './security';
import type { PageDecorationConfig } from '../../shared/types';

export async function seedDatabaseIfEmpty() {
  const rootDb = getDb();
  const siteCount = (await rootDb.prepare('SELECT COUNT(*) as c FROM sites').get()) as { c: number };
  if (Number(siteCount.c) > 0) return;

  console.log('[Seed] Initializing BanG Dream! Girls Band Party! Official Store database...');

  await rootDb.transaction(async (db) => {

  // 1. Sites (Plan A: Single Core, CN + Global Sites)
  const insertSite = db.prepare(`
    INSERT INTO sites (
      code, name_json, default_locale, supported_locales_json, default_currency,
      supported_currencies_json, pricing_mode, payment_channels_json, oauth_providers_json,
      anti_addiction_enabled, gdpr_enabled, icp_filing_no, edi_license_no, police_filing_no,
      company_name_json, support_email, domain
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  await insertSite.run(
    'cn',
    JSON.stringify({ 'zh-CN': '《BanG Dream! 少女乐团派对!》中国大陆官方商城', 'en-US': 'BanG Dream! Official Store (CN)' }),
    'zh-CN',
    JSON.stringify(['zh-CN', 'zh-TW']),
    'CNY',
    JSON.stringify(['CNY']),
    'LOCAL_PRICE',
    JSON.stringify(['wechat', 'alipay', 'unionpay']),
    JSON.stringify(['wechat', 'qq']),
    1,
    0,
    '沪ICP备2026060519号-1',
    '沪B2-20260927 (EDI)',
    '沪公网安备 31011002006688号',
    JSON.stringify({ 'zh-CN': '©BanG Dream! Project ©Bushiroad · 简中官方直营独立商城', 'en-US': '©BanG Dream! Project ©Bushiroad · CN Direct Store' }),
    'support-cn@bangdream-shop.com',
    config.cnSiteHost
  );

  await insertSite.run(
    'global',
    JSON.stringify({ 'zh-CN': 'BanG Dream! 全球官方商城（海外）', 'zh-TW': 'BanG Dream! 全球官方商城', 'en-US': 'BanG Dream! Girls Band Party! Global Official Store', 'ja-JP': 'バンドリ！ ガールズバンドパーティ！公式ストア' }),
    'en-US',
    JSON.stringify(['en-US', 'ja-JP', 'zh-TW', 'zh-CN']),
    'USD',
    JSON.stringify(['USD', 'EUR', 'JPY', 'GBP']),
    'LOCAL_PRICE',
    JSON.stringify(['stripe', 'paypal', 'card', 'apple_pay', 'google_pay']),
    JSON.stringify(['google', 'apple']),
    0,
    1,
    '',
    '',
    '',
    JSON.stringify({ 'zh-CN': '©BanG Dream! Project ©Bushiroad Global Store', 'en-US': '©BanG Dream! Project ©Bushiroad International Store', 'ja-JP': '©BanG Dream! Project ©bushiroad All Rights Reserved.' }),
    'support-global@bangdream-shop.com',
    config.globalSiteHost
  );

  // 2. Currencies
  const insertCurrency = db.prepare(`INSERT INTO currencies (code, symbol, name, rate_to_usd, decimals) VALUES (?, ?, ?, ?, ?)`);
  await insertCurrency.run('CNY', '¥', '人民币 (CNY)', 7.2, 2);
  await insertCurrency.run('USD', '$', 'US Dollar (USD)', 1.0, 2);
  await insertCurrency.run('EUR', '€', 'Euro (EUR)', 0.92, 2);
  await insertCurrency.run('JPY', '¥', '日本円 (JPY)', 152.0, 0);
  await insertCurrency.run('GBP', '£', 'British Pound (GBP)', 0.79, 2);

  // 3. Tax Rates (Overseas VAT / GST / Sales Tax + CN Tax-inclusive)
  const insertTax = db.prepare(`
    INSERT INTO tax_rates (id, country_code, country_name, tax_type, rate_bps, applies_to_virtual, applies_to_physical, active)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1)
  `);
  await insertTax.run('tax_cn', 'CN', '中国大陆 (含税)', 'VAT_INCLUSIVE', 0, 0, 0);
  await insertTax.run('tax_us', 'US', 'United States (Est. Sales Tax)', 'SALES_TAX', 825, 1, 1);
  await insertTax.run('tax_gb', 'GB', 'United Kingdom (VAT)', 'VAT', 2000, 1, 1);
  await insertTax.run('tax_de', 'DE', 'Germany (MwSt / VAT)', 'VAT', 1900, 1, 1);
  await insertTax.run('tax_fr', 'FR', 'France (TVA / VAT)', 'VAT', 2000, 1, 1);
  await insertTax.run('tax_jp', 'JP', 'Japan (消費税 10%)', 'GST', 1000, 1, 1);
  await insertTax.run('tax_sg', 'SG', 'Singapore (GST)', 'GST', 900, 1, 1);
  await insertTax.run('tax_au', 'AU', 'Australia (GST)', 'GST', 1000, 1, 1);
  await insertTax.run('tax_ca', 'CA', 'Canada (GST/HST)', 'GST', 500, 1, 1);

  // 4. RBAC Roles (PRD Section 2 & 4.2)
  const insertRole = db.prepare(`INSERT INTO rbac_roles (id, code, name, description, permissions_json) VALUES (?, ?, ?, ?, ?)`);
  await insertRole.run('role_admin', 'ADMIN', '超级管理员', '拥有全平台所有模块权限、RBAC权限管理、审计日志与系统配置', JSON.stringify(['*']));
  await insertRole.run('role_operator', 'OPERATOR', '商城运营人员', '商品上架/调价、乐队活动、营销优惠券、CDK批次、物流模板、页面装修、多语言配置、数据看板', JSON.stringify(['dashboard:read', 'products:manage', 'games:manage', 'marketing:manage', 'logistics:manage', 'decoration:manage', 'i18n:manage', 'orders:read']));
  await insertRole.run('role_support', 'SUPPORT', '售后客服人员', '订单查询、谷子改址、星石异常人工补发、退款审核、工单流转、用户查询', JSON.stringify(['dashboard:read', 'orders:read', 'orders:ship', 'orders:redeliver', 'orders:refund', 'orders:address', 'tickets:manage', 'users:read']));
  await insertRole.run('role_finance', 'FINANCE', '财务对账专员', '支付/退款流水、渠道对账单CSV导出、退款审核、发票与收据开具、数据看板', JSON.stringify(['dashboard:read', 'finance:read', 'finance:export', 'finance:invoice', 'orders:read', 'orders:refund']));

  // 5. Users (Staff + Demo BanG Dream! Players)
  const insertUser = db.prepare(`
    INSERT INTO users (
      id, email, phone, password_hash, nickname, site_code, role, rbac_role_id,
      status, real_name_verified, real_name_masked, age_group, monthly_virtual_spend_cny, gdpr_consent_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?, ?, ?)
  `);

  await insertUser.run('usr_admin', 'admin@bangdream-shop.com', '13800000001', hashPassword('Admin@2026'), 'CiRCLE 总管理员', 'cn', 'ADMIN', 'role_admin', 1, '管**', 'ADULT', 0, '{"essential":true,"analytics":true,"marketing":false}');
  await insertUser.run('usr_ops', 'ops@bangdream-shop.com', '13800000002', hashPassword('Ops@2026'), 'CiRCLE 商城运营专员', 'cn', 'OPERATOR', 'role_operator', 1, '运**', 'ADULT', 0, '{"essential":true}');
  await insertUser.run('usr_support', 'support@bangdream-shop.com', '13800000003', hashPassword('Support@2026'), '麻里奈客服主管', 'cn', 'SUPPORT', 'role_support', 1, '客**', 'ADULT', 0, '{"essential":true}');
  await insertUser.run('usr_finance', 'finance@bangdream-shop.com', '13800000004', hashPassword('Finance@2026'), '财务对账中心', 'cn', 'FINANCE', 'role_finance', 1, '财**', 'ADULT', 0, '{"essential":true}');

  // Demo Players (Adult CN/Global, Minor CN Anti-addiction, Overseas EN/JP)
  await insertUser.run('usr_player1', 'player@bangdream-shop.com', '13800138000', hashPassword('Player@2026'), '灯推邦邦人', 'cn', 'CUSTOMER', null, 1, '林*', 'ADULT', 12800, '{"essential":true,"analytics":true,"marketing":true}');
  await insertUser.run('usr_minor1', 'minor@bangdream-shop.com', '13900139000', hashPassword('Minor@2026'), '见习工作人员(未成年测)', 'cn', 'CUSTOMER', null, 1, '陈*', 'AGE_8_16', 16000, '{"essential":true}');
  await insertUser.run('usr_global1', 'yukina.fan@example.com', '+14155550199', hashPassword('Global@2026'), 'Alex · Roselia Fan', 'global', 'CUSTOMER', null, 0, '', 'ADULT', 0, '{"essential":true,"analytics":true,"marketing":false}');

  // 6. Game & Built-in Garupa Sandbox Characters
  const insertGame = db.prepare(`
    INSERT INTO games (id, code, name_json, webhook_url, webhook_secret, servers_json, sandbox_fail_rate, status)
    VALUES (?, ?, ?, ?, ?, ?, 0, 'ACTIVE')
  `);
  await insertGame.run(
    'game_garupa',
    'BANGDREAM_GBP',
    JSON.stringify({
      'zh-CN': 'BanG Dream! 少女乐团派对!',
      'zh-TW': 'BanG Dream! 少女樂團派對!',
      'en-US': 'BanG Dream! Girls Band Party!',
      'ja-JP': 'バンドリ！ ガールズバンドパーティ！',
    }),
    `${config.appBaseUrl}/mock-game/deliver`,
    config.gameWebhookSecret,
    JSON.stringify([
      { id: 'cn-bili', name: '简中服 · CiRCLE 官方区', siteCode: 'cn' },
      { id: 'cn-ios', name: '简中服 · 星之鼓动 iOS区', siteCode: 'cn' },
      { id: 'jp-main', name: '日服 · Japan (JP)', siteCode: 'global' },
      { id: 'en-ww', name: '国际服 · Worldwide (EN)', siteCode: 'global' },
      { id: 'tw-main', name: '繁中服 · 港澳台区 (TW)', siteCode: 'global' },
    ])
  );

  const insertChar = db.prepare(`
    INSERT INTO game_characters (id, game_id, server_id, server_name, uid, character_name, level, job_class)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  await insertChar.run('char_1', 'game_garupa', 'cn-bili', '简中服 · CiRCLE 官方区', '10008888', 'CiRCLE工作人员_小灯推', 218, 'MyGO!!!!! 推し');
  await insertChar.run('char_2', 'game_garupa', 'cn-ios', '简中服 · 星之鼓动 iOS区', '10009999', '花咲川吉他手_香澄', 185, "Poppin'Party 推し");
  await insertChar.run('char_3', 'game_garupa', 'cn-bili', '简中服 · CiRCLE 官方区', '10006666', '见习邦邦人_小陈', 62, 'Afterglow 推し');
  await insertChar.run('char_4', 'game_garupa', 'en-ww', '国际服 · Worldwide (EN)', '80001001', 'Roselia_YukinaFan', 240, 'Roselia Devotee');
  await insertChar.run('char_5', 'game_garupa', 'jp-main', '日服 · Japan (JP)', '90002002', 'アノン_TOKYO', 196, 'MyGO!!!!! 推し');
  await insertChar.run('char_6', 'game_garupa', 'tw-main', '繁中服 · 港澳台区 (TW)', '70005678', '祥子大小姐的鍵盤', 172, 'Ave Mujica 推し');

  const insertBind = db.prepare(`
    INSERT INTO user_game_bindings (id, user_id, game_id, server_id, server_name, character_uid, character_name, character_level, is_default)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  await insertBind.run('bind_1', 'usr_player1', 'game_garupa', 'cn-bili', '简中服 · CiRCLE 官方区', '10008888', 'CiRCLE工作人员_小灯推', 218, 1);
  await insertBind.run('bind_2', 'usr_player1', 'game_garupa', 'en-ww', '国际服 · Worldwide (EN)', '80001001', 'Roselia_YukinaFan', 240, 0);
  await insertBind.run('bind_3', 'usr_minor1', 'game_garupa', 'cn-bili', '简中服 · CiRCLE 官方区', '10006666', '见习邦邦人_小陈', 62, 1);
  await insertBind.run('bind_4', 'usr_global1', 'game_garupa', 'en-ww', '国际服 · Worldwide (EN)', '80001001', 'Roselia_YukinaFan', 240, 1);

  // 7. Categories (Pure sales categories)
  const insertCat = db.prepare(`INSERT INTO categories (id, slug, product_type, name_json, sort_order) VALUES (?, ?, ?, ?, ?)`);
  await insertCat.run('cat_virtual', 'virtual-items', 'VIRTUAL_ITEM', JSON.stringify({ 'zh-CN': '星石与数字周边', 'zh-TW': '星石與數位周邊', 'en-US': 'Star Gems & Digital', 'ja-JP': 'スター・デジタル' }), 1);
  await insertCat.run('cat_bundle', 'bundles', 'BUNDLE', JSON.stringify({ 'zh-CN': '限定纪念礼包', 'zh-TW': '限定紀念禮包', 'en-US': 'Anniversary Bundles', 'ja-JP': '記念パック' }), 2);
  await insertCat.run('cat_physical', 'merchandise', 'PHYSICAL', JSON.stringify({ 'zh-CN': '官方正版谷子', 'zh-TW': '官方正版周邊', 'en-US': 'Official Band Merch', 'ja-JP': '公式バンドグッズ' }), 3);
  await insertCat.run('cat_cdk', 'cdk-codes', 'CDK', JSON.stringify({ 'zh-CN': '月卡 / 激活码', 'zh-TW': '月卡 / 激活碼', 'en-US': 'Passes & Gift Codes', 'ja-JP': 'パス・ギフトコード' }), 4);

  // 8. Authentic BanG Dream! 12-Product Catalog across all 4 types & bands
  const flashEnd = new Date(Date.now() + 72 * 3600 * 1000).toISOString();
  const insertProd = db.prepare(`
    INSERT INTO products (
      id, slug, product_type, category_id, game_id, band_code, site_scope, title_json, subtitle_json,
      description_json, usage_guide_json, delivery_info_json, faq_json, images_json, video_url,
      tags_json, is_flash_sale, flash_sale_end_at, limit_per_account, limit_per_character,
      limit_per_phone, limit_per_ip, refundable_policy, status, sales_count, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?)
  `);

  const insertSku = db.prepare(`
    INSERT INTO product_skus (
      id, product_id, sku_code, name_json, attributes_json, prices_json, original_prices_json,
      stock, weight_grams, game_item_payload_json, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')
  `);

  // P1: Star Gems Direct Top-Up (VIRTUAL_ITEM)
  await insertProd.run(
    'prod_star_topup', 'bangdream-star-gems-topup', 'VIRTUAL_ITEM', 'cat_virtual', 'game_garupa', 'ALL_BANDS', 'BOTH',
    JSON.stringify({ 'zh-CN': '《少女乐团派对!》星石官方独立站直充（加赠 10%）', 'zh-TW': '《少女樂團派對!》星石官方直儲（加贈 10%）', 'en-US': 'BanG Dream! Star Gems Direct Top-Up (+10% Web Bonus)', 'ja-JP': 'ガルパ スター公式直接チャージ（+10%増量）' }),
    JSON.stringify({ 'zh-CN': '官方直营免渠道抽成 · 全档位额外加赠 10% 免费星石 · 秒发游戏礼物箱', 'en-US': 'Direct from official web store · +10% bonus free Stars on every tier · Instant Present Box delivery', 'ja-JP': '公式直販限定+10%無償スター付き・即時反映' }),
    JSON.stringify({ 'zh-CN': '星石（Star Gems）为《BanG Dream! 少女乐团派对!》官方通用高级货币，可用于限定乐队招募（如 MyGO!!!!! / Roselia / Ave Mujica 卡池）、演出体力回复与精选商店兑换。官方独立站直充额外加赠 10% 免费星石。', 'en-US': 'Official Star Gems top-up for BanG Dream! Girls Band Party! Use for limited Band Gachas, LIVE boosts, and costumes. Enjoy 10% bonus Stars exclusively on the official independent store.' }),
    JSON.stringify({ 'zh-CN': '1. 购买前绑定您的《少女乐团派对!》玩家 ID 与所在区服；\n2. 支付成功后 3~15 秒内直发至游戏内【礼物箱】；\n3. 付费星石与官网加赠免费星石同步入账，支持游戏内付费限定十连招募。', 'en-US': '1. Bind your Player ID & Server (CN/JP/EN/TW).\n2. Credited directly to your in-game Present Box within seconds.\n3. Both Paid Stars and +10% Web Bonus Stars arrive automatically.' }),
    JSON.stringify({ 'zh-CN': '发货方式：游戏服务端签名 API 自动直发礼物箱（含失败重试与人工补发保障）。\n合规提示：国内站未成年人受单笔及月度消费限额保护。', 'en-US': 'Fulfillment: Signed Game Server API direct delivery with auto-retry protection. Non-refundable once credited.' }),
    JSON.stringify([
      { q: { 'zh-CN': '独立站充值的星石算“付费星石”吗？', 'en-US': 'Do base Stars count as Paid Stars for Paid Gachas?' }, a: { 'zh-CN': '是的！基础档位星石均为【付费星石】，可直接抽取必得 4★/5★ 付费招募池；额外加赠的 10% 为【免费星石】。', 'en-US': 'Yes! Base tier Stars are credited as Paid Stars; the +10% web-store bonus is credited as Free Stars.' } }
    ]),
    JSON.stringify(['/assets/prod-star-gems.jpg', '/assets/official-kv-gbp.jpg']),
    null,
    JSON.stringify(['加赠10%', '秒发礼物箱', '付费星石']),
    0, null, 20, 20, 30, 50, 'VIRTUAL_FAIL_ONLY', 38420, 1
  );
  await insertSku.run('sku_star_300', 'prod_star_topup', 'BD-STAR-300',
    JSON.stringify({ 'zh-CN': '300 付费星石 + 赠 30 免费星石', 'en-US': '300 Paid Stars + 30 Bonus', 'ja-JP': '有償スター300＋無償30' }),
    JSON.stringify({ tier: '300+30' }),
    JSON.stringify({ CNY: 3000, USD: 499, EUR: 449, JPY: 720, GBP: 399 }),
    JSON.stringify({ CNY: 3000, USD: 499, EUR: 449, JPY: 720, GBP: 399 }),
    9999, 0, JSON.stringify([{ itemCode: 'CURR_STAR_GEM', itemName: { 'zh-CN': '星石 (含10%加赠)', 'en-US': 'Star Gems (+10%)' }, quantity: 330 }])
  );
  await insertSku.run('sku_star_980', 'prod_star_topup', 'BD-STAR-980',
    JSON.stringify({ 'zh-CN': '980 付费星石 + 赠 98 免费星石', 'en-US': '980 Paid Stars + 98 Bonus', 'ja-JP': '有償スター980＋無償98' }),
    JSON.stringify({ tier: '980+98' }),
    JSON.stringify({ CNY: 9800, USD: 1499, EUR: 1399, JPY: 2200, GBP: 1199 }),
    JSON.stringify({ CNY: 9800, USD: 1499, EUR: 1399, JPY: 2200, GBP: 1199 }),
    9999, 0, JSON.stringify([{ itemCode: 'CURR_STAR_GEM', itemName: { 'zh-CN': '星石 (含10%加赠)', 'en-US': 'Star Gems (+10%)' }, quantity: 1078 }])
  );
  await insertSku.run('sku_star_3280', 'prod_star_topup', 'BD-STAR-3280',
    JSON.stringify({ 'zh-CN': '3280 付费星石 + 赠 328 免费星石', 'en-US': '3,280 Paid Stars + 328 Bonus', 'ja-JP': '有償スター3,280＋無償328' }),
    JSON.stringify({ tier: '3280+328' }),
    JSON.stringify({ CNY: 32800, USD: 4999, EUR: 4599, JPY: 7400, GBP: 3999 }),
    JSON.stringify({ CNY: 32800, USD: 4999, EUR: 4599, JPY: 7400, GBP: 3999 }),
    9999, 0, JSON.stringify([{ itemCode: 'CURR_STAR_GEM', itemName: { 'zh-CN': '星石 (含10%加赠)', 'en-US': 'Star Gems (+10%)' }, quantity: 3608 }])
  );
  await insertSku.run('sku_star_6480', 'prod_star_topup', 'BD-STAR-6480',
    JSON.stringify({ 'zh-CN': '6480 付费星石 + 赠 648 免费星石（大R首选）', 'en-US': '6,480 Paid Stars + 648 Bonus (Best Value)', 'ja-JP': '有償スター6,480＋無償648' }),
    JSON.stringify({ tier: '6480+648' }),
    JSON.stringify({ CNY: 64800, USD: 9999, EUR: 9199, JPY: 14800, GBP: 7999 }),
    JSON.stringify({ CNY: 64800, USD: 9999, EUR: 9199, JPY: 14800, GBP: 7999 }),
    9999, 0, JSON.stringify([{ itemCode: 'CURR_STAR_GEM', itemName: { 'zh-CN': '星石 (含10%加赠)', 'en-US': 'Star Gems (+10%)' }, quantity: 7128 }])
  );

  // P2: MyGO!!!!! Digital Collection "良辰共此曲" (PDF Page 10 - 67w+ hit!)
  await insertProd.run(
    'prod_mygo_collection', 'mygo-digital-collection-set', 'VIRTUAL_ITEM', 'cat_virtual', 'game_garupa', 'MYGO', 'BOTH',
    JSON.stringify({ 'zh-CN': '【数字周边】MyGO!!!!! 官方数字收藏集「良辰共此曲」明码典藏套组', 'zh-TW': '【數位周邊】MyGO!!!!! 官方數位收藏集「良辰共此曲」', 'en-US': '[Digital Merch] MyGO!!!!! Official Digital Card & Voice Collection', 'ja-JP': '【デジタルグッズ】MyGO!!!!! 公式デジタルコレクションセット' }),
    JSON.stringify({ 'zh-CN': '超强画师阵容 + 独家定制5人语音 + 专属编号数字卡牌与头像框 · 累计热销67万+份', 'en-US': 'Exclusive illustrated digital cards + 5-member custom voice lines + serialized avatar frame', 'ja-JP': '豪華イラスト＋録り下ろし限定ボイス＋シリアル付フレーム' }),
    JSON.stringify({ 'zh-CN': 'MyGO!!!!! 现象级官方数字周边收藏套组！独立站合规采用【明码标价自选角色单套 / 全员典藏套盒】（无盲盒抽奖风险），内含独立编号动态数字卡牌、声优独家定制音声、专属动态头像框与表情包，下单直发游戏礼物箱及个人数字藏品柜。', 'en-US': 'Official MyGO!!!!! digital collector edition featuring serialized animated cards, exclusive cast voice tracks for Tomori, Anon, Soyo, Rana & Taki, and limited profile frames. Direct transparent pricing (no blind-box RNG).' }),
    JSON.stringify({ 'zh-CN': '选择喜欢的成员单人典藏包或 MyGO!!!!! 五人全员豪华典藏集，绑定游戏 ID 支付后立即直发礼物箱。', 'en-US': 'Choose a member set or full 5-member Collector Set. Delivered directly to your bound BanG Dream! Player ID.' }),
    JSON.stringify({ 'zh-CN': '合规声明：本独立站仅提供明码标价固定内容数字藏品套组，不涉及盲盒概率抽奖。数字商品直发后不支持无理由退换。', 'en-US': 'Transparent fixed-content digital collection (no randomized lootbox). Delivered directly via Game API.' }),
    JSON.stringify([
      { q: { 'zh-CN': '包含哪些成员的专属定制音声？', 'en-US': 'Which members have custom voice lines?' }, a: { 'zh-CN': '全员豪华套盒完整收录高松灯、千早爱音、长崎爽世、要乐奈、椎名立希 5 位成员的独家中文/日文问候与互动语音。', 'en-US': 'The full set includes exclusive voice lines from all 5 members: Tomori, Anon, Soyo, Rana, and Taki.' } }
    ]),
    JSON.stringify(['/assets/studio-mygo-cards.jpg', '/assets/hero-mygo.jpg']),
    null,
    JSON.stringify(['MyGO!!!!!', '独家定制音声', '累计67w+']),
    1, flashEnd, 5, 5, 5, 10, 'VIRTUAL_FAIL_ONLY', 67420, 2
  );
  await insertSku.run('sku_mygo_single', 'prod_mygo_collection', 'BD-MYGO-DC-SINGLE',
    JSON.stringify({ 'zh-CN': '单人精选套组（高松灯/千早爱音自选编号卡+单人音声+头像框）', 'en-US': 'Single Member Digital Pack (Card + Voice + Frame)', 'ja-JP': '単体メンバーパック（カード＋ボイス）' }),
    JSON.stringify({ band: 'MyGO!!!!!', type: 'Single' }),
    JSON.stringify({ CNY: 2990, USD: 499, EUR: 449, JPY: 720, GBP: 399 }),
    JSON.stringify({ CNY: 3990, USD: 699, EUR: 649, JPY: 1000, GBP: 549 }),
    5000, 0, JSON.stringify([
      { itemCode: 'DC_MYGO_CARD_1', itemName: { 'zh-CN': 'MyGO!!!!! 编号动态数字卡牌', 'en-US': 'MyGO!!!!! Animated Serial Card' }, quantity: 1 },
      { itemCode: 'DC_MYGO_VOICE_1', itemName: { 'zh-CN': '独家定制成员音声包', 'en-US': 'Exclusive Member Voice Pack' }, quantity: 1 },
      { itemCode: 'ITEM_FRAME_MYGO', itemName: { 'zh-CN': '迷途之子专属头像框', 'en-US': 'MyGO!!!!! Collector Frame' }, quantity: 1 }
    ])
  );
  await insertSku.run('sku_mygo_full5', 'prod_mygo_collection', 'BD-MYGO-DC-FULL5',
    JSON.stringify({ 'zh-CN': 'MyGO!!!!! 5人全员典藏集（全25张数字卡+5人全套定制音声+限定称号）', 'en-US': 'MyGO!!!!! Complete 5-Member Collection (25 Cards + All Voices)', 'ja-JP': 'MyGO!!!!! 5人コンプリート豪華版' }),
    JSON.stringify({ band: 'MyGO!!!!!', type: 'Full 5-Member Set' }),
    JSON.stringify({ CNY: 9900, USD: 1499, EUR: 1399, JPY: 2280, GBP: 1199 }),
    JSON.stringify({ CNY: 14900, USD: 2199, EUR: 1999, JPY: 3200, GBP: 1799 }),
    2000, 0, JSON.stringify([
      { itemCode: 'DC_MYGO_FULL25', itemName: { 'zh-CN': '「良辰共此曲」全25张编号数字卡牌', 'en-US': 'Complete 25x Serialized Digital Cards' }, quantity: 1 },
      { itemCode: 'DC_MYGO_VOICE_ALL', itemName: { 'zh-CN': '5人全套独家定制音声', 'en-US': 'Full 5-Member Exclusive Voice Set' }, quantity: 1 },
      { itemCode: 'ITEM_TITLE_MYGO', itemName: { 'zh-CN': '「一辈子一起组乐队」限定称号', 'en-US': 'Limited "Band For Life" Title' }, quantity: 1 }
    ])
  );

  // P3: Vocalist Stage Dress-Up & Costume Pack (PDF Page 8 - 2.7w+ dress-up sets!)
  await insertProd.run(
    'prod_dressup_set', 'vocalist-live-costume-dressup', 'VIRTUAL_ITEM', 'cat_virtual', 'game_garupa', 'ROSELIA', 'BOTH',
    JSON.stringify({ 'zh-CN': '【演出装扮】Roselia & 主唱限定3D演出服 + 个性主题装扮包', 'zh-TW': '【演出裝扮】Roselia & 主唱限定3D演出服套組', 'en-US': '[LIVE Costume] Roselia "Rosenchor" 3D Stage Outfit & Theme Set', 'ja-JP': '【ライブ衣装】Roselia限定3D衣装＆テーマセット' }),
    JSON.stringify({ 'zh-CN': '含游戏内3D演出服 + 专属名片背景 + 2.7w人气同款主题装扮直发', 'en-US': 'Unlocks 3D LIVE costume + exclusive profile theme + band emblem', 'ja-JP': 'ゲーム内3Dライブ衣装＋専用プロフィール背景' }),
    JSON.stringify({ 'zh-CN': '源自上海公演「Rosenchor」与五周年高人气个性装扮企划，直发游戏内 3D LIVE 演出服装与专属主界面装扮主题，支持 Roselia / Poppin\'Party / Ave Mujica 风格切换。', 'en-US': 'Official 3D LIVE stage outfit inspired by Roselia LIVE TOUR "Rosenchor" with matching profile theme and emblem.' }),
    JSON.stringify({ 'zh-CN': '绑定玩家 ID 后下单，支付即直发游戏内礼物箱，领取后于【乐队-服装】穿戴。', 'en-US': 'Delivered to Present Box immediately; equip under Band > Costumes.' }),
    JSON.stringify({ 'zh-CN': '游戏服务端 API 直发 · 异常失败支持自动重试与人工补发。', 'en-US': 'Direct API delivery with automatic retry protection.' }),
    JSON.stringify([]),
    JSON.stringify(['/assets/studio-collector-box.jpg', '/assets/official-avemujica.webp']),
    null,
    JSON.stringify(['Roselia', '3D演出服', '官方直发']),
    1, flashEnd, 2, 1, 2, 5, 'VIRTUAL_FAIL_ONLY', 27310, 3
  );
  await insertSku.run('sku_costume_roselia', 'prod_dressup_set', 'BD-COSTUME-ROSE',
    JSON.stringify({ 'zh-CN': 'Roselia「Rosenchor」蓝玫瑰全员3D演出服套装', 'en-US': 'Roselia "Rosenchor" 5-Member 3D Outfit Set', 'ja-JP': 'Roselia 5人3Dライブ衣装セット' }),
    JSON.stringify({ band: 'Roselia' }),
    JSON.stringify({ CNY: 12800, USD: 1899, EUR: 1749, JPY: 2880, GBP: 1499 }),
    JSON.stringify({ CNY: 16800, USD: 2499, EUR: 2299, JPY: 3680, GBP: 1999 }),
    1000, 0, JSON.stringify([
      { itemCode: 'COSTUME_ROSE_3D', itemName: { 'zh-CN': 'Roselia「Rosenchor」3D演出服×5', 'en-US': 'Roselia Rosenchor 3D Outfits x5' }, quantity: 1 },
      { itemCode: 'THEME_ROSE_UI', itemName: { 'zh-CN': '蓝玫瑰个性主题装扮', 'en-US': 'Blue Rose Theme Dress-Up' }, quantity: 1 }
    ])
  );
  await insertSku.run('sku_costume_avemujica', 'prod_dressup_set', 'BD-COSTUME-AVEM',
    JSON.stringify({ 'zh-CN': 'Ave Mujica 动画上映纪念·假面礼服3D套装（预约直发）', 'en-US': 'Ave Mujica Anime Debut Masquerade 3D Outfit Set', 'ja-JP': 'Ave Mujica 仮面ドレス3D衣装セット' }),
    JSON.stringify({ band: 'Ave Mujica' }),
    JSON.stringify({ CNY: 12800, USD: 1899, EUR: 1749, JPY: 2880, GBP: 1499 }),
    JSON.stringify({ CNY: 16800, USD: 2499, EUR: 2299, JPY: 3680, GBP: 1999 }),
    1000, 0, JSON.stringify([
      { itemCode: 'COSTUME_AVEM_3D', itemName: { 'zh-CN': 'Ave Mujica 假面礼服3D套装×5', 'en-US': 'Ave Mujica Masquerade 3D Outfits x5' }, quantity: 1 }
    ])
  );

  // P4: Poppin'Party 10th Anniversary Mega Bundle (PDF Page 19! Strict Limit 1!)
  await insertProd.run(
    'prod_popipa_10th', 'poppinparty-10th-anniversary-bundle', 'BUNDLE', 'cat_bundle', 'game_garupa', 'POPIPA', 'BOTH',
    JSON.stringify({ 'zh-CN': "Poppin'Party 十周年纪念超值星石补给大礼包（限购1次）", 'zh-TW': "Poppin'Party 十週年紀念超值星石補給大禮包（限購1次）", 'en-US': "Poppin'Party 10th Anniversary Star Gems Mega Bundle (Limit 1)", 'ja-JP': "Poppin'Party 10周年記念スター超お得パック（1回限定）" }),
    JSON.stringify({ 'zh-CN': '含2500星石 + 10连招募券 + 奇迹水晶×50 + 十周年纪念徽章 · 综合4.5折', 'en-US': '2,500 Stars + 10-Play Gacha Ticket + 50 Miracle Crystals + 10th Anniv. Emblem', 'ja-JP': 'スター2,500＋10連ガチャチケ＋奇跡のクリスタル50個' }),
    JSON.stringify({ 'zh-CN': "庆祝花咲川女子学园乐队 Poppin'Party 迎来十周年纪念！官方独立站独家发售超高性价比组合补给礼包，一次打包 2500 星石（可抽一次十连）、星光10连招募券×1、奇迹水晶×50与户山香澄十周年专属称号。每账号/每玩家ID限购 1 份。", 'en-US': "Celebrate Poppin'Party's 10th Anniversary with this publisher-exclusive mega bundle! Delivers 2,500 Star Gems, 1x 10-Play Gacha Ticket, 50x Miracle Crystals, and the 10th Anniversary commemorative title straight to your Present Box." }),
    JSON.stringify({ 'zh-CN': '支付后礼包内 4 项道具合并直发绑定玩家 ID 礼物箱，打开游戏即可一键领取。', 'en-US': 'All 4 bundle rewards arrive together in your in-game Present Box immediately after payment.' }),
    JSON.stringify({ 'zh-CN': '直发礼物箱 · 强风控限购：每账号限购1件，每玩家ID限购1件，同手机号限购1件。', 'en-US': 'Direct Present Box delivery · Limit 1 per account / player ID / phone.' }),
    JSON.stringify([
      { q: { 'zh-CN': '10连招募券可以用于哪些卡池？', 'en-US': 'Which gachas accept the 10-Play Ticket?' }, a: { 'zh-CN': '适用于所有常驻及十周年庆典特别招募池，永久有效不过期。', 'en-US': 'Valid on standard and 10th Anniversary celebration banners with no expiration.' } }
    ]),
    JSON.stringify(['/assets/prod-popipa-10th.jpg', '/assets/official-kv-gbp.jpg']),
    null,
    JSON.stringify(["Poppin'Party", '十周年4.5折', '限购1次']),
    1, flashEnd, 1, 1, 1, 3, 'VIRTUAL_FAIL_ONLY', 19680, 4
  );
  await insertSku.run('sku_popipa_10th', 'prod_popipa_10th', 'BD-BND-PP10TH',
    JSON.stringify({ 'zh-CN': "Poppin'Party 十周年纪念全4项豪华礼包", 'en-US': '10th Anniversary Complete 4-Item Bundle', 'ja-JP': '10周年記念4点セット' }),
    JSON.stringify({ band: "Poppin'Party", contents: '2500 Stars + 10-Ticket + 50 Crystals' }),
    JSON.stringify({ CNY: 12800, USD: 1999, EUR: 1849, JPY: 2980, GBP: 1599 }),
    JSON.stringify({ CNY: 28800, USD: 4499, EUR: 4199, JPY: 6680, GBP: 3599 }),
    2000, 0, JSON.stringify([
      { itemCode: 'CURR_STAR_GEM', itemName: { 'zh-CN': '星石 (十周年纪念)', 'en-US': 'Star Gems' }, quantity: 2500 },
      { itemCode: 'ITEM_GACHA_10TKT', itemName: { 'zh-CN': '星光10连招募券', 'en-US': 'Starlight 10-Play Gacha Ticket' }, quantity: 1 },
      { itemCode: 'ITEM_MIRACLE_CRYS', itemName: { 'zh-CN': '奇迹水晶', 'en-US': 'Miracle Crystal' }, quantity: 50 },
      { itemCode: 'ITEM_TITLE_PP10', itemName: { 'zh-CN': "Poppin'Party 十周年纪念称号", 'en-US': "Poppin'Party 10th Anniv. Title" }, quantity: 1 }
    ])
  );

  // P5: Monthly Live Pass & Tone Crystal Bundle
  await insertProd.run(
    'prod_live_pass', 'monthly-live-pass-bundle', 'BUNDLE', 'cat_bundle', 'game_garupa', 'ALL_BANDS', 'BOTH',
    JSON.stringify({ 'zh-CN': '《少女乐团派对!》月度精选演出通行证 & 音色水晶直发包', 'zh-TW': '《少女樂團派對!》月度精選演出通行證禮包', 'en-US': 'Garupa Monthly Premium LIVE Pass + Tone Crystals Bundle', 'ja-JP': 'ガルパ プレミアムハッピーBOX＆音色のクリスタルパック' }),
    JSON.stringify({ 'zh-CN': '激活月度演出通行证 + 音色水晶×30（解锁ACG经典翻唱曲）+ LIVE体力罐×10', 'en-US': 'Activates Monthly LIVE Pass + 30 Tone Crystals (for Cover Songs) + 10x Boost Drinks', 'ja-JP': '月間パス＋カバー楽曲解放用音色のクリスタル30個' }),
    JSON.stringify({ 'zh-CN': '包含月度精选通行证凭证与 30 枚音色水晶，可立即前往 CiRCLE 乐曲商店兑换《Butter-Fly》《残酷な天使のテーゼ》《only my railgun》等 450+ 首经典翻唱与原创曲目！', 'en-US': 'Unlock your Monthly LIVE Pass plus 30 Tone Crystals to redeem Elements Garden covers and original tracks in the CiRCLE Music Shop!' }),
    JSON.stringify({ 'zh-CN': '支付后自动直发至游戏内礼物箱，领取即刻激活。', 'en-US': 'Delivered straight to your Present Box; activates immediately.' }),
    JSON.stringify({ 'zh-CN': '直发礼物箱 · 每玩家 ID 每月限购 1 份。', 'en-US': 'Direct delivery · Limit 1 per player ID per month.' }),
    JSON.stringify([]),
    JSON.stringify(['/assets/prod-live-pass.jpg', '/assets/official-pass-banner.png']),
    null,
    JSON.stringify(['翻唱曲解锁', '月度必买']),
    0, null, 2, 1, 2, 4, 'VIRTUAL_FAIL_ONLY', 15240, 5
  );
  await insertSku.run('sku_pass_std', 'prod_live_pass', 'BD-PASS-STD',
    JSON.stringify({ 'zh-CN': '标准月度通行证 + 音色水晶×15', 'en-US': 'Standard LIVE Pass + 15 Tone Crystals', 'ja-JP': 'スタンダードパス＋クリスタル15個' }),
    JSON.stringify({ tier: 'Standard' }),
    JSON.stringify({ CNY: 6800, USD: 999, EUR: 949, JPY: 1500, GBP: 799 }),
    JSON.stringify({ CNY: 6800, USD: 999, EUR: 949, JPY: 1500, GBP: 799 }),
    5000, 0, JSON.stringify([
      { itemCode: 'ITEM_LIVE_PASS', itemName: { 'zh-CN': '月度演出通行证', 'en-US': 'Monthly LIVE Pass' }, quantity: 1 },
      { itemCode: 'ITEM_TONE_CRYS', itemName: { 'zh-CN': '音色水晶', 'en-US': 'Tone Crystal' }, quantity: 15 }
    ])
  );
  await insertSku.run('sku_pass_deluxe', 'prod_live_pass', 'BD-PASS-DLX',
    JSON.stringify({ 'zh-CN': '豪华通行证 + 音色水晶×30 + 体力罐×10', 'en-US': 'Deluxe LIVE Pass + 30 Tone Crystals + 10x Boosts', 'ja-JP': 'デラックスパス＋クリスタル30個' }),
    JSON.stringify({ tier: 'Deluxe' }),
    JSON.stringify({ CNY: 11800, USD: 1799, EUR: 1649, JPY: 2680, GBP: 1449 }),
    JSON.stringify({ CNY: 14800, USD: 2199, EUR: 1999, JPY: 3200, GBP: 1749 }),
    5000, 0, JSON.stringify([
      { itemCode: 'ITEM_LIVE_PASS_DLX', itemName: { 'zh-CN': '豪华演出通行证', 'en-US': 'Deluxe LIVE Pass' }, quantity: 1 },
      { itemCode: 'ITEM_TONE_CRYS', itemName: { 'zh-CN': '音色水晶', 'en-US': 'Tone Crystal' }, quantity: 30 },
      { itemCode: 'ITEM_BOOST_DRINK', itemName: { 'zh-CN': 'LIVE 体力恢复饮料', 'en-US': 'LIVE Boost Drink' }, quantity: 10 }
    ])
  );

  // P6: CN Limited S2 8-Vocalist Metallic Badges (PDF Pages 8, 9, 17, 18 — Single-select NO blind box!)
  await insertProd.run(
    'prod_badge_s2', 'cn-limited-s2-vocalist-badges', 'PHYSICAL', 'cat_physical', 'game_garupa', 'ALL_BANDS', 'BOTH',
    JSON.stringify({ 'zh-CN': '【简中限定第二期】《BanG Dream!》8位主唱 角色马口铁徽章（吧唧 · 支持单选）', 'zh-TW': '【簡中限定第二期】8位主唱 角色馬口鐵徽章（吧唧 · 支援單選）', 'en-US': '[CN Limited Vol.2] BanG Dream! 8 Vocalists Metallic Tin Badges (Single Pick / Full Box)', 'ja-JP': '【簡中限定第2弾】8ボーカル キャラクター缶バッジ（単品選択可）' }),
    JSON.stringify({ 'zh-CN': '日服原版KV烫银工艺 · 品类榜单热度 No.1 · 官方贴心支持单推直购非盲盒！', 'en-US': 'Official JP KV holographic tinplate finish · #1 Best Seller · Pick your oshi directly (no blind-box!)', 'ja-JP': '原版KV仕様・推しキャラ単体購入OK（ブラインドなし）' }),
    JSON.stringify({ 'zh-CN': '回应邦邦玩家呼声，官方直营独立站正式开放【单推角色直接选购】（拒绝盲盒捆绑）！采用 58mm 精致马口铁覆星幻膜工艺，精选 8 支乐队主唱原版高精立绘，支持单买或 8 款全收端盒（赠特典亚克力展示架）。', 'en-US': 'Choose your favorite band vocalist directly without blind-box luck! 58mm starlight-laminated tinplate badges featuring all 8 band vocalists (Tomori, Kasumi, Yukina, Ran, Aya, Kokoro, Mashiro, LAYER) or collect the full 8-badge display box.' }),
    JSON.stringify({ 'zh-CN': '表面覆有出厂防刮保护膜，展示或扎痛包前可按需撕除；避免尖锐物品划伤表面光油。', 'en-US': 'Peel protective film gently before attaching to ita-bags or display stands.' }),
    JSON.stringify({ 'zh-CN': '国内官方仓现货直发，满 ¥199 顺丰包邮（未满运费 ¥12）；海外支持 DHL/FedEx 全球直邮，满 $99 包邮。\n售后：未拆塑封支持 7 天无理由退换，运输压损免费补发。', 'en-US': 'Free CN shipping over ¥199; Free Global DHL over $99. 7-day unopened return and free transit-damage replacement.' }),
    JSON.stringify([
      { q: { 'zh-CN': '是盲抽还是可以直接选推的角色？', 'en-US': 'Is this a blind box or can I pick my vocalist?' }, a: { 'zh-CN': '支持直接自选角色单买！下方规格可直接勾选高松灯、户山香澄、凑友希那等单款，也可一键购入全8款主唱端盒。', 'en-US': 'You can pick your exact vocalist directly in the SKU options below, or buy the complete 8-vocalist box!' } }
    ]),
    JSON.stringify(['/assets/studio-badges.jpg', '/assets/hero-merch.jpg']),
    null,
    JSON.stringify(['简中限定', '非盲盒单选', '品类榜No.1']),
    1, flashEnd, 10, 0, 10, 20, 'STANDARD_7D', 24890, 6
  );
  await insertSku.run('sku_badge_tomori', 'prod_badge_s2', 'BD-GD-BDG-TOMORI',
    JSON.stringify({ 'zh-CN': '高松灯 (MyGO!!!!!) 58mm 星幻吧唧', 'en-US': 'Tomori Takamatsu (MyGO!!!!!) Badge', 'ja-JP': '高松燈 (MyGO!!!!!) 缶バッジ' }),
    JSON.stringify({ band: 'MyGO!!!!!', member: '高松灯' }),
    JSON.stringify({ CNY: 2500, USD: 599, EUR: 549, JPY: 850, GBP: 499 }),
    JSON.stringify({ CNY: 3000, USD: 699, EUR: 649, JPY: 990, GBP: 599 }),
    600, 35, JSON.stringify([])
  );
  await insertSku.run('sku_badge_kasumi', 'prod_badge_s2', 'BD-GD-BDG-KASUMI',
    JSON.stringify({ 'zh-CN': "户山香澄 (Poppin'Party) 58mm 星幻吧唧", 'en-US': "Kasumi Toyama (Poppin'Party) Badge", 'ja-JP': "戸山香澄 (Poppin'Party) 缶バッジ" }),
    JSON.stringify({ band: "Poppin'Party", member: '户山香澄' }),
    JSON.stringify({ CNY: 2500, USD: 599, EUR: 549, JPY: 850, GBP: 499 }),
    JSON.stringify({ CNY: 3000, USD: 699, EUR: 649, JPY: 990, GBP: 599 }),
    520, 35, JSON.stringify([])
  );
  await insertSku.run('sku_badge_yukina', 'prod_badge_s2', 'BD-GD-BDG-YUKINA',
    JSON.stringify({ 'zh-CN': '凑友希那 (Roselia) 58mm 星幻吧唧', 'en-US': 'Yukina Minato (Roselia) Badge', 'ja-JP': '湊友希那 (Roselia) 缶バッジ' }),
    JSON.stringify({ band: 'Roselia', member: '凑友希那' }),
    JSON.stringify({ CNY: 2500, USD: 599, EUR: 549, JPY: 850, GBP: 499 }),
    JSON.stringify({ CNY: 3000, USD: 699, EUR: 649, JPY: 990, GBP: 599 }),
    480, 35, JSON.stringify([])
  );
  await insertSku.run('sku_badge_box8', 'prod_badge_s2', 'BD-GD-BDG-ALL8',
    JSON.stringify({ 'zh-CN': '全8位主唱端盒礼装（香澄/兰/彩/友希那/心/真白/LAYER/灯 + 赠展示架）', 'en-US': 'Complete 8-Vocalist Collector Box (+ Display Stand)', 'ja-JP': '全8ボーカル コンプリートBOX' }),
    JSON.stringify({ band: 'ALL_BANDS', edition: 'Full 8-Piece Box' }),
    JSON.stringify({ CNY: 18800, USD: 3999, EUR: 3699, JPY: 5800, GBP: 3199 }),
    JSON.stringify({ CNY: 21800, USD: 4699, EUR: 4399, JPY: 6800, GBP: 3799 }),
    260, 320, JSON.stringify([])
  );

  // P7: Holographic Laser Tickets (PDF Page 9 & Page 17 Top 1 色纸榜!)
  await insertProd.run(
    'prod_laser_ticket', 'cn-limited-laser-ticket-mygo-live', 'PHYSICAL', 'cat_physical', 'game_garupa', 'MYGO', 'BOTH',
    JSON.stringify({ 'zh-CN': '【简中限定】MyGO!!!!! 6th LIVE 上海双面镭射票 & 8主唱角色纪念镭射票', 'zh-TW': '【簡中限定】MyGO!!!!! 6th LIVE 上海雙面雷射票 & 角色紀念雷射票', 'en-US': '[Official Goods] MyGO!!!!! 6th LIVE Shanghai Double-Sided Holo Laser Ticket', 'ja-JP': '【公式グッズ】MyGO!!!!! 6th LIVE 上海公演 レーザーチケット' }),
    JSON.stringify({ 'zh-CN': '350g特种炫彩银卡 · 双面烫金/逆向UV工艺 · 上架12小时登顶色纸榜 No.1', 'en-US': '350gsm holographic foil ticket · Double-sided UV print · #1 Collector Ticket', 'ja-JP': '両面ホログラム箔押し仕様・上海単独公演記念' }),
    JSON.stringify({ 'zh-CN': '收录 MyGO!!!!! 6th LIVE 上海追加公演纪念双面镭射票与简中限定第二期 8 主唱生日/签名烫印镭射票，光影折射层次细腻，收藏送礼必备。', 'en-US': 'Official commemorative double-sided holographic laser tickets celebrating MyGO!!!!! 6th LIVE in Shanghai and the 8 Band Vocalists.' }),
    JSON.stringify({ 'zh-CN': '每张均配独立加厚OPP自粘袋保护，可直接装入卡砖或票夹收藏。', 'en-US': 'Individually sleeved in archival OPP sleeves ready for magnetic card bricks.' }),
    JSON.stringify({ 'zh-CN': '官方硬纸板夹层加固发货防折弯，国内满 ¥199 包邮，海外满 $99 DHL 直邮。', 'en-US': 'Reinforced rigid mailer to prevent bending; tracked CN & Global shipping.' }),
    JSON.stringify([]),
    JSON.stringify(['/assets/studio-laser-tickets.jpg', '/assets/hero-merch.jpg']),
    null,
    JSON.stringify(['MyGO!!!!!', '色纸榜No.1', '双面镭射']),
    1, flashEnd, 10, 0, 10, 20, 'STANDARD_7D', 18650, 7
  );
  await insertSku.run('sku_ticket_mygo5', 'prod_laser_ticket', 'BD-GD-LSR-MYGO5',
    JSON.stringify({ 'zh-CN': 'MyGO!!!!! 6th LIVE 上海双面镭射票（全5成员套装）', 'en-US': 'MyGO!!!!! 6th LIVE Shanghai Full 5-Member Set', 'ja-JP': 'MyGO!!!!! 上海公演5枚セット' }),
    JSON.stringify({ band: 'MyGO!!!!!' }),
    JSON.stringify({ CNY: 11500, USD: 2499, EUR: 2299, JPY: 3680, GBP: 1999 }),
    JSON.stringify({ CNY: 12500, USD: 2799, EUR: 2599, JPY: 4100, GBP: 2299 }),
    420, 110, JSON.stringify([])
  );
  await insertSku.run('sku_ticket_anon', 'prod_laser_ticket', 'BD-GD-LSR-ANON',
    JSON.stringify({ 'zh-CN': '千早爱音 / 长崎爽世 上海纪念双面镭射票（双人组）', 'en-US': 'Anon Chihaya & Soyo Nagasaki Duo Laser Tickets', 'ja-JP': '千早愛音＆長崎そよ ペアチケット' }),
    JSON.stringify({ band: 'MyGO!!!!!' }),
    JSON.stringify({ CNY: 4800, USD: 1099, EUR: 999, JPY: 1650, GBP: 899 }),
    JSON.stringify({ CNY: 5200, USD: 1199, EUR: 1099, JPY: 1800, GBP: 999 }),
    550, 50, JSON.stringify([])
  );
  await insertSku.run('sku_ticket_all8', 'prod_laser_ticket', 'BD-GD-LSR-ALL8',
    JSON.stringify({ 'zh-CN': '简中限定8主唱签名纪念镭射票全套（8张入）', 'en-US': 'CN Limited 8-Vocalist Complete Laser Ticket Set (8 pcs)', 'ja-JP': '8ボーカル記念レーザーチケット全8種' }),
    JSON.stringify({ band: 'ALL_BANDS' }),
    JSON.stringify({ CNY: 13800, USD: 2999, EUR: 2799, JPY: 4400, GBP: 2399 }),
    JSON.stringify({ CNY: 15800, USD: 3499, EUR: 3199, JPY: 5000, GBP: 2799 }),
    380, 140, JSON.stringify([])
  );

  // P8: 5.5th Anniversary Cassette-Style Acrylic National Transit Card (PDF Page 12 — 200w+ hit!)
  await insertProd.run(
    'prod_transit_card', 'cassette-acrylic-transit-card', 'PHYSICAL', 'cat_physical', 'game_garupa', 'POPIPA', 'BOTH',
    JSON.stringify({ 'zh-CN': '【5.5周年纪念联名】磁带风镭射流麻亚克力全国通用交通卡（330+城市互联）', 'zh-TW': '【5.5週年聯名】磁帶風雷射流麻壓克力紀念交通卡', 'en-US': '[5.5th Anniv. Collab] Retro Cassette Glitter Acrylic IC Transit Keychain Card', 'ja-JP': '【5.5周年記念コラボ】カセット風ラメアクリルIC交通カード' }),
    JSON.stringify({ 'zh-CN': '支持全国330+城市地铁公交刷卡 · 幻彩流麻亚克力磁带造型 · 首月销量破200万+', 'en-US': 'Works across 330+ cities (China T-Union NFC) · Shimmering cassette-tape acrylic keychain', 'ja-JP': '全国330都市対応交通系ICカード・レトロカセット仕様' }),
    JSON.stringify({ 'zh-CN': '《BanG Dream! 少女乐团派对!》× 上海公共交通卡官方正版联名！内置交通联合（T-Union）官方芯片，全国 330+ 城市公交地铁一刷即走。高透亚克力夹层搭配摇动闪烁幻彩流麻与透明星形扣环，日常通勤也能带着本命乐队出发！', 'en-US': 'Official BanG Dream! × Shanghai Public Transit Card collaboration! Built-in China T-Union IC chip encased in a gorgeous retro cassette-tape acrylic shell filled with iridescent moving glitter.' }),
    JSON.stringify({ 'zh-CN': '收到卡片后可在微信/支付宝 NFC 或本地公交充值点直接充值使用，无需激活，永久有效。', 'en-US': 'Top up via supported NFC transit apps or station kiosks in 330+ T-Union cities, or display as a collector keychain!' }),
    JSON.stringify({ 'zh-CN': '官方防伪礼盒封装发货，国内满 ¥199 顺丰包邮；卡片为不含余额纪念空卡。', 'en-US': 'Ships as official zero-balance collector IC card in sealed gift packaging.' }),
    JSON.stringify([
      { q: { 'zh-CN': '北京、广州、成都等城市可以用吗？', 'en-US': 'Which cities support the IC chip?' }, a: { 'zh-CN': '支持！卡片带有“交通联合”标志，支持北京、上海、广州、深圳、成都、杭州等全国 330+ 地级以上城市地铁与公交刷卡。', 'en-US': 'Supports 330+ cities across mainland China displaying the China T-Union logo.' } }
    ]),
    JSON.stringify(['/assets/studio-transit-card.jpg', '/assets/hero-merch.jpg']),
    null,
    JSON.stringify(['交通联合330+城', '流麻磁带', '销冠200w+']),
    1, flashEnd, 5, 0, 5, 10, 'STANDARD_7D', 31200, 8
  );
  await insertSku.run('sku_ic_kasumi', 'prod_transit_card', 'BD-IC-KASUMI',
    JSON.stringify({ 'zh-CN': "户山香澄款 (Poppin'Party 樱花粉流麻磁带)", 'en-US': "Kasumi Toyama (Poppin'Party Pink Cassette)", 'ja-JP': "戸山香澄モデル (ピンク)" }),
    JSON.stringify({ band: "Poppin'Party" }),
    JSON.stringify({ CNY: 6900, USD: 1599, EUR: 1499, JPY: 2380, GBP: 1299 }),
    JSON.stringify({ CNY: 7900, USD: 1799, EUR: 1699, JPY: 2680, GBP: 1449 }),
    450, 85, JSON.stringify([])
  );
  await insertSku.run('sku_ic_tomori', 'prod_transit_card', 'BD-IC-TOMORI',
    JSON.stringify({ 'zh-CN': '高松灯款 (MyGO!!!!! 晴海蓝流麻磁带)', 'en-US': 'Tomori Takamatsu (MyGO!!!!! Cerulean Cassette)', 'ja-JP': '高松燈モデル (ブルー)' }),
    JSON.stringify({ band: 'MyGO!!!!!' }),
    JSON.stringify({ CNY: 6900, USD: 1599, EUR: 1499, JPY: 2380, GBP: 1299 }),
    JSON.stringify({ CNY: 7900, USD: 1799, EUR: 1699, JPY: 2680, GBP: 1449 }),
    520, 85, JSON.stringify([])
  );
  await insertSku.run('sku_ic_yukina', 'prod_transit_card', 'BD-IC-YUKINA',
    JSON.stringify({ 'zh-CN': '凑友希那款 (Roselia 蓝玫瑰幻彩磁带)', 'en-US': 'Yukina Minato (Roselia Indigo Cassette)', 'ja-JP': '湊友希那モデル (インディゴ)' }),
    JSON.stringify({ band: 'Roselia' }),
    JSON.stringify({ CNY: 6900, USD: 1599, EUR: 1499, JPY: 2380, GBP: 1299 }),
    JSON.stringify({ CNY: 7900, USD: 1799, EUR: 1699, JPY: 2680, GBP: 1449 }),
    380, 85, JSON.stringify([])
  );

  // P9: All-Band Large Deskmat & Acrylic Magnets (PDF Page 9!)
  await insertProd.run(
    'prod_deskmat_acrylic', 'all-band-deskmat-acrylic-magnets', 'PHYSICAL', 'cat_physical', 'game_garupa', 'ALL_BANDS', 'BOTH',
    JSON.stringify({ 'zh-CN': '【简中限定】8支少女乐队全员集合超大桌垫 & 亚克力冰箱贴套装', 'zh-TW': '【簡中限定】8支少女樂隊全員集合超大滑鼠墊 & 壓克力冰箱貼', 'en-US': '[CN Limited] All-8-Bands Large Gaming Deskmat & Acrylic Magnet Set', 'ja-JP': '【簡中限定】全8バンド集合ラージデスクマット＆アクリルマグネット' }),
    JSON.stringify({ 'zh-CN': '800×400mm加厚精密锁边鼠标垫 · 赠音乐播放器造型亚克力冰箱贴', 'en-US': '800×400mm stitched deskmat + Music-Player styled acrylic fridge magnets', 'ja-JP': '800×400mm大型マウスパッド＋音楽プレイヤー風マグネット' }),
    JSON.stringify({ 'zh-CN': '简中限定第二期人气爆款！完整集结 Poppin\'Party、Afterglow、Pastel*Palettes、Roselia、HHW、Morfonica、RAS、MyGO!!!!! 8 位主唱华丽同框，高密度佳绩布丝滑顺手，搭配音乐播放器 UI 造型厚亚克力冰箱贴。', 'en-US': 'Extra-large 800×400×4mm stitched gaming deskmat showcasing all 8 BanG Dream! vocalists alongside glossy music-player styled acrylic magnets.' }),
    JSON.stringify({ 'zh-CN': '鼠标垫支持冷水手洗阴干；亚克力冰箱贴双面覆保护膜，撕膜后呈现水晶高透质感。', 'en-US': 'Hand-wash cold; peel protective film off acrylic magnets for crystal clarity.' }),
    JSON.stringify({ 'zh-CN': '国内满 ¥199 顺丰包邮；海外满 $99 享 DHL 国际包邮。', 'en-US': 'Free shipping over ¥199 (CN) / $99 (Global).' }),
    JSON.stringify([]),
    JSON.stringify(['/assets/prod-deskmat-kv.jpg', '/assets/official-kv-gbp.jpg']),
    null,
    JSON.stringify(['全员集合', '超大桌垫', '现货速发']),
    0, null, 5, 0, 5, 10, 'STANDARD_7D', 9420, 9
  );
  await insertSku.run('sku_deskmat_only', 'prod_deskmat_acrylic', 'BD-GD-MAT-800',
    JSON.stringify({ 'zh-CN': '8乐队全员集合超大桌垫 (800×400×4mm)', 'en-US': 'All-8-Bands Deskmat Only (800×400mm)', 'ja-JP': '大型デスクマット単品' }),
    JSON.stringify({ size: '800x400mm' }),
    JSON.stringify({ CNY: 9900, USD: 2499, EUR: 2299, JPY: 3680, GBP: 1999 }),
    JSON.stringify({ CNY: 11900, USD: 2999, EUR: 2799, JPY: 4400, GBP: 2399 }),
    340, 680, JSON.stringify([])
  );
  await insertSku.run('sku_deskmat_combo', 'prod_deskmat_acrylic', 'BD-GD-MAT-COMBO',
    JSON.stringify({ 'zh-CN': '全员桌垫 + 8主唱亚克力音乐播放器冰箱贴全套（立省¥40）', 'en-US': 'Deskmat + Full 8-Vocalist Acrylic Magnet Set (Save!)', 'ja-JP': 'デスクマット＋マグネット全8種セット' }),
    JSON.stringify({ edition: 'Collector Combo' }),
    JSON.stringify({ CNY: 22900, USD: 4999, EUR: 4599, JPY: 7480, GBP: 3999 }),
    JSON.stringify({ CNY: 26900, USD: 5999, EUR: 5499, JPY: 8900, GBP: 4799 }),
    180, 960, JSON.stringify([])
  );

  // P10: Roselia & MyGO!!!!! Shanghai LIVE Official Penlight & Acrylic Card (PDF Page 5 & 17!)
  await insertProd.run(
    'prod_live_penlight', 'shanghai-live-penlight-clear-card', 'PHYSICAL', 'cat_physical', 'game_garupa', 'ROSELIA', 'BOTH',
    JSON.stringify({ 'zh-CN': '【官方正版】PalVerse BanG Dream! RAISE A SUILEN & LIVE 典藏手办礼盒', 'zh-TW': '【官方正版】PalVerse BanG Dream! RAISE A SUILEN 典藏模型盒裝', 'en-US': '[Official] PalVerse BanG Dream! RAISE A SUILEN Collectible Figure Box Set', 'ja-JP': '【公式正規品】PalVerse BanG Dream! RAISE A SUILEN フィギュアBOX' }),
    JSON.stringify({ 'zh-CN': 'Bushiroad 正版监修 · 5成员完整收藏版 · 随盒附公演亚克力透卡', 'en-US': 'Official Bushiroad PalVerse 5-member collectible figures + LIVE acrylic clear card', 'ja-JP': 'ブシロード公式PalVerse 全5種コンプリートBOX' }),
    JSON.stringify({ 'zh-CN': 'Bushiroad 官方正版 PalVerse 系列《BanG Dream!》手办典藏盒装，精致还原乐队舞台造型，支持 RAISE A SUILEN 5人整盒收藏或 Roselia/MyGO!!!!! 公演应援套组选购。', 'en-US': 'Official Bushiroad PalVerse stylized collectible figure set for BanG Dream! Includes reinforced collector display packaging and bonus LIVE clear card.' }),
    JSON.stringify({ 'zh-CN': '开盒即可直接陈列于桌面或亚克力展示柜，避免阳光直射。', 'en-US': 'Display ready right out of the collector box.' }),
    JSON.stringify({ 'zh-CN': '国内满 ¥199 顺丰包邮；海外满 $99 享 DHL 国际空运直邮。', 'en-US': 'Free shipping over ¥199 (CN) / $99 (Global).' }),
    JSON.stringify([]),
    JSON.stringify(['/assets/prod-ras-figures.jpg', '/assets/official-kv-gbp.jpg']),
    null,
    JSON.stringify(['官方PalVerse', 'RAS手办', '现货直发']),
    0, null, 3, 0, 3, 6, 'STANDARD_7D', 11240, 10
  );
  await insertSku.run('sku_penlight_roselia', 'prod_live_penlight', 'BD-LIVE-PL-ROSE',
    JSON.stringify({ 'zh-CN': 'Roselia「Rosenchor」蓝玫瑰公演应援棒 + 透卡', 'en-US': 'Roselia "Rosenchor" Penlight + Clear Card', 'ja-JP': 'Roselia Rosenchor ペンライト' }),
    JSON.stringify({ band: 'Roselia' }),
    JSON.stringify({ CNY: 21900, USD: 3800, EUR: 3500, JPY: 5600, GBP: 3100 }),
    JSON.stringify({ CNY: 24900, USD: 4400, EUR: 4000, JPY: 6400, GBP: 3500 }),
    220, 260, JSON.stringify([])
  );
  await insertSku.run('sku_penlight_mygo', 'prod_live_penlight', 'BD-LIVE-PL-MYGO',
    JSON.stringify({ 'zh-CN': 'MyGO!!!!! 6th LIVE「寻觅到的风景」应援棒 + 透卡', 'en-US': 'MyGO!!!!! 6th LIVE Penlight + Clear Card', 'ja-JP': 'MyGO!!!!! 6th LIVE ペンライト' }),
    JSON.stringify({ band: 'MyGO!!!!!' }),
    JSON.stringify({ CNY: 21900, USD: 3800, EUR: 3500, JPY: 5600, GBP: 3100 }),
    JSON.stringify({ CNY: 24900, USD: 4400, EUR: 4000, JPY: 6400, GBP: 3500 }),
    260, 260, JSON.stringify([])
  );

  // P11: Monthly Star Pass CDK (Auto-issued from AES-256-GCM encrypted pool!)
  await insertProd.run(
    'prod_cdk_monthly', 'garupa-monthly-star-pass-cdk', 'CDK', 'cat_cdk', 'game_garupa', 'ALL_BANDS', 'BOTH',
    JSON.stringify({ 'zh-CN': '《少女乐团派对!》星石月卡 / 季卡激活码（自动发码 · 可赠邦友）', 'zh-TW': '《少女樂團派對!》星石月卡 / 季卡激活碼（自動發碼）', 'en-US': 'BanG Dream! 30-Day Star Pass Digital Code (Instant Giftable CDK)', 'ja-JP': 'ガルパ 30日スターパス デジタルコード（ギフト可）' }),
    JSON.stringify({ 'zh-CN': '支付后即时发加密卡密 · 无需绑定游戏ID即可下单赠送好友', 'en-US': 'Instant encrypted key delivery · Giftable without binding Player ID', 'ja-JP': '決済後コード即時発行・フレンド贈呈可能' }),
    JSON.stringify({ 'zh-CN': '官方加密卡密池自动发码！兑换激活后立即获得 1000 付费星石，并连续 30 天每日登录领取 80 免费星石（共 3400 星石）。适合自用或赠送一起打邦的好友！', 'en-US': 'Auto-issued encrypted digital key redeeming for 1,000 immediate Stars + 80 daily Stars for 30 days (3,400 Stars total).' }),
    JSON.stringify({ 'zh-CN': '1. 付款后在【个人中心-我的订单】查看并一键复制激活码；\n2. 前往本站【CDK兑换】页或游戏内【菜单-兑换码】核销。', 'en-US': '1. Reveal and copy your code under Account > My Orders.\n2. Redeem on our Redeem CDK page or in-game.' }),
    JSON.stringify({ 'zh-CN': '自动发码 · 数字卡密一经展示发放不支持无理由退款。', 'en-US': 'Instant CDK issuance · Non-refundable once revealed.' }),
    JSON.stringify([
      { q: { 'zh-CN': '购买月卡卡密可以送给不同区服的朋友吗？', 'en-US': 'Can I gift this code to a friend?' }, a: { 'zh-CN': '可以！卡密无需在购买时绑定角色，付款拿到兑换码后直接发给朋友，由对方绑定自己游戏 ID 兑换即可。', 'en-US': 'Yes! No binding required to purchase—simply share the code with your friend to redeem.' } }
    ]),
    JSON.stringify(['/assets/prod-cdk-monthly.jpg', '/assets/official-pass-banner.png']),
    null,
    JSON.stringify(['自动发码', '可赠邦友', '3400星石']),
    0, null, 10, 0, 10, 20, 'NON_REFUNDABLE', 21450, 11
  );
  await insertSku.run('sku_cdk_30d', 'prod_cdk_monthly', 'BD-CDK-MONTH30',
    JSON.stringify({ 'zh-CN': '30天星石月卡激活码（单张 · 总计3400星石）', 'en-US': '30-Day Star Pass Code (1x)', 'ja-JP': '30日スターパスコード（1枚）' }),
    JSON.stringify({ duration: '30 Days' }),
    JSON.stringify({ CNY: 3000, USD: 499, EUR: 449, JPY: 720, GBP: 399 }),
    JSON.stringify({ CNY: 3000, USD: 499, EUR: 449, JPY: 720, GBP: 399 }),
    50, 0, JSON.stringify([])
  );
  await insertSku.run('sku_cdk_90d', 'prod_cdk_monthly', 'BD-CDK-SEASON90',
    JSON.stringify({ 'zh-CN': '90天星石季卡激活码（9折特惠 · 总计10200星石）', 'en-US': '90-Day Season Pass Code (Save 10%)', 'ja-JP': '90日シーズンコード（10%OFF）' }),
    JSON.stringify({ duration: '90 Days' }),
    JSON.stringify({ CNY: 8100, USD: 1349, EUR: 1249, JPY: 1950, GBP: 1099 }),
    JSON.stringify({ CNY: 9000, USD: 1499, EUR: 1399, JPY: 2160, GBP: 1199 }),
    30, 0, JSON.stringify([])
  );

  // P12: LIVEHOUSE Black-Gold Digital Gift Card CDK
  await insertProd.run(
    'prod_cdk_vip', 'livehouse-blackgold-giftcard-cdk', 'CDK', 'cat_cdk', 'game_garupa', 'AVE_MUJICA', 'BOTH',
    JSON.stringify({ 'zh-CN': 'BanG Dream! LIVEHOUSE 黑金纪念数字礼品卡（卡密自动发码）', 'zh-TW': 'BanG Dream! LIVEHOUSE 黑金紀念數位禮品卡', 'en-US': 'BanG Dream! LIVEHOUSE Black-Gold Digital Gift Card (CDK)', 'ja-JP': 'バンドリ！ LIVEHOUSE ブラックゴールド ギフトカード' }),
    JSON.stringify({ 'zh-CN': 'Ave Mujica 动画上映纪念卡面 · 即时发码 · 永不过期', 'en-US': 'Ave Mujica commemorative edition · Instant digital key · Never expires', 'ja-JP': 'Ave Mujica 記念デザイン・有効期限なし' }),
    JSON.stringify({ 'zh-CN': '官方黑金礼卡数字卡密，可兑换 2000 付费星石 + 专属 LIVEHOUSE 纪念称号，适用于好友生日赠礼与乐队应援活动奖品。', 'en-US': 'Official commemorative Black-Gold digital gift code redeemable for 2,000 Paid Star Gems and an exclusive LIVEHOUSE title.' }),
    JSON.stringify({ 'zh-CN': '付款后于订单详情页复制卡密，前往【CDK兑换】页面核销直发。', 'en-US': 'Copy key in Order Details and redeem via our Redeem CDK portal.' }),
    JSON.stringify({ 'zh-CN': '自动发码 · 数字权益商品发码后不支持退换。', 'en-US': 'Instant automated issuance · Non-refundable once revealed.' }),
    JSON.stringify([]),
    JSON.stringify(['/assets/prod-cdk-avemujica.jpg', '/assets/studio-collector-box.jpg']),
    null,
    JSON.stringify(['Ave Mujica', '自动发码', '官方礼卡']),
    0, null, 5, 0, 5, 10, 'NON_REFUNDABLE', 6890, 12
  );
  await insertSku.run('sku_cdk_vip198', 'prod_cdk_vip', 'BD-CDK-VIP198',
    JSON.stringify({ 'zh-CN': '面值 ¥198 / $29.99 黑金礼品卡密', 'en-US': '$29.99 Black-Gold Digital Gift Card', 'ja-JP': '¥4,500相当ギフトコード' }),
    JSON.stringify({ value: '¥198 / $29.99' }),
    JSON.stringify({ CNY: 19800, USD: 2999, EUR: 2799, JPY: 4500, GBP: 2399 }),
    JSON.stringify({ CNY: 19800, USD: 2999, EUR: 2799, JPY: 4500, GBP: 2399 }),
    25, 0, JSON.stringify([])
  );

  // Seed Encrypted CDK Pool
  const insertCdkInv = db.prepare(`
    INSERT INTO cdk_inventory (id, sku_id, code_encrypted, code_masked, batch_no, status)
    VALUES (?, ?, ?, ?, ?, 'AVAILABLE')
  `);
  const cdkSkus = [
    { skuId: 'sku_cdk_30d', prefix: 'BD30', count: 50, batch: 'BD-202612-M30' },
    { skuId: 'sku_cdk_90d', prefix: 'BD90', count: 30, batch: 'BD-202612-M90' },
    { skuId: 'sku_cdk_vip198', prefix: 'BDVP', count: 25, batch: 'BD-202612-VIP' },
  ];
  for (const spec of cdkSkus) {
    for (let i = 0; i < spec.count; i++) {
      const plain = generateCode(spec.prefix, 3);
      await insertCdkInv.run(`cdk_${spec.skuId}_${i + 1}`, spec.skuId, encryptSecret(plain), maskCdk(plain), spec.batch);
    }
  }

  // 9. Shipping Templates & Carriers
  const insertShipTpl = db.prepare(`
    INSERT INTO shipping_templates (id, name_json, site_code, regions_json, base_fee_minor, free_threshold_minor, currency, estimated_days, tariff_notice_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  await insertShipTpl.run(
    'ship_cn_std',
    JSON.stringify({ 'zh-CN': '中国大陆官方周边仓直发（顺丰/中通）', 'en-US': 'China Mainland Official Warehouse Express' }),
    'cn',
    JSON.stringify(['CN']),
    1200, // ¥12
    19900, // Free over ¥199 (ideal for BanG Dream! goods bundles!)
    'CNY',
    '1-3 个工作日',
    JSON.stringify({ 'zh-CN': '上海/广州官方谷子仓加固包装现货直发，免关税，满 ¥199 享顺丰包邮。', 'en-US': 'Dispatched from Shanghai/Guangzhou warehouse, free over ¥199.' })
  );
  await insertShipTpl.run(
    'ship_gl_express',
    JSON.stringify({ 'zh-CN': '海外跨境国际空运（DHL / FedEx）', 'en-US': 'Global Priority Express (DHL / FedEx)', 'ja-JP': 'グローバル国際速達便 (DHL / FedEx)' }),
    'global',
    JSON.stringify(['US', 'GB', 'DE', 'FR', 'JP', 'SG', 'AU', 'CA', 'OTHER']),
    1500, // $15
    9900, // Free over $99
    'USD',
    '5-9 Business Days',
    JSON.stringify({
      'zh-CN': '海外订单由东京/香港直邮仓发出，结账页已按收货国预估 VAT/GST；如目的地海关收取进口关税以当地法规为准。',
      'en-US': 'Ships tracked via DHL/FedEx from Tokyo/Hong Kong hub. Free shipping over $99. Estimated VAT/GST is shown at checkout.',
      'ja-JP': '東京/香港ハブより国際追跡便で発送。$99以上で送料無料。チェックアウト時に消費税等を表示します。'
    })
  );

  const insertCarrier = db.prepare(`INSERT INTO carriers (id, code, name, site_code, tracking_url_template) VALUES (?, ?, ?, ?, ?)`);
  await insertCarrier.run('car_sf', 'SF_EXPRESS', '顺丰速运 (SF Express)', 'cn', 'https://www.sf-express.com/chn/sc/dynamic_function/waybill/#search/bill-number/{trackingNo}');
  await insertCarrier.run('car_zto', 'ZTO', '中通快递 (ZTO)', 'cn', 'https://www.zto.com/express/expressCheck.html?txtBill={trackingNo}');
  await insertCarrier.run('car_dhl', 'DHL', 'DHL Express Worldwide', 'global', 'https://www.dhl.com/en/express/tracking.html?AWB={trackingNo}');
  await insertCarrier.run('car_fedex', 'FEDEX', 'FedEx International Priority', 'global', 'https://www.fedex.com/fedextrack/?trknbr={trackingNo}');

  // 10. Addresses (Focusing on Shanghai, Beijing, Guangzhou + US per PDF Page 21 user demographics!)
  const insertAddr = db.prepare(`
    INSERT INTO addresses (id, user_id, region_type, recipient_name, phone, country_code, country_name, state_province, city, district, address_line1, postal_code, is_default)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  await insertAddr.run('addr_cn_1', 'usr_player1', 'CN', '林小灯', '13800138000', 'CN', '中国大陆', '上海市', '上海市', '杨浦区', '五角场政立路485号创智天地9号楼', '200433', 1);
  await insertAddr.run('addr_gl_1', 'usr_player1', 'GLOBAL', 'Tomori Fan', '+14155550101', 'US', 'United States', 'California', 'Los Angeles', '', '1100 S Flower St, Suite 320', '90015', 0);
  await insertAddr.run('addr_gl_2', 'usr_global1', 'GLOBAL', 'Alex Mercer', '+14155550199', 'US', 'United States', 'Washington', 'Seattle', '', '1201 Third Ave, Floor 18', '98101', 1);

  // 11. Coupons & User Coupons
  const nowIso = new Date().toISOString();
  const nextMonthIso = new Date(Date.now() + 30 * 86400 * 1000).toISOString();
  const insertCoupon = db.prepare(`
    INSERT INTO coupons (id, code, title_json, site_code, discount_type, discount_value, min_spend_minor, currency, applicable_types_json, total_quota, claimed_count, starts_at, ends_at, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')
  `);
  await insertCoupon.run('cpn_cn_20', 'BANG20CN', JSON.stringify({ 'zh-CN': '邦邦独立站开业礼券 · 满 ¥100 减 ¥20', 'en-US': '¥20 Off Orders ¥100+' }), 'cn', 'FIXED', 2000, 10000, 'CNY', JSON.stringify(['ALL']), 5000, 1280, nowIso, nextMonthIso);
  await insertCoupon.run('cpn_cn_40', 'GUZI40CN', JSON.stringify({ 'zh-CN': '官方国谷专享 · 实体周边满 ¥200 减 ¥40', 'en-US': '¥40 Off Official Merch ¥200+' }), 'cn', 'FIXED', 4000, 20000, 'CNY', JSON.stringify(['PHYSICAL']), 3000, 845, nowIso, nextMonthIso);
  await insertCoupon.run('cpn_cn_90pct', 'MYGO10OFF', JSON.stringify({ 'zh-CN': '星石与数字周边 9 折礼券（满 ¥50 可用）', 'en-US': '10% Off Star Gems & Digital Merch' }), 'cn', 'PERCENT', 10, 5000, 'CNY', JSON.stringify(['VIRTUAL_ITEM', 'BUNDLE']), 4000, 1520, nowIso, nextMonthIso);

  await insertCoupon.run('cpn_gl_5', 'WELCOME5GL', JSON.stringify({ 'zh-CN': '海外站满 $20 减 $5 新人券', 'en-US': '$5 Off Orders $20+ (Welcome)', 'ja-JP': '$20以上で$5 OFF' }), 'global', 'FIXED', 500, 2000, 'USD', JSON.stringify(['ALL']), 3000, 415, nowIso, nextMonthIso);
  await insertCoupon.run('cpn_gl_15pct', 'MERCH15GL', JSON.stringify({ 'zh-CN': '海外乐队周边 85 折券', 'en-US': '15% Off Official Band Merch ($40+)', 'ja-JP': '公式グッズ15%OFF' }), 'global', 'PERCENT', 15, 4000, 'USD', JSON.stringify(['PHYSICAL']), 2000, 264, nowIso, nextMonthIso);

  await db.prepare(`INSERT INTO user_coupons (id, user_id, coupon_id, status) VALUES (?, ?, ?, 'UNUSED')`).run('uc_demo_1', 'usr_player1', 'cpn_cn_20');
  await db.prepare(`INSERT INTO user_coupons (id, user_id, coupon_id, status) VALUES (?, ?, ?, 'UNUSED')`).run('uc_demo_2', 'usr_player1', 'cpn_gl_5');
  await db.prepare(`INSERT INTO user_coupons (id, user_id, coupon_id, status) VALUES (?, ?, ?, 'UNUSED')`).run('uc_demo_3', 'usr_global1', 'cpn_gl_5');

  // 12. Promo CDK Redemption Batch
  await db.prepare(`
    INSERT INTO promo_cdk_batches (id, batch_no, title, site_code, reward_type, reward_payload_json, game_id, total_count, redeemed_count, expires_at, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
  `).run(
    'pbatch_launch',
    'BANG-2026-LIVE',
    'BanG Dream! 独立商城开业兑换码（赠500星石+20奇迹水晶）',
    'BOTH',
    'GAME_ITEM',
    JSON.stringify([
      { itemCode: 'CURR_STAR_GEM', itemName: { 'zh-CN': '免费星石', 'en-US': 'Free Star Gems' }, quantity: 500 },
      { itemCode: 'ITEM_MIRACLE_CRYS', itemName: { 'zh-CN': '奇迹水晶', 'en-US': 'Miracle Crystal' }, quantity: 20 }
    ]),
    'game_garupa',
    5,
    nextMonthIso,
    'usr_ops'
  );
  const demoPromoCodes = ['BANGDREAM-2026-MYGO', 'BANGDREAM-10TH-POPP', 'BANGDREAM-ROSE-LIVE', 'BANGDREAM-AVE-2026', 'BANGDREAM-STAR-GIFT'];
  const insertPromoCode = db.prepare(`INSERT INTO promo_cdk_codes (id, batch_id, code, status) VALUES (?, ?, ?, 'UNUSED')`);
  for (let idx = 0; idx < demoPromoCodes.length; idx++) {
    await insertPromoCode.run(`pcode_${idx + 1}`, 'pbatch_launch', demoPromoCodes[idx]);
  }

  // 13. Homepage Page Decorations (Pure E-Commerce, 100% BanG Dream! IP!)
  const cnDecoration: PageDecorationConfig = {
    announcementBar: {
      enabled: true,
      text: {
        'zh-CN': '♪ BanG Dream! 官方独立商城开业：星石直充立赠 +10% · 简中限定8主唱吧唧支持单选（非盲盒）满¥199包邮 · 兑换码 BANGDREAM-2026-MYGO',
        'en-US': '♪ BanG Dream! Official Store Launch: +10% Bonus Star Gems · Single-pick 8 Vocalist Badges · Free DHL over $99!',
      },
      linkUrl: '/coupons',
    },
    popupModal: {
      enabled: true,
      id: 'pop_bd_cn_2026',
      badge: { 'zh-CN': '官方直营开业福利 ♪', 'en-US': 'OFFICIAL STORE PERK ♪' },
      title: { 'zh-CN': '领 ¥20 无门槛级满减券 + 星石直充加赠 10%', 'en-US': 'Claim $5 Welcome Coupon + 10% Bonus Star Gems' },
      body: { 'zh-CN': '告别高价代购与盲盒捆绑！官方直发游戏礼物箱，简中限定徽章/镭射票/交通卡现货顺丰直发，支持推谁买谁。', 'en-US': 'Direct from Bushiroad / BanG Dream! Official Store — instant Present Box Star Gems & direct-pick official band merch.' },
      ctaText: { 'zh-CN': '立即前往领券中心', 'en-US': 'Claim Coupons Now' },
      ctaUrl: '/coupons',
    },
    banners: [
      {
        id: 'bn_kv',
        imageUrl: '/assets/official-kv-gbp.jpg',
        badge: { 'zh-CN': 'OFFICIAL DIRECT STORE · 官方直营独立站', 'en-US': 'OFFICIAL DIRECT STORE · BUSHIROAD LICENSED' },
        title: { 'zh-CN': 'BanG Dream! 少女乐团派对! 官方商城', 'en-US': 'BanG Dream! Girls Band Party! Official Store' },
        subtitle: { 'zh-CN': '星石直充全档加赠 10% · 简中限定 8 主唱吧唧支持单选（非盲盒）· 全球同步直发', 'en-US': '+10% Bonus Star Gems direct to Present Box · Official Band Merch shipped worldwide' },
        ctaText: { 'zh-CN': '探索正版谷子', 'en-US': 'Shop Official Merch' },
        ctaUrl: '/catalog?type=PHYSICAL',
        accentColor: '#E11D64',
      },
      {
        id: 'bn_merch',
        imageUrl: '/assets/hero-merch.jpg',
        badge: { 'zh-CN': '简中限定国谷 · 品类榜 No.1', 'en-US': 'CN LIMITED COLLECTION · #1 BEST SELLER' },
        title: { 'zh-CN': '8主唱金属徽章 & 磁带风全国通用交通卡', 'en-US': 'Vocalist Enamel Badges & Cassette IC Cards' },
        subtitle: { 'zh-CN': '实拍现货 · 拒绝盲盒捆绑，推谁买谁 · 国内满 ¥199 顺丰包邮，海外满 $99 DHL 直邮', 'en-US': 'Pick your exact oshi directly · Free express shipping over $99 worldwide' },
        ctaText: { 'zh-CN': '立即选购国谷', 'en-US': 'Browse Goods' },
        ctaUrl: '/catalog?type=PHYSICAL',
        accentColor: '#E11D64',
      },
      {
        id: 'bn_mygo',
        imageUrl: '/assets/hero-mygo.jpg',
        badge: { 'zh-CN': 'MyGO!!!!! 现象级爆款 · 67万+收藏', 'en-US': 'MyGO!!!!! SIGNATURE DIGITAL COLLECTION' },
        title: { 'zh-CN': 'MyGO!!!!! 数字收藏集「良辰共此曲」', 'en-US': 'MyGO!!!!! Holographic Card & Voice Collection' },
        subtitle: { 'zh-CN': '明码标价编号动态卡牌 + 5人独家定制音声 · 绑定玩家 ID 支付后秒速直发礼物箱', 'en-US': 'Serialized holographic cards + 5-member custom cast voices · Instant Present Box delivery' },
        ctaText: { 'zh-CN': '立即收藏', 'en-US': 'Shop Collection' },
        ctaUrl: '/product/mygo-digital-collection-set',
        accentColor: '#3388BB',
      },
    ],
    quickNav: [
      { id: 'qn_1', label: { 'zh-CN': '星石直充', 'en-US': 'Star Gems' }, sublabel: { 'zh-CN': '全档加赠 10%', 'en-US': '+10% Bonus' }, url: '/catalog?type=VIRTUAL_ITEM', icon: 'sparkles', badge: '+10%' },
      { id: 'qn_2', label: { 'zh-CN': '十周年礼包', 'en-US': 'Anniv. Packs' }, sublabel: { 'zh-CN': '最高立省55%', 'en-US': 'Up to 55% Off' }, url: '/catalog?type=BUNDLE', icon: 'gift', badge: '热卖' },
      { id: 'qn_3', label: { 'zh-CN': '正版国谷', 'en-US': 'Band Merch' }, sublabel: { 'zh-CN': '吧唧/镭射/交通卡', 'en-US': 'Badges & LIVE' }, url: '/catalog?type=PHYSICAL', icon: 'package', badge: '单选' },
      { id: 'qn_4', label: { 'zh-CN': '月卡/卡密', 'en-US': 'Passes / CDK' }, sublabel: { 'zh-CN': '自动发码可赠友', 'en-US': 'Instant Keys' }, url: '/catalog?type=CDK', icon: 'key' },
      { id: 'qn_5', label: { 'zh-CN': '领券中心', 'en-US': 'Coupons' }, sublabel: { 'zh-CN': '满200减40', 'en-US': 'Save up to 15%' }, url: '/coupons', icon: 'ticket', badge: '领券' },
      { id: 'qn_6', label: 'CDK兑换' as any, sublabel: { 'zh-CN': '直发游戏礼物箱', 'en-US': 'Redeem Rewards' }, url: '/redeem', icon: 'award' },
    ].map((x) => (x.id === 'qn_6' ? { ...x, label: { 'zh-CN': 'CDK兑换', 'en-US': 'Redeem CDK', 'ja-JP': 'コード引換' } } : x)),
    floors: [
      {
        id: 'fl_flash',
        title: { 'zh-CN': '限时特惠 · 邦邦人气必买榜', 'en-US': 'Flash Deals · Top Fan Favorites' },
        subtitle: { 'zh-CN': '官方独立站专属折扣 · 倒计时结束恢复原价', 'en-US': 'Official web-store exclusive pricing · Limited time' },
        layout: 'FLASH_SALE',
        productTypeFilter: 'ALL',
        productIds: ['prod_mygo_collection', 'prod_popipa_10th', 'prod_badge_s2', 'prod_transit_card'],
        visible: true,
        moreUrl: '/catalog?flash=1',
      },
      {
        id: 'fl_physical',
        title: { 'zh-CN': '官方简中限定国谷 & 公演周边', 'en-US': 'Official Band Merch & Shanghai LIVE Goods' },
        subtitle: { 'zh-CN': '8主唱吧唧支持单选（非盲盒）· 满额包邮现货直发', 'en-US': 'Direct-pick badges, holographic tickets, IC transit cards & concert penlights' },
        layout: 'GRID_4',
        productTypeFilter: 'PHYSICAL',
        productIds: ['prod_badge_s2', 'prod_laser_ticket', 'prod_transit_card', 'prod_live_penlight'],
        visible: true,
        moreUrl: '/catalog?type=PHYSICAL',
      },
      {
        id: 'fl_virtual',
        title: { 'zh-CN': '星石直充、数字收藏集 & 限定礼包', 'en-US': 'Star Gems, Digital Collections & Bundles' },
        subtitle: { 'zh-CN': '绑定玩家 ID · 支付后秒速直发游戏内礼物箱', 'en-US': 'Bind your BanG Dream! Player ID for instant Present Box delivery' },
        layout: 'GRID_4',
        productTypeFilter: 'VIRTUAL_ITEM',
        productIds: ['prod_star_topup', 'prod_mygo_collection', 'prod_dressup_set', 'prod_live_pass'],
        visible: true,
        moreUrl: '/catalog?type=VIRTUAL_ITEM',
      },
      {
        id: 'fl_cdk',
        title: { 'zh-CN': '星石月卡激活码 & 桌垫套装', 'en-US': 'Digital Pass Codes & Collector Sets' },
        subtitle: { 'zh-CN': '加密卡密自动发放 · 轻松馈赠同好邦友', 'en-US': 'Automated encrypted CDK issuance & giftable studio goods' },
        layout: 'GRID_4',
        productTypeFilter: 'CDK',
        productIds: ['prod_cdk_monthly', 'prod_cdk_vip', 'prod_deskmat_acrylic', 'prod_popipa_10th'],
        visible: true,
        moreUrl: '/catalog?type=CDK',
      },
    ],
  };

  const globalDecoration: PageDecorationConfig = {
    ...cnDecoration,
    announcementBar: {
      enabled: true,
      text: {
        'zh-CN': '♪ BanG Dream! 海外国际站：星石直充+10% · 乐队正版谷子满 $99 DHL 包邮 · 支持 Stripe / PayPal / Apple Pay',
        'en-US': '♪ BanG Dream! Global Official Store: +10% Bonus Star Gems · Free DHL Express over $99 · Stripe, PayPal & Apple Pay',
        'ja-JP': '♪ バンドリ！グローバル公式ストア：スター+10%増量・$99以上でDHL送料無料・Stripe / PayPal対応',
      },
      linkUrl: '/coupons',
    },
    popupModal: {
      enabled: true,
      id: 'pop_bd_gl_2026',
      badge: { 'zh-CN': '海外邦邦人专享 ♪', 'en-US': 'GLOBAL FAN PERK ♪', 'ja-JP': '初回限定特典 ♪' },
      title: { 'zh-CN': '领取 $5 新人券 + 星石直充额外 +10%', 'en-US': 'Claim $5 Welcome Coupon + 10% Bonus Star Gems', 'ja-JP': '初回$5 OFFクーポン＋スター10%増量' },
      body: { 'zh-CN': '支持 USD/EUR/JPY/GBP 多币种结算，Stripe/PayPal 托管安全支付，正版乐队谷子全球追踪配送。', 'en-US': 'Shop official BanG Dream! Star Gems and Band Merch in USD, EUR, JPY, or GBP with PCI-DSS hosted Stripe & PayPal checkout.' },
      ctaText: { 'zh-CN': '领取 $5 优惠券', 'en-US': 'Claim $5 Coupon', 'ja-JP': 'クーポンを獲得' },
      ctaUrl: '/coupons',
    },
  };

  const insertDec = db.prepare(`INSERT INTO page_decorations (site_code, config_json, updated_by) VALUES (?, ?, ?)`);
  await insertDec.run('cn', JSON.stringify(cnDecoration), 'usr_ops');
  await insertDec.run('global', JSON.stringify(globalDecoration), 'usr_ops');

  // 14. Seed Realistic Historical Orders, Payments, Mailbox & Tickets
  const dayAgo = (d: number) => new Date(Date.now() - d * 86400 * 1000).toISOString();
  const insertOrder = db.prepare(`
    INSERT INTO orders (
      id, order_no, idempotency_key, user_id, site_code, currency, status, payment_status, fulfillment_status,
      has_virtual, has_physical, has_cdk, subtotal_minor, discount_minor, shipping_minor, tax_minor, tax_rate_bps,
      total_minor, game_binding_snapshot_json, address_snapshot_json, shipping_carrier, tracking_no,
      tracking_events_json, ip_address, phone_snapshot, payment_channel, expires_at, paid_at, completed_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertOrderItem = db.prepare(`
    INSERT INTO order_items (
      id, order_id, product_id, sku_id, product_type, title_snapshot, sku_name_snapshot, image_snapshot,
      unit_price_minor, quantity, total_minor, game_item_payload_json, issued_cdks_json, delivery_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertPay = db.prepare(`
    INSERT INTO payments (
      id, payment_no, order_id, order_no, site_code, channel, amount_minor, currency, status,
      gateway_trade_no, callback_signature_valid, raw_callback_masked_json, paid_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
  `);

  // Sample Order 1: Completed CN MyGO!!!!! Digital Collection Order
  await insertOrder.run(
    'ord_hist_1', 'BDCN20261224091501A1', 'seed_idem_1', 'usr_player1', 'cn', 'CNY', 'COMPLETED', 'PAID', 'DELIVERED',
    1, 0, 0, 9900, 0, 0, 0, 0, 9900,
    JSON.stringify({ gameId: 'game_garupa', serverId: 'cn-bili', serverName: '简中服 · CiRCLE 官方区', characterUid: '10008888', characterName: 'CiRCLE工作人员_小灯推' }),
    null, null, null, '[]', '114.80.10.22', '13800138000', 'wechat',
    dayAgo(4), dayAgo(4), dayAgo(4), dayAgo(4)
  );
  await insertOrderItem.run(
    'oi_hist_1', 'ord_hist_1', 'prod_mygo_collection', 'sku_mygo_full5', 'VIRTUAL_ITEM',
    '【数字周边】MyGO!!!!! 官方数字收藏集「良辰共此曲」明码典藏套组', 'MyGO!!!!! 5人全员典藏集', '/assets/studio-mygo-cards.jpg',
    9900, 1, 9900,
    JSON.stringify([{ itemCode: 'DC_MYGO_FULL25', itemName: { 'zh-CN': '「良辰共此曲」全25张编号数字卡牌', 'en-US': '25x Serialized Digital Cards' }, quantity: 1 }]),
    '[]', 'DELIVERED'
  );
  await insertPay.run('pay_hist_1', 'PAYCN2026122401', 'ord_hist_1', 'BDCN20261224091501A1', 'cn', 'wechat', 9900, 'CNY', 'SUCCEEDED', 'WX420000241224001', '{"channel":"wechat","verified":true}', dayAgo(4), dayAgo(4));
  await db.prepare(`
    INSERT INTO game_mailbox (id, game_id, server_id, uid, order_no, idempotency_key, item_code, item_name, quantity, mail_title, delivered_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run('mail_seed_1', 'game_garupa', 'cn-bili', '10008888', 'BDCN20261224091501A1', 'BDCN20261224091501A1:oi_hist_1:0', 'DC_MYGO_FULL25', '「良辰共此曲」全25张编号数字卡牌', 1, 'BanG Dream! 官方商城直发到账', dayAgo(4));

  // Sample Order 2: Shipped CN Physical Merch Order (8 Vocalist Badges Box + Transit Card!)
  await insertOrder.run(
    'ord_hist_2', 'BDCN20261226142002B2', 'seed_idem_2', 'usr_player1', 'cn', 'CNY', 'SHIPPED', 'PAID', 'DELIVERED',
    0, 1, 0, 25700, 4000, 0, 0, 0, 21700,
    null,
    JSON.stringify({ recipientName: '林小灯', phone: '13800138000', countryCode: 'CN', countryName: '中国大陆', stateProvince: '上海市', city: '上海市', district: '杨浦区', addressLine1: '五角场政立路485号创智天地9号楼', postalCode: '200433' }),
    'SF_EXPRESS', 'SF168899220011',
    JSON.stringify([
      { time: dayAgo(2), location: '上海杨浦官方国谷直发仓', status: '【简中限定】徽章端盒与流麻交通卡已加固打包出库，交付顺丰速运' },
      { time: dayAgo(1), location: '上海虹桥中转场', status: '快件已到达中转场，正在发往杨浦五角场营业部' },
      { time: new Date(Date.now() - 4 * 3600 * 1000).toISOString(), location: '上海杨浦五角场营业点', status: '顺丰派送员正在派件，请保持电话畅通' },
    ]),
    '114.80.10.22', '13800138000', 'alipay',
    dayAgo(2), dayAgo(2), null, dayAgo(2)
  );
  await insertOrderItem.run(
    'oi_hist_2a', 'ord_hist_2', 'prod_badge_s2', 'sku_badge_box8', 'PHYSICAL',
    '【简中限定第二期】《BanG Dream!》8位主唱 角色马口铁徽章（吧唧 · 支持单选）', '全8位主唱端盒礼装', '/assets/studio-badges.jpg',
    18800, 1, 18800, '[]', '[]', 'DELIVERED'
  );
  await insertOrderItem.run(
    'oi_hist_2b', 'ord_hist_2', 'prod_transit_card', 'sku_ic_tomori', 'PHYSICAL',
    '【5.5周年纪念联名】磁带风镭射流麻亚克力全国通用交通卡（330+城市互联）', '高松灯款 (MyGO!!!!! 晴海蓝流麻磁带)', '/assets/studio-transit-card.jpg',
    6900, 1, 6900, '[]', '[]', 'DELIVERED'
  );
  await insertPay.run('pay_hist_2', 'PAYCN2026122602', 'ord_hist_2', 'BDCN20261226142002B2', 'cn', 'alipay', 21700, 'CNY', 'SUCCEEDED', 'ALI202612262200991', '{"channel":"alipay","verified":true}', dayAgo(2), dayAgo(2));

  // Sample Order 3: Completed Global USD Order (Stripe + US Sales Tax)
  await insertOrder.run(
    'ord_hist_3', 'BDGL20261227103003C3', 'seed_idem_3', 'usr_global1', 'global', 'USD', 'COMPLETED', 'PAID', 'DELIVERED',
    1, 0, 0, 1899, 0, 0, 157, 825, 2056,
    JSON.stringify({ gameId: 'game_garupa', serverId: 'en-ww', serverName: '国际服 · Worldwide (EN)', characterUid: '80001001', characterName: 'Roselia_YukinaFan' }),
    null, null, null, '[]', '72.14.201.44', '+14155550199', 'stripe',
    dayAgo(1), dayAgo(1), dayAgo(1), dayAgo(1)
  );
  await insertOrderItem.run(
    'oi_hist_3', 'ord_hist_3', 'prod_dressup_set', 'sku_costume_roselia', 'VIRTUAL_ITEM',
    '[LIVE Costume] Roselia "Rosenchor" 3D Stage Outfit & Theme Set', 'Roselia "Rosenchor" 5-Member 3D Outfit Set', '/assets/studio-collector-box.jpg',
    1899, 1, 1899,
    JSON.stringify([{ itemCode: 'COSTUME_ROSE_3D', itemName: { 'zh-CN': 'Roselia「Rosenchor」3D演出服×5', 'en-US': 'Roselia Rosenchor 3D Outfits x5' }, quantity: 1 }]),
    '[]', 'DELIVERED'
  );
  await insertPay.run('pay_hist_3', 'PAYGL2026122703', 'ord_hist_3', 'BDGL20261227103003C3', 'global', 'stripe', 2056, 'USD', 'SUCCEEDED', 'pi_3Qx8BangDream003', '{"channel":"stripe","verified":true}', dayAgo(1), dayAgo(1));

  // Sample Order 4: Failed Virtual Delivery Order (Ready for Support Manual Re-deliver demo!)
  await insertOrder.run(
    'ord_hist_4', 'BDCN20261228011004D4', 'seed_idem_4', 'usr_player1', 'cn', 'CNY', 'FULFILLMENT_FAILED', 'PAID', 'FAILED',
    1, 0, 0, 9800, 0, 0, 0, 0, 9800,
    JSON.stringify({ gameId: 'game_garupa', serverId: 'cn-bili', serverName: '简中服 · CiRCLE 官方区', characterUid: '10008888', characterName: 'CiRCLE工作人员_小灯推' }),
    null, null, null, '[]', '114.80.10.22', '13800138000', 'wechat',
    dayAgo(0), dayAgo(0), null, dayAgo(0)
  );
  await insertOrderItem.run(
    'oi_hist_4', 'ord_hist_4', 'prod_star_topup', 'sku_star_980', 'VIRTUAL_ITEM',
    '《少女乐团派对!》星石官方独立站直充（加赠 10%）', '980 付费星石 + 赠 98 免费星石', '/assets/prod-star-gems.jpg',
    9800, 1, 9800,
    JSON.stringify([{ itemCode: 'CURR_STAR_GEM', itemName: { 'zh-CN': '星石 (含10%加赠)', 'en-US': 'Star Gems (+10%)' }, quantity: 1078 }]),
    '[]', 'FAILED'
  );
  await insertPay.run('pay_hist_4', 'PAYCN2026122804', 'ord_hist_4', 'BDCN20261228011004D4', 'cn', 'wechat', 9800, 'CNY', 'SUCCEEDED', 'WX420000281228004', '{"channel":"wechat","verified":true}', dayAgo(0), dayAgo(0));
  await db.prepare(`
    INSERT INTO fulfillment_jobs (id, order_id, order_no, order_item_id, job_type, payload_json, status, attempts, max_attempts, last_error)
    VALUES (?, ?, ?, ?, 'GAME_DIRECT', ?, 'DEAD_LETTER', 4, 4, 'GARUPA_SERVER_MAINTENANCE_503: 简中服维护期间直发超时，等待客服人工补发至礼物箱')
  `).run(
    'fjob_hist_4', 'ord_hist_4', 'BDCN20261228011004D4', 'oi_hist_4',
    JSON.stringify({ gameId: 'game_garupa', serverId: 'cn-bili', uid: '10008888', items: [{ itemCode: 'CURR_STAR_GEM', itemName: { 'zh-CN': '星石 (含10%加赠)', 'en-US': 'Star Gems (+10%)' }, quantity: 1078 }] })
  );

  // Sample Invoice Request
  await db.prepare(`
    INSERT INTO invoices (id, invoice_no, order_id, order_no, user_id, site_code, invoice_type, title, tax_id, email, amount_minor, currency, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'REQUESTED')
  `).run('inv_seed_1', 'INV20261227001', 'ord_hist_2', 'BDCN20261226142002B2', 'usr_player1', 'cn', 'PERSONAL', '林小灯', '', 'player@bangdream-shop.com', 21700, 'CNY');

  // Sample Support Ticket
  await db.prepare(`
    INSERT INTO tickets (id, ticket_no, user_id, order_id, order_no, site_code, category, subject, status, priority, assigned_to)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', 'HIGH', 'usr_support')
  `).run('tkt_seed_1', 'TK20261228001', 'usr_player1', 'ord_hist_4', 'BDCN20261228011004D4', 'cn', 'DELIVERY', '980星石直充显示发货异常，麻烦客服帮忙补发至礼物箱');
  await db.prepare(`
    INSERT INTO ticket_messages (id, ticket_id, sender_id, sender_name, sender_role, content)
    VALUES (?, ?, ?, ?, 'USER', ?)
  `).run('tmsg_1', 'tkt_seed_1', 'usr_player1', '灯推邦邦人', '麻里奈客服您好！我充值的 980 星石（订单号 BDCN20261228011004D4）显示发货异常，请帮我核实并补发到简中服玩家 ID 10008888，谢谢♪');

  });

  await writeAuditLog({
    actorId: 'system',
    actorName: 'System Bootstrap',
    actorRole: 'ADMIN',
    action: 'SEED_INIT',
    module: 'SYSTEM',
    summary: 'Initialized BanG Dream! Girls Band Party! Official Store (CN & Global sites, 12 IP products, 9 bands, RBAC & sandboxes).',
  });

  console.log('[Seed] BanG Dream! Official Store database initialized successfully.');
}
