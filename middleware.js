/* Website ON / OFF (admin panel → topbar ka "Website Live/Off" button).
   OFF hone par har public page "404 Not Found" deta hai + noindex, taaki Google us page ko hata de.
   Admin panel, team panel aur /api hamesha chalte rahte hain, taaki aap wapas ON kar sako.
   Status /api/site se aata hai (Vercel CDN par ~20 sec cache), Google Script fail ho to website ON hi rehti hai. */
export const config = { matcher: ["/((?!api/|admin|team|js/|config\\.js|favicon|uploads/brand/|_vercel).*)"] };

const PAGE = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="robots" content="noindex, nofollow"><meta name="viewport" content="width=device-width,initial-scale=1"><title>404 Not Found</title>
<style>body{font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:90vh;margin:0;color:#444}h1{font-size:22px;font-weight:600}</style></head>
<body><div><h1>404 · Not Found</h1><p>The requested URL was not found on this server.</p></div></body></html>`;

let LAST = { on: true, t: 0 };   // isi server par 15 sec tak dobara poochhna nahi
export default async function middleware(req) {
  let on = LAST.on;
  if (Date.now() - LAST.t > 15000) try {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 2500);
    const r = await fetch(new URL("/api/site", req.url), { signal: ctl.signal });
    clearTimeout(t);
    if (r.ok) { const j = await r.json(); on = j.on !== false; }
    LAST = { on, t: Date.now() };
  } catch (e) { on = true; }
  if (on) return;
  return new Response(PAGE, { status: 404, headers: { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex, nofollow, noarchive", "Cache-Control": "no-store" } });
}
