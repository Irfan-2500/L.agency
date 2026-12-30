/* Cloudflare build: Worker ko jo files padhni hain (config.js, js/catnav.js) unko ek JS file mein daal deta hai.
   Cloudflare par "fs" nahi hota, isliye api/*.js (api/_read.js) cf/setup.js ke zariye yahi content padhte hain. */
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, ".."), FILES = ["config.js", "js/catnav.js"];
const out = {};
for (const f of FILES) out[f] = fs.readFileSync(path.join(ROOT, f), "utf8");
fs.writeFileSync(path.join(__dirname, "files.gen.js"), "export default " + JSON.stringify(out) + ";\n");
console.log("cf/files.gen.js ready:", FILES.join(", "));

/* sitemap.xml pehle se bana do (cf/sitemap.js) — fail ho to build nahi rukta, Worker wala sitemap chalega */
require("./sitemap.js")().catch(e => console.log("sitemap skipped:", e.message));
