# 数据库设计文档 (DATABASE DESIGN)

本系统采用标准关系型数据库结构：开发与单机交付默认内嵌 Node 22 原生 `node:sqlite` (WAL 模式 + 外键强约束，零运维即开即用)；生产高并发集群部署可按同结构无缝迁移至 **PostgreSQL 16**（支持按 `site_code` 物理分库：国内 CN 独立实例 / 海外 Global 独立实例）。

## 核心 ER 关系概览

```
sites (CN / Global) ──< page_decorations
                    ──< shipping_templates
                    ──< coupons ──< user_coupons

users ──< user_game_bindings >── games ──< game_characters
      ──< addresses                    ──< game_mailbox
      ──< cart_items
      ──< orders ──< order_items >── product_skus >── products >── categories
                 ──< payments                       ──< cdk_inventory (AES-256-GCM)
                 ──< refunds
                 ──< fulfillment_jobs (异步重试与死信队列)
                 ──< invoices
      ──< tickets ──< ticket_messages

rbac_roles ──< users (staff) ──< audit_logs
risk_blacklist (USER / IP / PHONE / CHARACTER_UID)
```

## 核心表清单（共 29 张业务与审计表）

1. **多站点与国际化**：`sites`, `currencies`, `tax_rates`, `i18n_translations`
2. **账号与权限**：`rbac_roles`, `users`, `otp_codes`, `oauth_identities`
3. **游戏接口与沙盒**：`games`, `game_characters`, `game_mailbox`, `user_game_bindings`
4. **商品与卡密池**：`categories`, `products`, `product_skus`, `cdk_inventory`
5. **交易与履约**：`cart_items`, `addresses`, `shipping_templates`, `carriers`, `orders`, `order_items`, `payments`, `refunds`, `fulfillment_jobs`, `invoices`
6. **营销、装修、工单与风控审计**：`coupons`, `user_coupons`, `promo_cdk_batches`, `promo_cdk_codes`, `tickets`, `ticket_messages`, `page_decorations`, `risk_blacklist`, `audit_logs`, `notification_logs`

## 关键索引与一致性保障

- **防超卖并发控制**：下单事务使用 `BEGIN IMMEDIATE` + 条件原子扣减 `UPDATE product_skus SET stock = stock - ?, reserved_stock = reserved_stock + ? WHERE id = ? AND stock >= ?`。
- **订单幂等防重**：`orders.idempotency_key` 建立 `UNIQUE` 唯一索引。
- **支付流水幂等**：`payments.gateway_trade_no` 建立 `UNIQUE` 唯一索引；同一订单二次不同流水支付自动触发 `DUPLICATE_REFUNDED` 原路退款。
- **游戏直发幂等**：`game_mailbox.idempotency_key` (`{orderNo}:{orderItemId}:{idx}`) 建立 `UNIQUE` 唯一索引，确保重试队列绝不重复发放道具。
- **卡密静态加密**：`cdk_inventory.code_encrypted` 使用 AES-256-GCM 密文落库，展示层仅返回脱敏掩码 `code_masked`，仅在买家已支付订单详情解密释放。
