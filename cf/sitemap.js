/* sitemap.xml pehle se bana kar rakhta hai (Cloudflare free plan par Worker ko sirf 10ms CPU milta hai,
   15,000+ URL wali sitemap har baar banana us limit se bahar hai → "Worker exceeded resource limits").
   Ye file Google Script se data laakar wahi api/seo.js wala sitemap bana deti hai, aur Cloudflare use
   seedhi file ki tarah bhejta hai (CPU nahi lagta). Chalti hai: har deploy par (cf/build.js) aur roz
   GitHub Action se (.github/workflows/sitemap.yml). Data na mile to purani sitemap.xml nahi chhedti. */
const fs = require("fs"), path = require("path");
const OUT = path.join(__dirname, "..", "sitemap.xml");

module.exports = async function buildSitemap() {
  const seo = require("../api/seo.js");
  let status = 0, body = "";
  const res = { setHeader() {}, status(c) { status = c; return res; }, send(b) { body = String(b); return res; }, end() { return res; } };
  await seo({ query: { r: "sitemap" }, headers: {} }, res);
  const urls = (body.match(/<url>/g) || []).length;
  if (status !== 200 || urls < 200) { console.log("sitemap: data nahi mila (" + status + ", " + urls + " URLs), purani file rakhi"); return false; }
  const old = fs.existsSync(OUT) ? fs.readFileSync(OUT, "utf8") : "";
  if (old === body) { console.log("sitemap: koi badlav nahi (" + urls + " URLs)"); return false; }
  fs.writeFileSync(OUT, body);
  console.log("sitemap.xml ready: " + urls + " URLs, " + Math.round(body.length / 1024) + " KB");
  return true;
};

if (require.main === module) module.exports().catch(e => { console.log("sitemap error:", e.message); });
