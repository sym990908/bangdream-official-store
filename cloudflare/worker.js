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

    const newResp = new Response(resp.body, resp);
    if (url.pathname.startsWith('/assets/')) {
      newResp.headers.set('Cache-Control', 'public, max-age=604800, immutable');
    }
    return newResp;
  },

  async scheduled(_event, env) {
    const origin = (env.ORIGIN_URL || 'https://bangdream-official-store.onrender.com').replace(/\/$/, '');
    await fetch(`${origin}/api/health`);
  },
};
