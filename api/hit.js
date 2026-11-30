/* Visitor count: website ke har page se ek chhota "hit" yahan aata hai.
   Vercel batata hai visitor kis shehar/state se hai; phir ye Google Script (Visits sheet) ko bhej deta hai. */
const fs = require("fs");
const path = require("path");

let SCRIPT = "";
try {   // config.js wala hi Google Script link
  const src = fs.readFileSync(path.join(__dirname, "..", "config.js"), "utf8");
  SCRIPT = (/orderUrl:\s*"([^"]+)"/.exec(src) || [])[1] || "";
} catch (e) {}

const IN_STATES = { AN:"Andaman & Nicobar", AP:"Andhra Pradesh", AR:"Arunachal Pradesh", AS:"Assam", BR:"Bihar", CH:"Chandigarh", CT:"Chhattisgarh", CG:"Chhattisgarh",
  DN:"Dadra & Nagar Haveli", DD:"Daman & Diu", DL:"Delhi", GA:"Goa", GJ:"Gujarat", HR:"Haryana", HP:"Himachal Pradesh", JK:"Jammu & Kashmir", JH:"Jharkhand",
  KA:"Karnataka", KL:"Kerala", LA:"Ladakh", LD:"Lakshadweep", MP:"Madhya Pradesh", MH:"Maharashtra", MN:"Manipur", ML:"Meghalaya", MZ:"Mizoram", NL:"Nagaland",
  OR:"Odisha", OD:"Odisha", PY:"Puducherry", PB:"Punjab", RJ:"Rajasthan", SK:"Sikkim", TN:"Tamil Nadu", TG:"Telangana", TS:"Telangana", TR:"Tripura",
  UP:"Uttar Pradesh", UT:"Uttarakhand", UK:"Uttarakhand", WB:"West Bengal" };
const dec = v => { try { return decodeURIComponent(String(v || "")); } catch (e) { return String(v || ""); } };
function agent(ua){
  ua = String(ua || "");
  const device = /iPad|Tablet/i.test(ua) ? "Tablet" : /Mobi|Android|iPhone/i.test(ua) ? "Mobile" : "Computer";
  const browser = /Edg\//.test(ua) ? "Edge" : /SamsungBrowser/.test(ua) ? "Samsung" : /OPR\/|Opera/.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox"
    : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Other";
  const os = /Android/.test(ua) ? "Android" : /iPhone|iPad|iOS/.test(ua) ? "iPhone / iPad" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "Other";
  return { device, browser, os };
}
/* Phone ka naam: Android Chrome model bhejta hai (jaise SM-A525F) → "Samsung SM-A525F"; iPhone / PC ka model browser nahi batata */
const BRANDS = [[/^SM-|^Galaxy|samsung/i, "Samsung"], [/^RMX|realme/i, "Realme"], [/^CPH|^OPPO|^PB[A-Z]M|^PE[A-Z]M/i, "Oppo / OnePlus"], [/^V\d{4}|vivo|^I\d{4}/i, "Vivo / iQOO"],
  [/^M\d{4}[A-Z]|^\d{4,5}[A-Z0-9]{3,}|Redmi|POCO|^MI |Xiaomi/i, "Xiaomi / Redmi / POCO"], [/^Pixel/i, "Google"], [/^moto|^XT\d/i, "Motorola"], [/^Infinix|^X\d{3,4}[A-Z]?$/i, "Infinix"],
  [/^TECNO|^K[A-Z]\d/i, "Tecno"], [/^itel/i, "itel"], [/^ONEPLUS|^IN20|^LE21|^KB20|^NE22|^PHB/i, "OnePlus"], [/^Nokia|^TA-\d/i, "Nokia"], [/^A\d{3}$|^Nothing/i, "Nothing"], [/^LAVA|^LXX/i, "Lava"]];
function model(raw, ua){
  raw = String(raw || "").replace(/[^\w .()+-]/g, "").trim().slice(0, 40);
  ua = String(ua || "");
  if (raw) { const b = BRANDS.find(x => x[0].test(raw)); return b && raw.toLowerCase().indexOf(b[1].split(" ")[0].toLowerCase()) < 0 ? b[1] + " " + raw : raw; }
  if (/iPhone/.test(ua)) return "iPhone"; if (/iPad/.test(ua)) return "iPad";
  const a = /Android [\d.]+; ([^;)]+)\)/.exec(ua); if (a && a[1] !== "K" && !/Build|wv/.test(a[1])) return a[1].trim().slice(0, 40);
  if (/Android/.test(ua)) return /Mobi/.test(ua) ? "Android phone" : "Android tablet";
  if (/Windows/.test(ua)) return "Windows Laptop / PC"; if (/Macintosh/.test(ua)) return "Mac / MacBook"; if (/CrOS/.test(ua)) return "Chromebook"; if (/Linux/.test(ua)) return "Linux Laptop / PC";
  return "";
}
const ipOf = h => String(h["x-forwarded-for"] || h["x-real-ip"] || "").split(",")[0].trim().slice(0, 45);

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST" || !SCRIPT) return res.status(204).end();
  const ua = req.headers["user-agent"] || "";
  if (/bot|crawl|spider|preview|vercel|headless|lighthouse/i.test(ua)) return res.status(204).end();   // Google bot waghera gine nahi
  let b = req.body || {};
  if (typeof b === "string") { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  const h = req.headers;
  const body = { action: "visit", v: b.v, p: b.p, r: b.r, country: h["x-vercel-ip-country"] || "", state: (h["x-vercel-ip-country"] === "IN" && IN_STATES[h["x-vercel-ip-country-region"]]) || dec(h["x-vercel-ip-country-region"]),
    city: dec(h["x-vercel-ip-city"]), ...agent(ua), model: model(b.m, ua), ip: ipOf(h) };
  try { await fetch(SCRIPT, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body) }); } catch (e) {}
  res.status(204).end();
};
