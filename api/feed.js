/* Fast data: website ki public lists (PPTs, themes, slides ki photo) Google Script se laakar Vercel ke CDN par
   thodi der rakh leta hai. Pehle har visitor ko Google Script ka 2-5 second wait karna padta tha; ab zyada tar
   visitors ko ye list Vercel se turant milti hai. Admin mein badlav ~1 minute mein website par aa jaata hai.
   GET /api/feed?action=ppts | data | stateFiles | pvsGet&id=12   (sirf ye public actions, kuch aur nahi) */
const fs = require("fs");
const path = require("path");

let SCRIPT = "";
try {   // config.js wala hi Google Script link
  const src = fs.readFileSync(path.join(__dirname, "..", "config.js"), "utf8");
  SCRIPT = (/orderUrl:\s*"([^"]+)"/.exec(src) || [])[1] || "";
} catch (e) {}

const ALLOWED = new Set(["ppts", "data", "stateFiles", "pvsGet"]);

module.exports = async (req, res) => {
  const q = req.query || {}, action = String(q.action || ""), id = String(q.id || "").replace(/\D/g, "").slice(0, 12);
  if (req.method !== "GET" || !SCRIPT || !ALLOWED.has(action) || (action === "pvsGet" && !id)) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(400).json({ ok: false, error: "bad request" });
  }
  const url = SCRIPT + (SCRIPT.includes("?") ? "&" : "?") + "action=" + action + (action === "pvsGet" ? "&id=" + id : "");
  try {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 20000);
    const r = await fetch(url, { redirect: "follow", signal: ctl.signal });
    clearTimeout(t);
    const j = r.ok ? await r.json() : null;
    if (!j || !j.ok) throw new Error("script");
    /* CDN par 60 second taaza; uske baad bhi purani copy turant milti hai aur peeche se nayi aa jaati hai */
    res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=86400");
    return res.status(200).json(j);
  } catch (e) {
    res.setHeader("Cache-Control", "no-store");   // galti cache mat karo — browser seedha Google Script se le lega
    return res.status(502).json({ ok: false, error: "upstream" });
  }
};
