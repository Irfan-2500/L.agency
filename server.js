/* =====================================================================
   HOSTINGER (ya kisi bhi Node.js hosting) ke liye website server.
   Vercel jo kaam khud karta tha, wo sab yahan hai:
     • saari .html / images / CSS / JS files
     • vercel.json ke redirects (pptstore.in → www), rewrites (sitemap, SEO pages) aur headers
     • /api/*.js functions (payment, sitemap/SEO, AI PPT, visits, feed, site on/off)
     • middleware.js wala "Website Live / Off" switch
   Chalane ke liye:  npm start   (port: PORT env, warna 3000). Koi extra package nahi chahiye.
   Vercel par ye file use nahi hoti (.vercelignore), wahan purana tarika hi chalta hai.
   ===================================================================== */
const http = require("http");
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const { URL } = require("url");

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 3000;
const VJ = JSON.parse(fs.readFileSync(path.join(ROOT, "vercel.json"), "utf8"));

/* ---------- vercel.json ke patterns ("/ppt/:a", "/:path*", "/(papers|chapters).html") → RegExp ---------- */
function toRe(src) {
  let re = "", i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === ":") {
      const m = /^:(\w+)(\*)?/.exec(src.slice(i));
      re += m[2] ? `(?<${m[1]}>.*)` : `(?<${m[1]}>[^/]+)`; i += m[0].length; continue;
    }
    if (c === "(") { const j = src.indexOf(")", i); re += src.slice(i, j + 1); i = j + 1; continue; }
    re += /[.+?^${}|[\]\\]/.test(c) ? "\\" + c : c === "*" ? ".*" : c; i++;
  }
  return new RegExp("^" + re + "$");
}
const fill = (dest, g) => dest.replace(/:(\w+)\*?/g, (m, k) => (g && g[k] != null ? g[k] : ""));
const REDIRECTS = (VJ.redirects || []).map(r => ({ ...r, re: toRe(r.source) }));
const REWRITES = (VJ.rewrites || []).map(r => ({ ...r, re: toRe(r.source) }));
const HEADERS = (VJ.headers || []).map(r => ({ ...r, re: toRe(r.source) }));

/* ---------- /api functions (Vercel jaisa req.query, req.body, res.status().json()) ---------- */
const API = {};
for (const f of fs.readdirSync(path.join(ROOT, "api"))) {
  if (!f.endsWith(".js") || f.startsWith("_")) continue;
  try { API[f.slice(0, -3)] = require(path.join(ROOT, "api", f)); } catch (e) { console.error("api/" + f + " load nahi hua:", e.message); }
}
function helpers(res) {
  res.status = c => { res.statusCode = c; return res; };
  res.json = o => { if (!res.getHeader("Content-Type")) res.setHeader("Content-Type", "application/json; charset=utf-8"); res.end(JSON.stringify(o)); return res; };
  res.send = b => {
    if (b == null) return res.end();
    if (typeof b === "object" && !Buffer.isBuffer(b)) return res.json(b);
    if (!res.getHeader("Content-Type")) res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end(b); return res;
  };
  res.redirect = (a, b) => { const code = typeof a === "number" ? a : 307, to = typeof a === "number" ? b : a; res.statusCode = code; res.setHeader("Location", to); res.end(); return res; };
  return res;
}
function readBody(req, limit = 6 * 1024 * 1024) {
  return new Promise(ok => {
    if (req.method === "GET" || req.method === "HEAD") return ok(undefined);
    const parts = []; let n = 0;
    req.on("data", c => { n += c.length; if (n <= limit) parts.push(c); });
    req.on("end", () => {
      const raw = Buffer.concat(parts).toString("utf8"), ct = String(req.headers["content-type"] || "");
      if (!raw) return ok(undefined);
      if (/json/i.test(ct)) { try { return ok(JSON.parse(raw)); } catch (e) { return ok(raw); } }
      if (/x-www-form-urlencoded/i.test(ct)) return ok(Object.fromEntries(new URLSearchParams(raw)));
      ok(raw);
    });
    req.on("error", () => ok(undefined));
  });
}

