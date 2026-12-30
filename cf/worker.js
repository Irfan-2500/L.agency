/* =====================================================================
   CLOUDFLARE WORKER — pptstore.in Cloudflare par.
   Vercel jo kaam khud karta tha, wo yahan hai:
     • vercel.json ke redirects (pptstore.in → www), rewrites (sitemap, SEO pages) aur headers
     • /api/*.js functions (payment, sitemap/SEO, AI PPT, visits, feed, site on/off) — wahi purana code
     • middleware.js wala "Website Live / Off" switch
   Images / CSS / JS (uploads/, js/, videos/, demo/) seedha Cloudflare se jaati hain, Worker nahi chalta (free + tez).
   Setup: CLOUDFLARE-SETUP.md
   ===================================================================== */
import "./setup.js";   // pehle ye, taaki api files config.js padh sakein
import VJ from "../vercel.json";
import seo from "../api/seo.js";
import feed from "../api/feed.js";
import hit from "../api/hit.js";
import site from "../api/site.js";
import aiPpt from "../api/ai-ppt.js";
import aiImg from "../api/ai-img.js";
import payConfig from "../api/pay-config.js";
import payOrder from "../api/pay-order.js";
import payVerify from "../api/pay-verify.js";
import payDl from "../api/pay-dl.js";
import FILES from "./files.gen.js";

const API = { seo, feed, hit, site, "ai-ppt": aiPpt, "ai-img": aiImg, "pay-config": payConfig, "pay-order": payOrder, "pay-verify": payVerify, "pay-dl": payDl };
const SCRIPT = (/orderUrl:\s*"([^"]+)"/.exec(FILES["config.js"] || "") || [])[1] || "";

/* ---------- vercel.json patterns → RegExp ---------- */
function toRe(src) {
  let re = "", i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === ":") { const m = /^:(\w+)(\*)?/.exec(src.slice(i)); re += m[2] ? `(?<${m[1]}>.*)` : `(?<${m[1]}>[^/]+)`; i += m[0].length; continue; }
    if (c === "(") { const j = src.indexOf(")", i); re += src.slice(i, j + 1); i = j + 1; continue; }
    re += /[.+?^${}|[\]\\]/.test(c) ? "\\" + c : c === "*" ? ".*" : c; i++;
  }
  return new RegExp("^" + re + "$");
}
const fill = (dest, g) => dest.replace(/:(\w+)\*?/g, (m, k) => (g && g[k] != null ? g[k] : ""));
const REDIRECTS = (VJ.redirects || []).map(r => ({ ...r, re: toRe(r.source) }));
const REWRITES = (VJ.rewrites || []).map(r => ({ ...r, re: toRe(r.source) }));
const HEADERS = (VJ.headers || []).map(r => ({ ...r, re: toRe(r.source) }));

