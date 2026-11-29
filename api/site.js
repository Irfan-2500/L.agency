/* Website ON / OFF status (middleware.js isse padhta hai). Google Script ki 'siteStatus' setting, CDN par 20 sec cache. */
const fs = require("fs");
const path = require("path");
let SCRIPT = "";
try { SCRIPT = (/orderUrl:\s*"([^"]+)"/.exec(fs.readFileSync(path.join(__dirname, "..", "config.js"), "utf8")) || [])[1] || ""; } catch (e) {}

module.exports = async (req, res) => {
  let on = true, ok = false;
  try {
    const r = await fetch(SCRIPT, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ action: "siteStatus" }) });
    const j = await r.json(); if (j && j.ok) { on = j.on !== false; ok = true; }
  } catch (e) {}
  res.setHeader("Cache-Control", ok ? "public, max-age=0, s-maxage=20" : "no-store");
  res.setHeader("X-Robots-Tag", "noindex");
  res.status(200).json({ on });
};
