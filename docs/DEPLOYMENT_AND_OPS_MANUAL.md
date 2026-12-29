# 部署包、高并发运维与上线验收手册 (DEPLOYMENT & OPS MANUAL)

## 1. 快速本地启动与验证

```bash
# 1. 安装依赖
npm install

# 2. 构建前后端生产包
npm run build

# 3. 启动生产服务 (同时提供 API + C端商城 + B端后台 + 支付/游戏沙盒)
npm run start
# 访问商城首页：http://127.0.0.1:4000
# 访问运营后台：http://127.0.0.1:4000/admin

# 4. 运行自动化全链路验收测试
npm run test:e2e
```

## 1.1 免费云端全栈部署（Supabase PostgreSQL + Render + Cloudflare）

1. **数据库（Supabase Free PostgreSQL）**：
   - 后端原生支持通过 `DATABASE_URL` 连接 Supabase PostgreSQL 17（支持 Supavisor IPv4 Session/Transaction Pooler，SSL 自动开启；未设置 `DATABASE_URL` 时自动回退本地 SQLite）。
   - 启动时自动检查并初始化全套 36 张表与演示种子数据；线上健康探针 `GET /api/health` 会返回 `"dialect": "postgres"`。
2. **应用托管（Render Free Docker Blueprint）**：
   - 直接导入仓库根目录 `render.yaml`，并在 Render Environment 中填入 Supabase **Session Pooler** 连接串（`DATABASE_URL`）。
3. **全球加速与防休眠（Cloudflare Workers Free）**：
   - 部署 `cloudflare/worker.js`（已开启 `/assets/*` 7 天边缘缓存与每 10 分钟 `/api/health` Cron 保活）。

## 2. 演示与验收账号清单（《BanG Dream! 少女乐团派对!》官方商城）

| 角色 | 账号 (Email) | 密码 | 说明 |
|---|---|---|---|
| **超级管理员 (ADMIN)** | `admin@bangdream-shop.com` | `Admin@2026` | B 端 12 大模块全权限 + RBAC/审计 |
| **商城运营 (OPERATOR)** | `ops@bangdream-shop.com` | `Ops@2026` | 商品/游戏/营销/物流/装修/多语言 |
| **售后客服 (SUPPORT)** | `support@bangdream-shop.com` | `Support@2026` | 订单发货/改址/星石人工补发/退款审/工单 |
| **财务专员 (FINANCE)** | `finance@bangdream-shop.com` | `Finance@2026` | 流水/对账 CSV 导出/发票开具/退款审 |
| **成年玩家 (主测)** | `player@bangdream-shop.com` | `Player@2026` | 已实名、已绑简中服 ID `10008888` & 国际服 `80001001` |
| **未成年玩家 (防沉迷)** | `minor@bangdream-shop.com` | `Minor@2026` | 8–16 岁受单笔 ≤¥50 / 月 ≤¥200 防沉迷拦截验证 |
| **海外玩家 (Global)** | `yukina.fan@example.com` | `Global@2026` | 美国地址 + USD/Stripe/Sales Tax 体验 |

## 3. 国内/海外多域名与高并发生产云资源方案 (1万–5万 QPS 弹性扩展)

1. **边缘加速与静态资源**：
   - 国内站 (`cn.store.bangdream-shop.com`)：阿里云 CDN / 腾讯云 EdgeOne + 高防 DDoS + WAF；需配置已备案域名与 SSL 证书。
   - 海外站 (`global.store.bangdream-shop.com`)：Cloudflare Enterprise / AWS CloudFront 就近边缘缓存（静态资源缓存命中率 >98%，首屏加载 ≤ 1.2s）。
2. **容器化无状态应用层**：
   - 使用附带 `Dockerfile` + `docker-compose.yml` 部署至 Kubernetes / ECS 弹性伸缩组；大促活动前按 CPU/QPS 指标自动扩容至 8~32 Pod。
3. **数据层与缓存层（大促升级建议）**：
   - 将内嵌 SQLite 替换为 **PostgreSQL 16 (主从读写分离)**，国内与海外物理分库满足数据本地化与 GDPR/中国数据出境合规。
   - 接入 **Redis Cluster** 承载热点商品库存预扣（Lua 原子脚本）、分布式限流与会话缓存。
   - 接入 **Kafka / RocketMQ** 承接 `fulfillment_jobs` 异步直发削峰填谷，保证支付与游戏发货最终一致性。
4. **监控、告警与灾备 (7×24)**：
   - 健康探针：`GET /api/health`（每 10s 检测）。
   - 关键告警阈值：支付回调验签失败 > 5/min、死信履约队列 `DEAD_LETTER > 0`、API 5xx > 0.5%、订单超时率突增。
   - 备份策略：数据库每日全量加密快照 + 每 5 分钟 WAL/PITR 增量归档，跨可用区容灾 RPO < 5min、RTO < 15min。

## 4. 生产合规资质上线前自查表 (PRD 5.3)

- **国内站上线前必须具备**：主体营业执照、ICP 备案号、公安网备号、增值电信业务经营许可证（EDI/ICP）、游戏版号与运营主体授权一致性文件、微信商户号/支付宝商户号实名签约、国家新闻出版署防沉迷实名接口对接密钥。
- **海外站上线前必须具备**：海外主体（如新加坡/香港公司）、Stripe/PayPal 生产商户账号（使用其托管收银台降低 PCI-DSS 审计范围至 SAQ-A）、GDPR/CCPA 隐私条款法务定稿、目标国 VAT/GST 税务申报代理（如 Stripe Tax / Avalara）。