/* Vercel CDN "s-maxage" se cache karta tha. Yahan chhota sa memory cache: sitemap / SEO pages / feed baar baar Google Script se na bane */
const CACHE = new Map();
function cacheTtl(res) {
  const m = /s-maxage=(\d+)/.exec(String(res.getHeader("Cache-Control") || ""));
  return m && res.statusCode < 500 ? Number(m[1]) * 1000 : 0;
}
async function runApi(name, req, res, query) {
  const fn = API[name]; if (typeof fn !== "function") return false;
  const key = req.method === "GET" ? name + "?" + new URLSearchParams(query).toString() : "";
  const hit = key && CACHE.get(key);
  if (hit && hit.until > Date.now()) { res.writeHead(hit.status, hit.headers); res.end(hit.body); return true; }
  req.query = query; req.body = await readBody(req);
  /* Visitor ka desh: Vercel ke headers nahi milte; Cloudflare laga ho to uska header use karo */
  if (!req.headers["x-vercel-ip-country"] && req.headers["cf-ipcountry"]) req.headers["x-vercel-ip-country"] = req.headers["cf-ipcountry"];
  helpers(res);
  if (key) {   // jawab pakad kar cache mein rakho
    const chunks = [], end = res.end.bind(res);
    res.end = (c, ...r) => {
      if (c) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(String(c)));
      const ttl = cacheTtl(res);
      if (ttl) { CACHE.set(key, { until: Date.now() + ttl, status: res.statusCode, headers: res.getHeaders(), body: Buffer.concat(chunks) }); if (CACHE.size > 3000) CACHE.delete(CACHE.keys().next().value); }
      return end(c, ...r);
    };
  }
  try { await fn(req, res); }
  catch (e) { console.error("api/" + name, e); if (!res.headersSent) res.status(500).json({ ok: false, error: "Server error" }); }
  if (!res.writableEnded) res.end();
  return true;
}

