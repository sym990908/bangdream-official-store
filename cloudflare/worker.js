/**
 * Optional Cloudflare Free Worker:
 * 1) Acts as Global Edge Reverse Proxy & Asset Cache in front of Render Free Web Service
 * 2) Scheduled Cron Trigger (every 10 min) keeps Render Free instance warm for instant demos
 *
 * Deploy via Cloudflare Dashboard -> Workers & Pages -> Create Worker,
 * set ORIGIN_URL = "https://<your-app>.onrender.com" in Worker Variables.
 */
export default {
  async fetch(request, env) {
    const origin = (env.ORIGIN_URL || 'https://bangdream-official-store.onrender.com').replace(/\/$/, '');
    const url = new URL(request.url);
    const targetUrl = `${origin}${url.pathname}${url.search}`;

    const headers = new Headers(request.headers);
    headers.set('X-Forwarded-Host', url.host);

    const upstreamReq = new Request(targetUrl, {
      method: request.method,
      headers,
      body: request.method !== 'GET' && request.method !== 'HEAD' ? request.body : undefined,
      redirect: 'manual',
    });

    const resp = await fetch(upstreamReq, {
      cf: url.pathname.startsWith('/assets/')
        ? { cacheTtl: 86400 * 7, cacheEverything: true }
        : undefined,
    });

    if (resp.headers.get('x-render-routing') === 'no-server') {
      return new Response(
        `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BanG Dream! 官方商城 · 等待源站部署</title><style>body{font-family:system-ui,-apple-system,sans-serif;background:#F7F8FA;color:#111827;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px}.card{max-width:540px;background:#fff;border:1px solid #E5E7EB;border-top:3px solid #E11D64;border-radius:16px;padding:32px;box-shadow:0 8px 30px rgba(0,0,0,.05)}h1{font-size:20px;margin:0 0 12px}p{font-size:14px;line-height:1.6;color:#4B5563}code{background:#F3F4F6;padding:2px 6px;border-radius:6px;font-size:12px}a.btn{display:inline-block;margin-top:16px;background:#E11D64;color:#fff;text-decoration:none;padding:10px 18px;border-radius:10px;font-weight:600;font-size:14px}</style></head><body><div class="card"><h1>Cloudflare 边缘代理与保活节点已就绪</h1><p>当前源站 <code>${origin}</code> 尚未在 Render 上线。点击下方按钮一键通过 GitHub 仓库的 <code>render.yaml</code> 部署 Render 免费服务，部署完成后刷新本页即可直接访问 BanG Dream! 官方独立商城。</p><a class="btn" href="https://render.com/deploy?repo=https://github.com/sym990908/bangdream-official-store" target="_blank" rel="noreferrer">一键部署到 Render Free →</a></div></body></html>`,
        { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }
      );
    }

    const newResp = new Response(resp.body, resp);
    if (url.pathname.startsWith('/assets/')) {
      newResp.headers.set('Cache-Control', 'public, max-age=604800, immutable');
    }
    return newResp;
  },

  async scheduled(_event, env) {
    const origin = (env.ORIGIN_URL || 'https://bangdream-official-store.onrender.com').replace(/\/$/, '');
    const res = await fetch(`${origin}/api/health`);
    console.log(JSON.stringify({ event: 'keepalive_ping', origin, status: res.status }));
  },
};