/* Ye kabhi bahar nahi jaani chahiye (inko .assetsignore upload hi nahi karta, ye doosri suraksha hai) */
const PRIVATE = /(^|\/)\.|^\/(api|google-script|includes|storage|node_modules|admin|cf)(\/|$)|\.(php|gs|md|lock|log|ini|toml)$|^\/(server\.js|middleware\.js|package(-lock)?\.json|vercel\.json)$/i;
const GATED = /^\/((?!api\/|admin|team|js\/|uploads\/|config\.js|favicon|_vercel|.*\.(?:png|jpe?g|webp|avif|gif|svg|ico|css|js|mjs|json|xml|txt|webmanifest|pdf|pptx?|docx?|xlsx?|zip|mp3|mp4|webm|woff2?|ttf|otf|map)$).*)$/;
const OFF_PAGE = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="robots" content="noindex, nofollow"><meta name="viewport" content="width=device-width,initial-scale=1"><title>404 Not Found</title>
<style>body{font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:90vh;margin:0;color:#444}h1{font-size:22px;font-weight:600}</style></head>
<body><div><h1>404 · Not Found</h1><p>The requested URL was not found on this server.</p></div></body></html>`;
const html = (body, status, extra) => new Response(body, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", ...(extra || {}) } });

/* ---------- Website Live / Off: Google Script ki 'siteStatus', 20 sec yaad ---------- */
let SITE = { on: true, t: 0 }, SITE_BUSY = null;
function siteRefresh() {
  if (!SITE_BUSY && SCRIPT) SITE_BUSY = (async () => {
    try {
      const r = await fetch(SCRIPT, { method: "POST", signal: AbortSignal.timeout(2500), headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ action: "siteStatus" }) });
      const j = await r.json(); SITE = { on: !(j && j.ok && j.on === false), t: Date.now() };
    } catch (e) { SITE = { on: SITE.on, t: Date.now() }; }
    SITE_BUSY = null;
  })();
  return SITE_BUSY || Promise.resolve();
}

/* ---------- Vercel jaisa req / res, taaki api/*.js bina badle chalein ---------- */
async function runApi(fn, request, query, cf) {
  const headers = {};
  request.headers.forEach((v, k) => { headers[k] = v; });
  if (cf) {   // visitor ka desh / state / shehar (Vercel ke naam se, hit.js yahi padhta hai)
    if (cf.country) headers["x-vercel-ip-country"] = cf.country;
    if (cf.regionCode) headers["x-vercel-ip-country-region"] = cf.regionCode;
    if (cf.city) headers["x-vercel-ip-city"] = encodeURIComponent(cf.city);
  }
  if (!headers["x-forwarded-for"] && headers["cf-connecting-ip"]) headers["x-forwarded-for"] = headers["cf-connecting-ip"];
  let body;
  if (request.method !== "GET" && request.method !== "HEAD") {
    const raw = await request.text(), ct = headers["content-type"] || "";
    if (raw) {
      if (/json/i.test(ct)) { try { body = JSON.parse(raw); } catch (e) { body = raw; } }
      else if (/x-www-form-urlencoded/i.test(ct)) body = Object.fromEntries(new URLSearchParams(raw));
      else body = raw;
    }
  }
  const req = { method: request.method, url: request.url, headers, query, body };
  const out = { status: 200, headers: new Headers(), chunks: [], done: false };
  const res = {
    get statusCode() { return out.status; }, set statusCode(v) { out.status = v; },
    get headersSent() { return out.done; }, get writableEnded() { return out.done; },
    status(c) { out.status = c; return res; },
    setHeader(k, v) { out.headers.set(k, String(v)); return res; },
    getHeader(k) { return out.headers.get(k); },
    removeHeader(k) { out.headers.delete(k); },
    write(c) { if (c != null) out.chunks.push(c); return true; },
    end(c) { if (c != null) out.chunks.push(c); out.done = true; return res; },
    json(o) { if (!out.headers.has("Content-Type")) out.headers.set("Content-Type", "application/json; charset=utf-8"); return res.end(JSON.stringify(o)); },
    send(b) {
      if (b == null) return res.end();
      if (typeof b === "object" && !(b instanceof Uint8Array) && !(b instanceof ArrayBuffer)) return res.json(b);
      if (!out.headers.has("Content-Type")) out.headers.set("Content-Type", "text/html; charset=utf-8");
      return res.end(b);
    },
    redirect(a, b) { const code = typeof a === "number" ? a : 307; out.status = code; out.headers.set("Location", typeof a === "number" ? b : a); return res.end(); }
  };
  try { await fn(req, res); }
  catch (e) { console.error(e && e.stack || e); if (!out.done) { out.status = 500; out.headers.set("Content-Type", "application/json; charset=utf-8"); out.chunks = [JSON.stringify({ ok: false, error: "Server error" })]; } }
  const parts = out.chunks.map(c => typeof c === "string" ? new TextEncoder().encode(c) : c instanceof ArrayBuffer ? new Uint8Array(c) : c);
  const len = parts.reduce((n, p) => n + p.length, 0), buf = new Uint8Array(len); let o = 0; for (const p of parts) { buf.set(p, o); o += p.length; }
  const nobody = out.status === 204 || out.status === 304 || request.method === "HEAD";
  return new Response(nobody ? null : buf, { status: out.status, headers: out.headers });
}

/* Vercel CDN jaisa: "s-maxage" wale GET jawab Cloudflare cache mein (sitemap / SEO pages baar baar Google Script se na bane) */
function sMaxAge(resp) { const m = /s-maxage=(\d+)/.exec(resp.headers.get("Cache-Control") || ""); return m && resp.status < 500 ? Number(m[1]) : 0; }

export default {
  async fetch(request, env, ctx) {
    const u = new URL(request.url), host = u.hostname.toLowerCase();
    let p; try { p = decodeURIComponent(u.pathname); } catch (e) { p = u.pathname; }

    for (const r of REDIRECTS) {   // pptstore.in → www.pptstore.in
      const ok = (r.has || []).every(h => h.type !== "host" || h.value.toLowerCase() === host), m = ok && r.re.exec(p);
      if (m) return Response.redirect(fill(r.destination, m.groups) + u.search, r.permanent ? 308 : 307);
    }
    if (PRIVATE.test(p) && !/^\/api\/[\w-]+\/?$/.test(p)) return html(OFF_PAGE.replace('content="noindex, nofollow"', 'content="noindex"'), 404);

    if (GATED.test(p)) {   // Website Off → har page 404
      if (!SITE.t) await siteRefresh(); else if (Date.now() - SITE.t > 20000) ctx.waitUntil(siteRefresh());
      if (!SITE.on) return html(OFF_PAGE, 404, { "X-Robots-Tag": "noindex, nofollow, noarchive" });
    }

    let resp, query = Object.fromEntries(u.searchParams), apiPath = null;
    for (const r of REWRITES) {
      const m = r.re.exec(p); if (!m) continue;
      const d = new URL(fill(r.destination, m.groups), "http://x");
      if (/^\/api\//.test(d.pathname)) { apiPath = d.pathname; query = { ...query, ...Object.fromEntries(d.searchParams) }; break; }
      if (!(await env.ASSETS.fetch(new Request(new URL(p, u), { method: "HEAD" }))).ok) { const a = new URL(d.pathname, u); resp = await env.ASSETS.fetch(new Request(a, request)); }
      break;
    }
    const api = /^\/api\/([\w-]+)\/?$/.exec(apiPath || p);
    if (api) {
      const fn = API[api[1]];
      if (!fn) return html(OFF_PAGE.replace('content="noindex, nofollow"', 'content="noindex"'), 404);
      const key = request.method === "GET" ? new Request(new URL("/__api/" + api[1] + "?" + new URLSearchParams(query), u).toString()) : null;
      if (key) { const c = await caches.default.match(key); if (c) return c; }
      resp = await runApi(fn, request, query, request.cf);
      const ttl = key && sMaxAge(resp);
      if (ttl) { const c = new Response(resp.clone().body, resp); c.headers.set("Cache-Control", "public, max-age=" + ttl); ctx.waitUntil(caches.default.put(key, c)); }
    } else if (!resp) {
      resp = await env.ASSETS.fetch(p === "/" ? new Request(new URL("/index.html", u), request) : request);
    }

    if (resp.status === 404 && !api) return html(OFF_PAGE.replace('content="noindex, nofollow"', 'content="noindex"'), 404);
    const extra = HEADERS.filter(h => h.re.test(p)).flatMap(h => h.headers);
    if (!extra.length) return resp;
    const out = new Response(resp.body, resp);
    for (const x of extra) out.headers.set(x.key, x.value);
    return out;
  }
};
