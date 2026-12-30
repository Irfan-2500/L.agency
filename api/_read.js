/* Project ki file padhna (config.js, js/catnav.js). Vercel / Node par disk se;
   Cloudflare Worker par cf/setup.js build ke waqt bandhi copy deta hai (wahan disk nahi hoti). */
const fs = require("fs");
const path = require("path");
module.exports = f => {
  const g = globalThis.__PPT_FILES;
  if (g && g[f] != null) return g[f];
  return fs.readFileSync(path.join(__dirname, "..", f), "utf8");
};
