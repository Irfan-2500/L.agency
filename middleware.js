/* Website ON / OFF (admin panel → topbar ka "Website Live/Off" button).
   OFF hone par har public page "404 Not Found" deta hai + noindex, taaki Google us page ko hata de.
   Admin panel, team panel aur /api hamesha chalte rahte hain, taaki aap wapas ON kar sako.
   Status /api/site se aata hai (Vercel CDN par ~20 sec cache), Google Script fail ho to website ON hi rehti hai. */
/* Sirf pages par chalta hai: images, CSS, JS, PDF, PPT jaisi files (uploads/ aur extension wali files) par nahi.
   Pehle har image par bhi chalta tha, isliye Vercel Hobby ki CPU limit jaldi khatam ho jaati thi. */
export const config = { matcher: ["/((?!api/|admin|team|js/|uploads/|config\\.js|favicon|_vercel|.*\\.(?:png|jpe?g|webp|avif|gif|svg|ico|css|js|mjs|json|xml|txt|webmanifest|pdf|pptx?|docx?|xlsx?|zip|mp3|mp4|webm|woff2?|ttf|otf|map)$).*)"] };

const PAGE = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="robots" content="noindex, nofollow"><meta name="viewport" content="width=device-width,initial-scale=1"><title>404 Not Found</title>
<style>body{font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:90vh;margin:0;color:#444}h1{font-size:22px;font-weight:600}</style></head>
<body><div><h1>404 · Not Found</h1><p>The requested URL was not found on this server.</p></div></body></html>`;

let LAST = { on: true, t: 0 }, BUSY = null;   // status yaad rakho; purana ho to peeche se naya lao, page ko rukne mat do
function refresh(url) {
  if (!BUSY) BUSY = (async () => {
    try {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 2500);
      const r = await fetch(new URL("/api/site", url), { signal: ctl.signal });
      clearTimeout(t);
      const j = r.ok ? await r.json() : {};
      LAST = { on: j.on !== false, t: Date.now() };
    } catch (e) { LAST = { on: LAST.on, t: Date.now() }; }   // fail: jo pata tha wahi (shuru me ON)
    BUSY = null;
  })();
  return BUSY;
}
export default async function middleware(req, ctx) {
  if (!LAST.t) await refresh(req.url);                       // is server ki pehli request: ek baar poochh lo
  else if (Date.now() - LAST.t > 15000) { const p = refresh(req.url); if (ctx && ctx.waitUntil) ctx.waitUntil(p); }
  if (LAST.on) return;
  return new Response(PAGE, { status: 404, headers: { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex, nofollow, noarchive", "Cache-Control": "no-store" } });
}
