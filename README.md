# BanG Dream! 少女乐团派对! 官方独立销售商城（国内 + 海外）

对标腾讯道聚城 / 聚城派的**纯销售型官方直营独立站**（PC Web + H5 响应式 + B 端 12 大模块运营中台 + 聚合支付沙盒 + 游戏服直发沙盒）。

## 核心能力
- **双站点架构（方案 A）**：中国大陆站 (`CN · CNY`) & 海外国际站 (`Global · USD/EUR/JPY/GBP`)，简中/繁中/EN/日本語 4 语种切换。
- **四大商品形态**：星石直充与数字周边（直发游戏礼物箱）、十周年纪念组合礼包、官方正版实体国谷（8主唱吧唧单选/镭射票/330+城市交通卡/PalVerse手办）、AES-256 加密卡密池自动发码。
- **全链路风控与合规**：行为滑块验证码、IP/账号/角色/手机 4 维限购、HMAC-SHA256 支付回调验签、防重复支付自动退款、15 分钟超时关单、国内实名/未成年人防沉迷限额、海外 GDPR/CCPA Cookie 偏好与 VAT/GST 自动计税。
- **B 端 12 大模块运营后台 (`/admin`)**：数据看板、商品与卡密池、游戏关联与沙盒、订单履约与人工补发、支付对账 CSV 导出与发票、营销与 CDK、用户与风控黑名单、物流模板、首页可视化装修、客服工单、多语言合规、RBAC 权限与审计日志。

## 免费云部署方案（GitHub + Render + Cloudflare + Supabase）

### 1. 一键部署到 Render（免费层）+ Supabase PostgreSQL（免费持久化）
项目已内置 [`render.yaml`](render.yaml) 与 [`Dockerfile`](Dockerfile)（Node 22），原生支持 **Supabase PostgreSQL 17 (`DATABASE_URL`)** 并在未配置时自动回退本地 SQLite：
1. 登录 [Render Dashboard](https://dashboard.render.com) → **New +** → **Blueprint**（或点击一键部署链接）
2. 连接本 GitHub 仓库 → Render 自动识别 `render.yaml`（`plan: free`，区域 `singapore`，自动生成全部加密密钥）
3. 在提示的 `DATABASE_URL` 环境变量中填入 Supabase 项目的 **Session Pooler (IPv4)** 连接串（Supabase Dashboard → 顶部 **Connect** → **Session pooler**）
4. 点击 **Apply**，约 3 分钟完成构建并自动初始化全部演示数据；访问 `/api/health` 显示 `"dialect": "postgres"` 即表示已连上 Supabase 持久化数据库！

### 2. 接入 Cloudflare（免费全球 CDN + 防休眠）
- **自定义域名加速**：在 Cloudflare DNS 添加 `CNAME` 指向你的 `*.onrender.com`（开启橙色云代理）即可获得全球 CDN + WAF + 免费 SSL。
- **防休眠 + 静态加速**：可直接将 [`cloudflare/worker.js`](cloudflare/worker.js) 部署为 Cloudflare Worker，配置环境变量 `ORIGIN_URL` 与每 10 分钟 Cron Trigger。

### 3. 本地开发与验证
```bash
npm install
npm run build
npm start            # 访问 http://127.0.0.1:4000
npm run test:e2e     # 运行 10 项全链路自动化验收测试
```

## 演示体验账号
| 角色 | 邮箱 | 密码 |
|---|---|---|
| 成年玩家 | `player@bangdream-shop.com` | `Player@2026` |
| 未成年玩家 (防沉迷) | `minor@bangdream-shop.com` | `Minor@2026` |
| 超级管理员 | `admin@bangdream-shop.com` | `Admin@2026` |
| 商城运营 | `ops@bangdream-shop.com` | `Ops@2026` |
| 售后客服 | `support@bangdream-shop.com` | `Support@2026` |
| 财务专员 | `finance@bangdream-shop.com` | `Finance@2026` |
