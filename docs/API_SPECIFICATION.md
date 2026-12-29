# API 接口契约与外部系统集成文档 (API SPECIFICATION)

**公共请求头**：
- `X-Site-Code`: `cn` | `global`（生产环境可由 Nginx 按域名自动注入）
- `Authorization`: `Bearer <JWT>`（同时支持 `HttpOnly` Cookie `bd_store_token`）
- `Idempotency-Key`: 下单写操作建议传入唯一 UUID 防止弱网重复下单

---

## 1. C 端商城接口 (`/api/*`)

| 方法 | 路径 | 说明 |
|---|---|---|
| `GET` | `/api/health` | 健康检查与数据库探活 |
| `GET` | `/api/security/captcha` | 获取行为滑块拼图验证码（SVG+Token） |
| `POST` | `/api/security/captcha/verify` | 校验滑块坐标与拖动耗时，换取一次性 `passToken` |
| `POST` | `/api/auth/otp/send` | 发送手机短信 / 邮箱登录注册验证码 |
| `POST` | `/api/auth/register` / `/api/auth/login` | 密码/验证码注册与登录 |
| `POST` | `/api/auth/oauth/:provider` | 第三方授权登录（CN:`wechat`/`qq`; Global:`google`/`apple`） |
| `POST` | `/api/auth/real-name` | 国内防沉迷实名认证（解析年龄段与未成年人消费限额） |
| `GET` | `/api/auth/export-data` | 海外 GDPR Article 20 个人隐私数据 JSON 导出 |
| `GET` | `/api/game/lookup` | 实时查询校验游戏区服与角色 UID |
| `GET/POST/DELETE` | `/api/user/bindings` | 绑定/解绑/切换默认游戏角色 |
| `GET` | `/api/user/mailbox` | 查询绑定角色游戏内邮箱已到账虚拟道具 |
| `GET` | `/api/store/bootstrap` | 拉取站点配置、币种、税率、分类、游戏、首页装修、多语言 |
| `GET` | `/api/products` / `/api/products/:slug` | 商品检索、多维度筛选排序与详情 |
| `GET/POST/PATCH/DELETE` | `/api/cart` & `/api/cart/clean-invalid` | 购物车增删改查与失效商品清理 |
| `GET/POST/DELETE` | `/api/addresses` | 国内/海外多格式收货地址管理 |
| `GET/POST` | `/api/coupons`, `/api/coupons/:id/claim`, `/api/cdk/redeem` | 领券中心与 CDK 活动码核销直发 |
| `POST` | `/api/orders/preview` | 结账试算（多币种、优惠券、满包邮运费、海外VAT/GST、防沉迷预检） |
| `POST` | `/api/orders` | 创建订单（黑名单拦截 + 4维限购 + 防沉迷 + 原子扣库 + 幂等） |
| `GET/POST` | `/api/orders`, `/:orderNo/cancel`, `/:orderNo/refund`, `/:orderNo/redeliver-request`, `/:orderNo/invoice` | 订单查询、取消、退款、一键补发、申请发票 |
| `GET/POST` | `/api/tickets`, `/api/tickets/:id/messages` | 售后工单提交与客服对话 |

---

## 2. 聚合支付网关接口 (`/api/payments/*` & `/gateway/*`)

### 2.1 创建支付单 `POST /api/payments/create`
请求体：`{ "orderNo": "AGCN...", "channel": "wechat" }`

### 2.2 支付渠道签名回调 `POST /gateway/webhook/:channel`
**安全校验**：
1. 必须携带 `X-Pay-Signature` 请求头，计算方式：`HMAC-SHA256(canonical, PAYMENT_WEBHOOK_SECRET)`
   - `canonical = "{channel}|{paymentNo}|{orderNo}|{gatewayTradeNo}|{amountMinor}|{currency}|{eventStatus}|{timestamp}"`
2. 校验 `timestamp` 与服务器时间差 ≤ 5 分钟（防重放攻击）。
3. 校验 `amountMinor` 与 `currency` 严格等于订单实付金额。
4. 幂等处理相同 `gatewayTradeNo`；若已支付订单收到不同 `gatewayTradeNo`，自动记账 `DUPLICATE_REFUNDED` 并触发全额原路退款单。

---

## 3. 游戏服务端直发接口契约 (`/mock-game/*` 或生产游戏服 URL)

### 3.1 角色校验 `POST /mock-game/verify-character`
请求：`{ "gameId": "game_starfall", "serverId": "cn-1", "uid": "10008888" }`

### 3.2 虚拟道具/礼包直发 `POST /mock-game/deliver`
- 请求头：`X-Game-Signature: HMAC-SHA256(rawBody, GAME_WEBHOOK_SECRET)`、`X-Idempotency-Key: {orderNo}:{orderItemId}`
- 请求体：`{ "gameId", "serverId", "uid", "orderNo", "orderItemId", "items": [{ "itemCode", "itemName", "quantity" }], "timestamp" }`
- 失败策略：商城侧持久化 `fulfillment_jobs` 队列，失败按 `5s → 15s → 45s` 指数退避重试 4 次，耗尽进入 `DEAD_LETTER` 告警，客服/运营在 B 端一键点击【人工补发】。

---

## 4. B 端运营管理后台接口 (`/api/admin/*`)

所有接口均受 `requireStaff` + `requirePermission(...)` RBAC 严格鉴权保护，且关键变更自动写入 `audit_logs`：
- `/api/admin/dashboard`（经营数据看板）
- `/api/admin/products` & `/api/admin/skus/:skuId/cdks`（商品/SKU/卡密池管理）
- `/api/admin/games`（游戏项目/Webhook/沙盒故障率/游戏邮箱查看）
- `/api/admin/orders`, `/:id/ship`, `/:id/address`, `/:id/redeliver`, `/refunds/:id/review`（订单履约与售后审核）
- `/api/admin/finance/summary`, `/finance/export`（CSV导出审计）, `/invoices/:id`
- `/api/admin/marketing`, `/coupons`, `/promo-cdks`
- `/api/admin/users`, `/risk/blacklist`
- `/api/admin/logistics`, `/decoration/:siteCode`, `/tickets`, `/i18n-compliance`, `/system`