/* ---------- Website Live / Off (middleware.js jaisa). Google Script ki 'siteStatus', 20 sec yaad ---------- */
let SCRIPT = "";
try { SCRIPT = (/orderUrl:\s*"([^"]+)"/.exec(fs.readFileSync(path.join(ROOT, "config.js"), "utf8")) || [])[1] || ""; } catch (e) {}
let SITE = { on: true, t: 0 }, SITE_BUSY = null;
function siteRefresh() {
  if (!SITE_BUSY && SCRIPT) SITE_BUSY = (async () => {
    try {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 2500);
      const r = await fetch(SCRIPT, { method: "POST", signal: ctl.signal, headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ action: "siteStatus" }) });
      clearTimeout(t); const j = await r.json(); SITE = { on: !(j && j.ok && j.on === false), t: Date.now() };
    } catch (e) { SITE = { on: SITE.on, t: Date.now() }; }
    SITE_BUSY = null;
  })();
  return SITE_BUSY || Promise.resolve();
}
const GATED = /^\/((?!api\/|admin|team|js\/|uploads\/|config\.js|favicon|_vercel|.*\.(?:png|jpe?g|webp|avif|gif|svg|ico|css|js|mjs|json|xml|txt|webmanifest|pdf|pptx?|docx?|xlsx?|zip|mp3|mp4|webm|woff2?|ttf|otf|map)$).*)$/;
const OFF_PAGE = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="robots" content="noindex, nofollow"><meta name="viewport" content="width=device-width,initial-scale=1"><title>404 Not Found</title>
<style>body{font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:90vh;margin:0;color:#444}h1{font-size:22px;font-weight:600}</style></head>
<body><div><h1>404 · Not Found</h1><p>The requested URL was not found on this server.</p></div></body></html>`;

/* ---------- static files ---------- */
const TYPES = { html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", mjs: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", json: "application/json; charset=utf-8",
  xml: "application/xml; charset=utf-8", txt: "text/plain; charset=utf-8", svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", avif: "image/avif",
  gif: "image/gif", ico: "image/x-icon", pdf: "application/pdf", mp4: "video/mp4", webm: "video/webm", mp3: "audio/mpeg", woff: "font/woff", woff2: "font/woff2", ttf: "font/ttf",
  webmanifest: "application/manifest+json", zip: "application/zip", ppt: "application/vnd.ms-powerpoint", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation" };
/* Ye kabhi bahar nahi jaani chahiye (source code, settings, purani PHP files) */
const PRIVATE = /(^|\/)\.|^\/(api|google-script|includes|storage|node_modules|admin\/)(\/|$)|\.(php|gs|md|lock|log|ini|htaccess)$|^\/(server\.js|middleware\.js|package(-lock)?\.json|vercel\.json)$/i;
const ZIP = /^(text\/|application\/(javascript|json|xml|manifest)|image\/svg)/;

function sendFile(req, res, file, status = 200) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return notFound(req, res);
    const ext = path.extname(file).slice(1).toLowerCase(), type = TYPES[ext] || "application/octet-stream";
    const etag = `W/"${st.size.toString(16)}-${st.mtimeMs.toString(16)}"`;
    res.setHeader("Content-Type", type); res.setHeader("ETag", etag); res.setHeader("Last-Modified", st.mtime.toUTCString());
    if (!res.getHeader("Cache-Control")) res.setHeader("Cache-Control", ext === "html" ? "public, max-age=0, must-revalidate" : "public, max-age=3600");
    if (status === 200 && req.headers["if-none-match"] === etag) { res.statusCode = 304; return res.end(); }
    res.statusCode = status;
    if (req.method === "HEAD") { res.setHeader("Content-Length", st.size); return res.end(); }
    const gz = ZIP.test(type) && st.size > 1024 && /\bgzip\b/.test(String(req.headers["accept-encoding"] || ""));
    if (gz) { res.setHeader("Content-Encoding", "gzip"); res.setHeader("Vary", "Accept-Encoding"); fs.createReadStream(file).pipe(zlib.createGzip()).pipe(res); }
    else { res.setHeader("Content-Length", st.size); fs.createReadStream(file).pipe(res); }
  });
}
function notFound(req, res) {
  res.statusCode = 404; res.setHeader("Content-Type", "text/html; charset=utf-8"); res.setHeader("Cache-Control", "no-store");
  res.end(OFF_PAGE.replace('content="noindex, nofollow"', 'content="noindex"'));
}
function staticPath(p) {
  if (PRIVATE.test(p)) return null;
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT + path.sep) && f !== ROOT) return null;
  try { const st = fs.statSync(f); if (st.isDirectory()) { const idx = path.join(f, "index.html"); return fs.existsSync(idx) ? idx : null; } return st.isFile() ? f : null; }
  catch (e) { return null; }
}

/* ---------- har request ---------- */
http.createServer(async (req, res) => {
  try {
    const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim().toLowerCase().replace(/:\d+$/, "");
    const u = new URL(req.url, "http://" + (host || "localhost"));
    let p; try { p = decodeURIComponent(u.pathname); } catch (e) { p = u.pathname; }
    if (p.includes("\0")) return notFound(req, res);

    for (const r of REDIRECTS) {   // pptstore.in → www.pptstore.in
      const hasOk = (r.has || []).every(h => h.type !== "host" || h.value.toLowerCase() === host), m = hasOk && r.re.exec(p);
      if (m) { res.statusCode = r.permanent ? 308 : 307; res.setHeader("Location", fill(r.destination, m.groups) + u.search); return res.end(); }
    }
    for (const h of HEADERS) if (h.re.test(p)) for (const x of h.headers) res.setHeader(x.key, x.value);

    if (GATED.test(p)) {   // Website Off → har page 404
      if (!SITE.t) await siteRefresh(); else if (Date.now() - SITE.t > 20000) siteRefresh();
      if (!SITE.on) { res.statusCode = 404; res.setHeader("Content-Type", "text/html; charset=utf-8"); res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive"); res.setHeader("Cache-Control", "no-store"); return res.end(OFF_PAGE); }
    }

    let query = Object.fromEntries(u.searchParams);
    const direct = staticPath(p === "/" ? "/index.html" : p);
    if (!direct || p === "/") for (const r of REWRITES) {
      const m = r.re.exec(p); if (!m) continue;
      const d = new URL(fill(r.destination, m.groups), "http://x");
      p = d.pathname; query = { ...query, ...Object.fromEntries(d.searchParams) }; break;
    }
    const api = /^\/api\/([\w-]+)\/?$/.exec(p);
    if (api) { if (!(await runApi(api[1], req, res, query))) notFound(req, res); return; }
    const file = staticPath(p === "/" ? "/index.html" : p);
    if (!file) return notFound(req, res);
    if (req.method !== "GET" && req.method !== "HEAD") { res.statusCode = 405; return res.end(); }
    sendFile(req, res, file);
  } catch (e) { console.error(e); if (!res.headersSent) { res.statusCode = 500; res.end("Server error"); } }
}).listen(PORT, () => console.log("PPT Store server chal raha hai: port " + PORT));
