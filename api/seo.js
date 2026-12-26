/* SEO pages (Google ke liye server par bane HTML pages).
   Google ko har file / board / category ka apna page chahiye jiska title us file ke naam par ho.
   Ye function Google Script se list padhta hai aur ye pages banata hai:
     /sitemap.xml                 saare pages ki list (har nayi upload apne aap jud jaati hai)
     /study-material              sab boards + categories ka hub page
     /board/<state>               jaise /board/up  ->  "UP Board Books, Syllabus, Previous Year Papers..."
     /board/<state>/<file>        state board ki ek file (class, medium, subject)
     /topic/<category>/<item>     jaise /topic/cbse/sample-papers
     /ppt/<id>-<title>            har Ready PPT / Notes / Category file ka apna page
   Data 1 ghante tak cache hota hai, isliye nayi file kuch der me dikhti hai. */
const fs = require("fs");
const path = require("path");

const SITE = "https://www.pptstore.in";
const read = f => { try { return fs.readFileSync(path.join(__dirname, "..", f), "utf8"); } catch (e) { return ""; } };
const SCRIPT = (/orderUrl:\s*"([^"]+)"/.exec(read("config.js")) || [])[1] || "";
const CATNAV = (() => { const m = /CATNAV_DEFAULT=(\[[\s\S]*?\]);\s*\n/.exec(read("js/catnav.js")); try { return m ? JSON.parse(m[1]) : []; } catch (e) { return []; } })();

const STATES = ["Bihar","UP","Andhra Pradesh","Chhattisgarh","West Bengal","Gujarat","Karnataka","Kerala","Madhya Pradesh","Haryana","Maharashtra","Punjab","Rajasthan","Tamilnadu","Jharkhand","Telangana","CISCE","NIOS","Odisha","Assam","Jammu & Kashmir"];
/* Log jo naam search karte hain */
const ALIAS = { "Bihar":"Bihar Board (BSEB)", "UP":"UP Board (UPMSP)", "Andhra Pradesh":"AP Board (BSEAP)", "Chhattisgarh":"CG Board (CGBSE)", "West Bengal":"WB Board (WBBSE / WBCHSE)",
  "Gujarat":"Gujarat Board (GSEB)", "Karnataka":"Karnataka Board (KSEAB)", "Kerala":"Kerala Board (SCERT)", "Madhya Pradesh":"MP Board (MPBSE)", "Haryana":"Haryana Board (HBSE)",
  "Maharashtra":"Maharashtra Board (MSBSHSE)", "Punjab":"Punjab Board (PSEB)", "Rajasthan":"Rajasthan Board (RBSE)", "Tamilnadu":"Tamil Nadu Board (TN Samacheer)",
  "Jharkhand":"Jharkhand Board (JAC)", "Telangana":"Telangana Board (TS BSE)", "CISCE":"CISCE (ICSE / ISC)", "NIOS":"NIOS", "Odisha":"Odisha Board (BSE / CHSE)",
  "Assam":"Assam Board (SEBA / AHSEC)", "Jammu & Kashmir":"JK Board (JKBOSE)" };
const STATIC = [["", "1.0"], ["cbse-date-sheet-2027.html", "0.9"], ["bihar-board-class-10-syllabus.html", "0.9"], ["bihar-board-class-12-syllabus.html", "0.9"], ["ready-ppts.html", "0.9"], ["study-material", "0.9"], ["state-books.html", "0.8"], ["order.html", "0.8"], ["educational-ppt.html", "0.8"], ["ready-made-ppt.html", "0.8"],
  ["ai-ppt.html", "0.8"], ["custom-ppt-design.html", "0.8"], ["student-ppt.html", "0.8"], ["study-notes-pdf.html", "0.8"], ["cbse-icse-state-board-ppt.html", "0.8"], ["lecture-recording-video-editing.html", "0.7"],
  ["about.html", "0.5"], ["service.html", "0.5"], ["contact.html", "0.4"], ["privacy.html", "0.2"], ["terms.html", "0.2"], ["refund.html", "0.2"], ["delivery.html", "0.2"]];

const slug = t => String(t || "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
const catKey = (c, i) => { const s = t => String(t || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); return ("#" + s(c) + "/" + s(i)).slice(0, 40); };   // js/catnav.js jaisa
const arr = v => Array.isArray(v) ? v : (v ? [v] : []);
const E = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clip = (s, n) => { s = String(s || "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : s; };
const qs = o => new URLSearchParams(Object.entries(o).filter(([, v]) => v != null && v !== "")).toString();
const CARD_MARK = "https://pptstore.in/#card-end";
const fit = (base, tail) => (base + tail).length <= 66 ? base + tail + " | PPT Store" : (base.length <= 66 ? base : clip(base, 66)) + " | PPT Store";
const isBook = p => arr(p.level).includes("Books");   /* admin ke "Books (sell)" wali kitabein (js/book-cats.js) */
const isNote = p => !isBook(p) && (p.cat === "notes" || arr(p.level).includes("Study Notes"));
const tagLv = l => l !== "Study Notes" && l !== "Other" && l !== "Books" && !/^bk:/.test(l);

/* Admin me file ke naam jaise "History_Class_12_12_Chapters" ya "Class10 Maths" aate hain; Google aur log "Class 10 Maths" search karte hain.
   Page par saaf naam dikhao, URL purane naam (t0) se hi bane taaki purane links na tootein. */
const tidy = t => String(t || "").replace(/_+/g, " ").replace(/\b(Class|कक्षा)(\d)/gi, "$1 $2").replace(/\s+/g, " ").trim();

/* ---------- data (Google Script), memory cache ---------- */
let memo = { t: 0 };
async function getJSON(action) {
  if (!SCRIPT) return null;
  try { const r = await fetch(SCRIPT + (SCRIPT.includes("?") ? "&" : "?") + "action=" + action, { redirect: "follow" }); return r.ok ? await r.json() : null; } catch (e) { return null; }
}
async function data() {
  if (memo.t > Date.now() - 10 * 60 * 1000) return memo;
  const [p, s, d] = await Promise.all([getJSON("ppts"), getJSON("stateFiles"), getJSON("data")]);
  let cats = CATNAV;
  try { const raw = d && d.settings && d.settings.catnav; const j = raw ? (typeof raw === "string" ? JSON.parse(raw) : raw) : null; if (j && Array.isArray(j.cats) && j.cats.length) cats = j.cats; } catch (e) {}
  const products = (p && p.ok && Array.isArray(p.products)) ? p.products.filter(x => x && x.id && x.title).map(x => ({ ...x, t0: x.t0 || x.title, title: tidy(x.title) })) : (memo.products || []);
  const files = (s && s.ok && s.files && typeof s.files === "object") ? s.files : (memo.files || {});
  memo = { t: Date.now(), products, files, cats: (cats || []).filter(c => c && c.n).map(c => ({ n: String(c.n), d: String(c.d || ""), it: arr(c.it).map(x => String(x).split(" | ")[0].trim()).filter(Boolean), k: c.k })) };
  return memo;
}

/* ---------- helpers for each kind of page ---------- */
const pptUrl = p => "/ppt/" + p.id + "-" + slug(p.t0 || p.title);
const sbParts = k => { const [st, t, c, m, sub, y] = String(k).split("|"); return { st, t, c, m, sub, y }; };
const sbTitle = (k) => { const x = sbParts(k); return [ALIAS[x.st] ? x.st + " Board" : x.st, "Class " + x.c, x.sub, x.t === "Previous Year Questions" ? "Previous Year Paper" : x.t, x.y, x.m ? x.m + " Medium" : ""].filter(Boolean).join(" "); };
const sbUrl = k => { const x = sbParts(k); return "/board/" + slug(x.st) + "/" + slug([x.t, "class", x.c, x.m, x.sub, x.y].filter(Boolean).join(" ")); };
const sbLink = (k, v) => {   // website ka asli page jahan file khulti hai
  const x = sbParts(k), base = { s: x.st, t: x.t, c: x.c, m: x.m, sub: x.sub };
  if (x.y || (v && v.sets)) return "/papers.html?" + qs({ s: x.st, c: x.c, m: x.m, sub: x.sub, y: x.y });
  if (v && v.chapters) return "/chapters.html?" + qs(base);
  const f = v && (v.pdf ? "PDF" : v.word ? "Word" : v.ppt ? "PPT" : "PDF");
  return "/view.html?" + qs({ ...base, f });
};
/* Saal-wise PYQ hub pages (Selfstudy jaisi "Class 10 Previous Year Question Papers" list):
     /board/bihar/class-10-previous-year-question-papers            saare subject, saare saal
     /board/bihar/class-10-science-previous-year-question-papers    ek subject, saare saal */
const PYQ = "Previous Year Questions";
const pyqHubUrl = (st, c, sub) => "/board/" + slug(st) + "/" + slug(["class", c, sub, "previous year question papers"].filter(Boolean).join(" "));
const pyqKeys = (D, st, c, sub) => Object.keys(D.files).filter(k => { const x = sbParts(k); return x.st === st && x.t === PYQ && String(x.c) === String(c) && (!sub || slug(x.sub) === slug(sub)); });
const byYear = (a, b) => (Number(sbParts(b).y) || 0) - (Number(sbParts(a).y) || 0);
const yrRange = keys => { const y = keys.map(k => Number(sbParts(k).y)).filter(Boolean); return y.length ? (Math.min(...y) === Math.max(...y) ? String(y[0]) : Math.min(...y) + "–" + Math.max(...y)) : ""; };
const faqLD = qa => ({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: qa.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) });
const faqHTML = qa => `<h2>FAQs</h2>${qa.map(([q, a]) => `<details><summary>${E(q)}</summary><p class="txt">${E(a)}</p></details>`).join("")}`;
const nSets = v => arr(v && v.sets).length;

/* Hindi search (कम competition): Hindi belt boards ke PYQ pages par Hindi heading + ek line.
   Log aisa search karte hain: "बिहार बोर्ड कक्षा 10 विज्ञान प्रश्न पत्र 2024 PDF" */
const HI_ST = { Bihar: "बिहार बोर्ड", UP: "यूपी बोर्ड", "Madhya Pradesh": "एमपी बोर्ड", Rajasthan: "राजस्थान बोर्ड", Jharkhand: "झारखंड बोर्ड", Chhattisgarh: "छत्तीसगढ़ बोर्ड", Haryana: "हरियाणा बोर्ड" };
const HI_LV = { Bihar: { 10: "मैट्रिक", 12: "इंटर" }, UP: { 10: "हाईस्कूल", 12: "इंटरमीडिएट" }, Jharkhand: { 10: "मैट्रिक", 12: "इंटर" } };
const HI_SUB = { science: "विज्ञान", maths: "गणित", mathematics: "गणित", "social-science": "सामाजिक विज्ञान", hindi: "हिंदी", english: "अंग्रेजी", sanskrit: "संस्कृत", urdu: "उर्दू",
  physics: "भौतिकी", chemistry: "रसायन विज्ञान", biology: "जीव विज्ञान", history: "इतिहास", geography: "भूगोल", economics: "अर्थशास्त्र", "political-science": "राजनीति विज्ञान",
  accountancy: "लेखाशास्त्र", "business-studies": "व्यवसाय अध्ययन", "home-science": "गृह विज्ञान", psychology: "मनोविज्ञान", sociology: "समाजशास्त्र", philosophy: "दर्शनशास्त्र",
  music: "संगीत", agriculture: "कृषि", computer: "कंप्यूटर", "computer-science": "कंप्यूटर विज्ञान", maithili: "मैथिली", bhojpuri: "भोजपुरी", arabic: "अरबी", persian: "फ़ारसी", bengali: "बांग्ला" };
const hiName = (st, c, sub) => { const s = HI_ST[st]; if (!s) return ""; const lv = HI_LV[st] && HI_LV[st][c];
  return `${s} कक्षा ${c}${lv ? " (" + lv + ")" : ""}${sub ? " " + (HI_SUB[slug(sub)] || sub) : ""}`; };

/* Menu item ki apni bani hui page ho to wahi khulti hai */
const LEVEL_ALIAS = { Bihar: { 10: "Matric", 12: "Inter" }, UP: { 10: "High School", 12: "Intermediate" }, Jharkhand: { 10: "Matric", 12: "Inter" } };
const BOARD_PAGES = { Bihar: [["/bihar-board-class-10-syllabus.html", "Class 10 Syllabus 2026-27"], ["/bihar-board-class-12-syllabus.html", "Class 12 Syllabus 2026-27"]] };
const ITEM_PAGE = { "/topic/cbse/cbse-exam-date-sheet-2027": "/cbse-date-sheet-2027.html" };
/* Admin → menu item me upload hui files (key "CBSE › CBSE Exam Date Sheet 2027|...") */
const itemFiles = (D, cat, item) => Object.keys(D.files).filter(k => sbParts(k).st === cat + " › " + item);
const itemCount = (D, cat, item) => productsFor(D, cat, item).length + itemFiles(D, cat, item).length;
const stateOf = s => STATES.find(x => slug(x) === s);
const productsFor = (D, cat, item) => { const k = catKey(cat, item); return D.products.filter(p => arr(p.board).includes(k)); };
const img = p => { const a = arr(p.previews).filter(u => /^https:\/\//.test(u) && u !== CARD_MARK); return a[0] || ""; };
const kindOf = p => isBook(p) ? "Book PDF" : isNote(p) ? "Notes PDF" : (p.type === "pdf" ? "PDF" : "PPT");

/* ---------- page shell ---------- */
function page({ url, title, desc, h1, sub, body, ld = [], image, noindex }) {
  const canon = SITE + url;
  const lds = ld.map(x => '<script type="application/ld+json">' + JSON.stringify(x).replace(/</g, "\\u003c") + "</script>").join("\n");
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${E(title)}</title>
<meta name="description" content="${E(desc)}">
<link rel="canonical" href="${E(canon)}">
<meta name="robots" content="${noindex ? "noindex, follow" : "index, follow, max-image-preview:large"}">
<meta name="theme-color" content="#07080c">
<meta property="og:type" content="website"><meta property="og:site_name" content="PPT Store"><meta property="og:locale" content="en_IN">
<meta property="og:title" content="${E(title)}"><meta property="og:description" content="${E(desc)}"><meta property="og:url" content="${E(canon)}">
<meta property="og:image" content="${E(image || SITE + "/uploads/brand/og-image.jpg")}"><meta name="twitter:card" content="summary_large_image">
${lds}
<link rel="icon" href="/favicon.ico" sizes="48x48"><link rel="icon" type="image/png" sizes="192x192" href="/uploads/brand/icon-192.png"><link rel="apple-touch-icon" href="/uploads/brand/apple-touch-icon.png">
<script>(function(){var m="system";try{m=localStorage.getItem("la_theme")||"system"}catch(e){}var l=m==="light"||(m==="system"&&matchMedia("(prefers-color-scheme: light)").matches);document.documentElement.classList.toggle("light",l);})();</script>
<style>
:root{--bg:#07080c;--card:#0f121b;--line:rgba(255,255,255,.12);--text:#f4f5fb;--muted:#9aa1b8;--accent:#c084fc;--grad:linear-gradient(90deg,#8b2cff,#06b6d4)}
html.light{--bg:#f7f7fb;--card:#fff;--line:rgba(0,0,0,.1);--text:#14151c;--muted:#5b6070;--accent:#7c3aed}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;background:var(--bg);color:var(--text);line-height:1.65;padding:0 16px}
a{color:var(--accent)}
.wrap{max-width:960px;margin:0 auto;padding:22px 0 56px}
.top{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:22px}
.top a{color:var(--text);text-decoration:none;display:inline-flex;align-items:center;gap:8px;font-weight:700}
.back{padding:8px 14px;border:1px solid var(--line);border-radius:10px;font-size:.88rem;background:var(--card);font-weight:500!important}
.crumb{font-size:.82rem;color:var(--muted);margin-bottom:10px}.crumb a{color:var(--muted)}
h1{font-size:clamp(1.5rem,4.5vw,2.2rem);line-height:1.2;margin-bottom:8px}
.sub{color:var(--muted);margin-bottom:16px}
h2{font-size:1.15rem;margin:28px 0 10px}
.btns{display:flex;flex-wrap:wrap;gap:10px;margin:16px 0}
.btn{display:inline-flex;align-items:center;justify-content:center;padding:11px 18px;border-radius:12px;font-weight:600;text-decoration:none;font-size:.95rem;border:1px solid var(--line);background:var(--card);color:var(--text)}
.btn.p{background:var(--grad);color:#fff;border:0}
.list{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:10px;list-style:none}
.list a{display:block;height:100%;padding:12px 14px;border:1px solid var(--line);border-radius:12px;background:var(--card);color:var(--text);text-decoration:none}
.list a:hover{border-color:var(--accent)}.list small{display:block;color:var(--muted);font-size:.8rem;margin-top:2px}
.chips{display:flex;flex-wrap:wrap;gap:8px}.chips a{padding:7px 12px;border:1px solid var(--line);border-radius:999px;background:var(--card);color:var(--text);text-decoration:none;font-size:.86rem}
.hero{display:grid;grid-template-columns:1fr;gap:18px}
.hero img{width:100%;max-width:520px;border-radius:14px;border:1px solid var(--line)}
.price{font-size:1.6rem;font-weight:800}.price s{font-size:1rem;color:var(--muted);font-weight:400;margin-left:8px}
.facts{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}.facts span{font-size:.8rem;padding:4px 10px;border-radius:999px;border:1px solid var(--line);color:var(--muted)}
p.txt{color:var(--muted);max-width:760px}
details{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px 16px;margin-top:10px}summary{cursor:pointer;font-weight:600}
table.yr{width:100%;border-collapse:collapse;font-size:.92rem}table.yr td,table.yr th{border:1px solid var(--line);padding:8px 10px;text-align:left;vertical-align:top}table.yr th{background:var(--card)}table.yr .chips a{padding:4px 10px;font-size:.82rem}
footer{margin-top:44px;padding-top:18px;border-top:1px solid var(--line);font-size:.88rem;display:flex;flex-wrap:wrap;gap:8px 16px}
@media(min-width:780px){.hero.two{grid-template-columns:1.1fr 1fr;align-items:start}}
@media(max-width:600px){.btn{flex:1 1 100%}}
</style>
</head>
<body>
<div class="wrap">
<div class="top"><a href="/"><img src="/uploads/brand/logo.webp" alt="PPT Store logo" width="50" height="22" style="height:22px;width:auto">PPT STORE</a><a class="back" href="/study-material">All Study Material</a></div>
${body}
<footer><a href="/">Home</a><a href="/ready-ppts.html">Ready PPTs</a><a href="/study-material">Study Material</a><a href="/state-books.html">State Boards</a><a href="/order.html">Custom PPT</a><a href="/contact.html">Contact</a></footer>
</div>
<script src="/js/track.js" defer></script>
<script src="/js/ads.js" defer></script>
</body>
</html>`;
}
const crumbs = (items) => '<nav class="crumb" aria-label="Breadcrumb">' + items.map(([n, u]) => u ? `<a href="${E(u)}">${E(n)}</a>` : E(n)).join(" › ") + "</nav>";
const crumbLD = (items) => ({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: items.map(([n, u], i) => ({ "@type": "ListItem", position: i + 1, name: n, item: SITE + (u || "") })) });
const pptList = ps => '<ul class="list">' + ps.map(p => `<li><a href="${E(pptUrl(p))}"><b>${E(p.title)}</b><small>${E([kindOf(p), arr(p.level).filter(tagLv)[0], p.subject, p.lang, p.price ? "₹" + p.price : ""].filter(Boolean).join(" · "))}</small></a></li>`).join("") + "</ul>";

/* ---------- Class + subject pages (asli kamai wale searches) ----------
     /class-10            "Class 10 PPT & Notes PDF – All Subjects"
     /class-10/maths      "Class 10 Maths PPT & Notes PDF – Hindi & English Medium"
   Har Ready PPT / Notes jiska level "Class N" hai, apne aap yahan aa jaata hai. */
const clsOf = p => { for (const l of arr(p.level)) { const m = /^class\s*(\d{1,2})\b/i.exec(String(l).trim()); if (m) return String(Number(m[1])); } return ""; };
const clsUrl = (c, sub) => "/class-" + c + (sub ? "/" + slug(sub) : "");
const forCls = (D, c, ss) => D.products.filter(p => clsOf(p) === String(Number(c)) && (!ss || slug(p.subject) === ss));
const subsOf = ps => { const m = new Map(); ps.forEach(p => { const k = slug(p.subject); if (k) { const e = m.get(k) || { n: p.subject, k, ps: [] }; e.ps.push(p); m.set(k, e); } }); return [...m.values()].sort((a, b) => b.ps.length - a.ps.length || a.n.localeCompare(b.n)); };
const kindsLabel = ps => { const pp = ps.some(p => !isNote(p) && !isBook(p)), nt = ps.some(isNote), bk = ps.some(isBook); return [pp ? "PPT" : "", nt ? "Notes PDF" : "", bk ? "Book PDF" : ""].filter(Boolean).join(" & ").replace("PPT & Notes PDF & Book PDF", "PPT, Notes & Book PDF"); };
const medLabel = ps => { const h = ps.some(p => /hindi|both/i.test(p.lang || "")), e = ps.some(p => /english|both/i.test(p.lang || "")); return h && e ? "Hindi & English Medium" : h ? "Hindi Medium" : e ? "English Medium" : ""; };
const allCls = D => [...new Set(D.products.map(clsOf).filter(Boolean))].sort((a, b) => b - a);

function classPage(D, c, ss) {
  const ps = forCls(D, c, ss);
  if (!ps.length) { if (ss || c < 1 || c > 12) return null;   /* home page Class 1–12 ke links ke liye: khaali class bhi khule, par Google me na jaaye */
    const others = allCls(D);
    return page({ url: clsUrl(c), title: `Class ${c} PPT & Notes | PPT Store`, desc: `Class ${c} PPT and notes are being added. Order a custom Class ${c} PPT in Hindi or English medium and get it in 1 hour.`, noindex: true,
      body: `${crumbs([["Home", "/"], [`Class ${c}`]])}<h1>Class ${E(c)} PPT &amp; Notes</h1><p class="txt">Class ${E(c)} files are being added. Need one now? <a href="/order.html">Order a custom PPT</a> and get it in 1 hour.</p>${others.length ? `<h2>Available classes</h2><div class="chips">${others.map(x => `<a href="${E(clsUrl(x))}">Class ${E(x)}</a>`).join("")}</div>` : ""}` }); }
  const sub = ss ? ps[0].subject : "", url = clsUrl(c, sub), kinds = kindsLabel(ps), med = medLabel(ps);
  const name = `Class ${c}${sub ? " " + sub : ""} ${kinds}`;
  const title = fit(name, sub ? (med ? " – " + med : " Download") : " – All Subjects" + (med ? ", " + med.replace(" Medium", "") : ""));
  const hiSub = sub && HI_SUB[ss] ? " " + HI_SUB[ss] : "";
  const desc = clip(`Ready-made, editable Class ${c}${sub ? " " + sub : ""} ${kinds.replace("Notes", "notes").replace("Book", "book")}${med ? ", " + med : ""}${sub ? "" : ", all subjects"}: ${ps.slice(0, 3).map(p => p.title).join(", ")}. CBSE, NCERT & State Board syllabus. Instant download.`, 158);
  const crumb = [["Home", "/"], [`Class ${c}`, sub ? clsUrl(c) : ""], ...(sub ? [[sub]] : [])];
  const pptsN = ps.filter(p => !isNote(p) && !isBook(p)), notes = ps.filter(isNote), books = ps.filter(isBook);
  const subs = subsOf(forCls(D, c)).filter(x => x.k !== ss);
  const otherCls = sub ? allCls(D).filter(x => x !== String(c) && forCls(D, x, ss).length) : allCls(D).filter(x => x !== String(c));
  const pyq = Object.keys(D.files).map(sbParts).filter(x => x.t === PYQ && String(x.c) === String(c) && stateOf(slug(x.st)) && (!ss || slug(x.sub) === ss));
  const pyqLinks = [...new Map(pyq.map(x => [x.st, x])).values()].slice(0, 8).map(x => [pyqHubUrl(x.st, c, ss ? x.sub : ""), `${ALIAS[x.st] ? x.st + " Board" : x.st} Class ${c}${ss ? " " + x.sub : ""} Previous Year Papers`]);
  const qa = [
    [`Where can I download Class ${c}${sub ? " " + sub : ""} ${kinds}?`, `All Class ${c}${sub ? " " + sub : ""} files are listed on this page. Open any file to see its preview slides or pages, pay by UPI and download it instantly.`],
    [`Are these PPTs editable?`, `Yes. PPTs are fully editable in PowerPoint, Google Slides and WPS Office, so you can change text, colours and add your school or coaching name.`],
    [`Is Hindi medium available?`, med === "Hindi & English Medium" ? `Yes, Class ${c}${sub ? " " + sub : ""} files are available in both Hindi medium and English medium.` : med ? `Files on this page are in ${med.toLowerCase()}. Need the other medium? Order a custom PPT and get it in 1 hour.` : `Order a custom PPT in Hindi or English medium and get it in 1 hour.`],
    [`Which syllabus do they follow?`, `They follow the NCERT / CBSE chapters, which most State Boards (Bihar, UP, MP, Rajasthan and others) also use for Class ${c}.`]
  ];
  const body = `${crumbs(crumb)}<h1>${E(name)}${med ? " (" + E(med) + ")" : ""}</h1>
<p class="sub">${ps.length} files · Chapter-wise · Editable · Instant download</p>
<p class="txt">Ready-made Class ${E(c)}${sub ? " " + E(sub) : ""} ${E(kinds)} for teachers and students${med ? ", in " + E(med.toLowerCase()) : ""}. Every file follows the NCERT / CBSE syllabus used by most State Boards, with clear diagrams, examples and practice questions. Open a file to see its preview before you buy.</p>
${hiSub || /hindi/i.test(med) ? `<p class="txt" lang="hi">कक्षा ${E(c)}${E(hiSub)} की रेडीमेड PPT और नोट्स PDF${/hindi/i.test(med) ? " हिंदी माध्यम में" : ""}। प्रीव्यू देखें और तुरंत डाउनलोड करें।</p>` : ""}
${pptsN.length ? `<h2>Class ${E(c)}${sub ? " " + E(sub) : ""} PPT</h2>${pptList(pptsN)}` : ""}
${notes.length ? `<h2>Class ${E(c)}${sub ? " " + E(sub) : ""} Notes PDF</h2>${pptList(notes)}` : ""}
${books.length ? `<h2>Class ${E(c)}${sub ? " " + E(sub) : ""} Books PDF</h2>${pptList(books)}` : ""}
<div class="btns"><a class="btn p" href="/ready-ppts.html">Open the store</a><a class="btn" href="/order.html">Custom PPT in 1 hour</a></div>
${subs.length ? `<h2>Other Class ${E(c)} subjects</h2><div class="chips">${subs.map(x => `<a href="${E(clsUrl(c, x.n))}">Class ${E(c)} ${E(x.n)}</a>`).join("")}</div>` : ""}
${otherCls.length ? `<h2>${sub ? E(sub) + " – other classes" : "Other classes"}</h2><div class="chips">${otherCls.map(x => `<a href="${E(clsUrl(x, sub))}">Class ${E(x)}${sub ? " " + E(sub) : ""}</a>`).join("")}</div>` : ""}
${pyqLinks.length ? `<h2>Previous year question papers</h2><div class="chips">${pyqLinks.map(([u, n]) => `<a href="${E(u)}">${E(n)}</a>`).join("")}</div>` : ""}
${faqHTML(qa)}`;
  const list = { "@context": "https://schema.org", "@type": "ItemList", name, itemListElement: ps.slice(0, 100).map((p, i) => ({ "@type": "ListItem", position: i + 1, url: SITE + pptUrl(p), name: p.title })) };
  return page({ url, title, desc, body, ld: [crumbLD(crumb.map(([n, u]) => [n, u || url])), list, faqLD(qa)], image: img(ps.find(img) || {}) || undefined });
}

/* ---------- pages ---------- */
function pptPage(D, id) {
  const p = D.products.find(x => String(x.id) === String(id));
  if (!p) return null;
  const lv = arr(p.level).filter(tagLv), kind = kindOf(p);
  const boards = arr(p.board).filter(b => b && b[0] !== "#");
  const tags = arr(p.board).filter(b => b && b[0] === "#");
  const topics = []; D.cats.forEach(c => c.it.forEach(it => { if (tags.includes(catKey(c.n, it))) topics.push([c.n, it]); }));
  const title = fit(`${p.title}${lv.length && !p.title.includes(lv[0]) ? " – " + lv[0] : ""}${p.subject && !p.title.includes(p.subject) ? " " + p.subject : ""}`, ` ${kind} Download`);
  const desc = clip(`${p.title}: ${p.desc || ""} ${[lv.join(", "), p.subject, boards.join(", "), p.lang ? p.lang + " medium" : ""].filter(Boolean).join(" · ")}. Editable ${kind}${p.slides ? ", " + p.slides + (isNote(p) || isBook(p) ? " pages" : " slides") : ""}, instant download.`, 158);
  const open = (isBook(p) ? "/ready-ppts.html?type=books&" : isNote(p) ? "/ready-ppts.html?type=notes&" : "/ready-ppts.html?") + qs({ q: p.t0 || p.title });
  const im = img(p), url = pptUrl(p);
  const pc = clsOf(p), ps = pc && slug(p.subject) ? p.subject : "";
  const crumb = pc ? [["Home", "/"], [`Class ${pc}`, clsUrl(pc)], ...(ps ? [[`Class ${pc} ${ps}`, clsUrl(pc, ps)]] : []), [p.title]]
    : [["Home", "/"], [isBook(p) ? "Books" : isNote(p) ? "Study Notes" : "Ready PPTs", isBook(p) ? "/ready-ppts.html?type=books" : isNote(p) ? "/ready-ppts.html?type=notes" : "/ready-ppts.html"], [p.title]];
  const related = D.products.filter(x => x.id !== p.id && (x.subject === p.subject || arr(x.level).some(l => lv.includes(l)))).slice(0, 8);
  const body = `${crumbs(crumb)}
<div class="hero${im ? " two" : ""}"><div>
<h1>${E(p.title)}</h1>
<div class="facts">${[kind, ...lv, p.subject, ...boards, p.lang && p.lang !== "Both" ? p.lang + " Medium" : p.lang === "Both" ? "Hindi + English" : "", p.slides ? p.slides + (isNote(p) || isBook(p) ? " pages" : " slides") : ""].filter(Boolean).map(t => `<span>${E(t)}</span>`).join("")}</div>
${p.price ? `<p class="price">₹${E(p.price)}${p.mrp > p.price ? `<s>₹${E(p.mrp)}</s>` : ""}</p>` : ""}
<p class="txt">${E(p.desc || p.title)}</p>
<div class="btns"><a class="btn p" href="${E(open)}">Preview &amp; Buy</a><a class="btn" href="/order.html">Need a custom version?</a></div>
${pc ? `<p class="txt">More: <a href="${E(clsUrl(pc, ps))}">all Class ${E(pc)}${ps ? " " + E(ps) : ""} PPT &amp; notes</a></p>` : ""}
</div>${im ? `<img src="${E(im)}" alt="${E(p.title)} preview" loading="lazy">` : ""}</div>
${topics.length ? `<h2>Listed in</h2><div class="chips">${topics.map(([c, it]) => `<a href="/topic/${slug(c)}/${slug(it)}">${E(c + " · " + it)}</a>`).join("")}</div>` : ""}
${related.length ? `<h2>Related study material</h2>${pptList(related)}` : ""}`;
  const ld = [crumbLD(crumb.map(([n, u]) => [n, u || url])), {
    "@context": "https://schema.org", "@type": "Product", name: p.title, description: clip(p.desc || p.title, 300), sku: String(p.id),
    category: [kind, ...lv, p.subject].filter(Boolean).join(", "), brand: { "@type": "Brand", name: "PPT Store" }, ...(im ? { image: im } : {}),
    offers: { "@type": "Offer", price: String(p.price || 0), priceCurrency: "INR", availability: "https://schema.org/InStock", url: SITE + url, itemCondition: "https://schema.org/NewCondition",
      seller: { "@type": "Organization", name: "PPT Store", url: SITE },
      hasMerchantReturnPolicy: { "@type": "MerchantReturnPolicy", applicableCountry: "IN", returnPolicyCategory: "https://schema.org/MerchantReturnNotPermitted", merchantReturnLink: SITE + "/refund.html" },
      shippingDetails: { "@type": "OfferShippingDetails", shippingRate: { "@type": "MonetaryAmount", value: "0", currency: "INR" }, shippingDestination: { "@type": "DefinedRegion", addressCountry: "IN" },
        deliveryTime: { "@type": "ShippingDeliveryTime", handlingTime: { "@type": "QuantitativeValue", minValue: 0, maxValue: 0, unitCode: "DAY" }, transitTime: { "@type": "QuantitativeValue", minValue: 0, maxValue: 0, unitCode: "DAY" } } } } }];
  /* Share link (?s=1): WhatsApp / Telegram ko upar ke og:image (chapter ki slide) milti hai; insaan seedha store mein isi PPT ka preview dekhe */
  const go = (isBook(p) ? "/ready-ppts.html?type=books&" : isNote(p) ? "/ready-ppts.html?type=notes&" : "/ready-ppts.html?") + qs({ id: p.id });
  return page({ url, title, desc, body: body + `<script>if(/[?&]s=1\\b/.test(location.search))location.replace(${JSON.stringify(go)})</script>`, ld, image: im });
}

function topicPage(D, cs, is) {
  const c = D.cats.find(x => slug(x.n) === cs); if (!c) return null;
  const item = c.it.find(x => slug(x) === is); if (!item) return null;
  const url = `/topic/${cs}/${is}`;
  if (ITEM_PAGE[url]) return { redirect: ITEM_PAGE[url] };
  const ps = productsFor(D, c.n, item), fk = itemFiles(D, c.n, item), n = ps.length + fk.length;
  const name = item.toLowerCase().includes(c.n.toLowerCase()) ? item : `${c.n} ${item}`;
  const title = fit(name, fk.length && !ps.length ? " – PDF Download" : " – PDF, Notes & PPT Download");
  const desc = clip(`${name}: ${n ? n + " files – " + ps.slice(0, 3).map(p => p.title).join(", ") + ". " : ""}Download PDF, notes and PPT for ${c.n} preparation, in Hindi & English. ${c.d}`, 158);
  const crumb = [["Home", "/"], ["Study Material", "/study-material"], [c.n, `/topic/${cs}`], [item]];
  const body = `${crumbs(crumb)}<h1>${E(name)}</h1><p class="sub">${E(c.d || "Study material")} · PDF, Notes &amp; PPT</p>
${fk.length ? `<div class="btns"><a class="btn p" href="/state-board.html?${E(qs({ s: c.n + " › " + item }))}">View ${E(name)} PDF</a></div>` : ""}
${ps.length ? pptList(ps) : fk.length ? "" : `<p class="txt">Files for ${E(name)} are being added. Need it now? <a href="/order.html">Request a custom PPT</a> or message us on WhatsApp.</p>`}
<div class="btns"><a class="btn p" href="/ready-ppts.html?${E(qs({ m: catKey(c.n, item), t: item }))}">Open in store</a></div>
<h2>More in ${E(c.n)}</h2><div class="chips">${c.it.filter(x => x !== item).map(x => `<a href="/topic/${cs}/${slug(x)}">${E(x)}</a>`).join("")}</div>`;
  return page({ url, title, desc, body, ld: [crumbLD(crumb.map(([n, u]) => [n, u || url]))], noindex: !n });
}

function catPage(D, cs) {
  const c = D.cats.find(x => slug(x.n) === cs); if (!c) return null;
  if (c.k === "states") return { redirect: "/study-material#boards" };
  const url = `/topic/${cs}`, n = D.products.filter(p => c.it.some(it => arr(p.board).includes(catKey(c.n, it)))).length + c.it.reduce((a, it) => a + itemFiles(D, c.n, it).length, 0);
  const title = fit(`${c.n} Study Material`, " – Notes, PYQ, PDF & PPT");
  const desc = clip(`${c.n} study material: ${c.it.slice(0, 8).join(", ")}. PDF, notes and PPT in Hindi & English.`, 158);
  const crumb = [["Home", "/"], ["Study Material", "/study-material"], [c.n]];
  const body = `${crumbs(crumb)}<h1>${E(c.n)} Study Material</h1><p class="sub">${E(c.d)}${n ? " · " + n + " files" : ""}</p>
<ul class="list">${c.it.map(it => { const k = itemCount(D, c.n, it), h = ITEM_PAGE[`/topic/${cs}/${slug(it)}`] || `/topic/${cs}/${slug(it)}`; return `<li><a href="${E(h)}"><b>${E(it)}</b><small>${k ? k + " files" : "Coming soon"}</small></a></li>`; }).join("")}</ul>`;
  return page({ url, title, desc, body, ld: [crumbLD(crumb.map(([n, u]) => [n, u || url]))], noindex: !n });
}

function boardPage(D, ss) {
  const st = stateOf(ss); if (!st) return null;
  const keys = Object.keys(D.files).filter(k => sbParts(k).st === st).sort();
  const nm = ALIAS[st] || st + " Board", url = `/board/${ss}`;
  const types = [...new Set(keys.map(k => sbParts(k).t))];
  const pyqCls = [...new Set(keys.filter(k => sbParts(k).t === PYQ).map(k => String(sbParts(k).c)))].sort((a, b) => b - a);
  const title = fit(`${nm} Books, Syllabus, PYQ & Notes`, " – Free PDF");
  const desc = clip(`${nm} study material: syllabus, books & answers, previous year question papers (PYQ), model papers, practice questions and chapter-wise notes for Class 1 to 12, Hindi & English medium. PDF, Word & PPT.`, 158);
  const crumb = [["Home", "/"], ["State Boards", "/state-books.html"], [nm]];
  const groups = types.map(t => `<h2>${E(st)} Board ${E(t)}</h2><ul class="list">${keys.filter(k => sbParts(k).t === t).map(k => { const x = sbParts(k); return `<li><a href="${E(sbUrl(k))}"><b>${E(["Class " + x.c, x.sub, x.y].filter(Boolean).join(" · "))}</b><small>${E([x.m && x.m + " Medium", t].filter(Boolean).join(" · "))}</small></a></li>`; }).join("")}</ul>`).join("");
  const body = `${crumbs(crumb)}<h1>${E(nm)} — Books, Syllabus, PYQ &amp; Notes</h1>
<p class="sub">Class 1 to 12 · Hindi &amp; English medium · PDF, Word &amp; PPT</p>
<div class="btns"><a class="btn p" href="/state-board.html?${E(qs({ s: st }))}">Open ${E(st)} Board section</a>${BOARD_PAGES[st] ? BOARD_PAGES[st].map(([u, n]) => `<a class="btn" href="${E(u)}">${E(n)}</a>`).join("") : ""}</div>
${pyqCls.length ? `<h2>Previous Year Question Papers (year-wise)</h2><div class="chips">${pyqCls.map(c => `<a href="${E(pyqHubUrl(st, c))}">${E((ALIAS[st] ? st + " Board" : st) + " Class " + c + " Previous Year Papers")}</a>`).join("")}</div>` : ""}
${groups || `<p class="txt">${E(nm)} files are being added. <a href="/order.html">Request a PPT</a> for any chapter.</p>`}
<h2>Other boards</h2><div class="chips">${STATES.filter(x => x !== st).map(x => `<a href="/board/${slug(x)}">${E(ALIAS[x] || x)}</a>`).join("")}</div>`;
  return page({ url, title, desc, body, ld: [crumbLD(crumb.map(([n, u]) => [n, u || url]))], noindex: !keys.length });
}

function boardFilePage(D, ss, fs) {
  const st = stateOf(ss); if (!st) return null;
  const mh = /^class-(\d+)(?:-(.+))?-previous-year-question-papers$/.exec(fs);
  if (mh) return pyqHubPage(D, st, ss, mh[1], mh[2]);
  const k = Object.keys(D.files).find(x => sbParts(x).st === st && sbUrl(x) === `/board/${ss}/${fs}`); if (!k) return null;
  const x = sbParts(k), v = D.files[k] || {}, nm = ALIAS[st] || st + " Board", url = sbUrl(k), t = sbTitle(k);
  const fmts = ["pdf", "word", "ppt"].filter(f => v[f]).map(f => f === "pdf" ? "PDF" : f === "word" ? "Word" : "PPT");
  const chapters = arr(v.chapters).map(c => c && c.name).filter(Boolean);
  const isPYQ = x.t === PYQ, lvl = LEVEL_ALIAS[st] && LEVEL_ALIAS[st][x.c];   // Bihar: Matric / Inter
  const stN = ALIAS[st] ? st + " Board" : st, enM = /english/i.test(x.m || "") ? " English Medium" : "", med = x.m ? x.m + " Medium" : "Hindi & English Medium";
  const sets = nSets(v), cls = lvl ? `Class ${x.c} (${lvl})` : `Class ${x.c}`;
  /* log aise hi search karte hain: "bihar board class 10 science question paper 2024 pdf" */
  const h1 = isPYQ ? `${stN} Class ${x.c} ${x.sub} Question Paper ${x.y || ""} PDF`.replace(/\s+/g, " ").trim() + (x.m ? ` (${x.m} Medium)` : "") : t + " PDF";
  const title = isPYQ ? fit(`${stN} Class ${x.c} ${x.sub} Question Paper ${x.y || ""}`.trim() + enM, ` PDF${lvl ? " (" + lvl + " PYQ)" : " (PYQ)"}`)
    : fit(t, ` – ${fmts.length ? fmts.join(", ") : "PDF"} Free Download`);
  const desc = isPYQ
    ? clip(`Free download ${nm} ${cls} ${x.sub} question paper ${x.y || ""} PDF, ${x.m || "Hindi & English"} medium${sets ? ", " + sets + " sets" : ""}. Real board exam paper (PYQ) to practise exam pattern and important questions.`, 158)
    : clip(`${nm} Class ${x.c} ${x.sub} ${x.t}${x.y ? " " + x.y : ""} PDF (${x.m || "Hindi & English"} medium). ${chapters.length ? chapters.length + " chapters: " + chapters.slice(0, 4).join(", ") + ". " : ""}${sets ? sets + " sets. " : ""}View and download free.`, 158);
  const hub = isPYQ ? pyqHubUrl(st, x.c) : "", subHub = isPYQ ? pyqHubUrl(st, x.c, x.sub) : "";
  const crumb = isPYQ ? [["Home", "/"], [nm, `/board/${ss}`], [`Class ${x.c} Previous Year Papers`, hub], [`${x.sub} ${x.y || ""}`.trim()]] : [["Home", "/"], [nm, `/board/${ss}`], [t]];
  /* andar ke links: pehle isi subject ke baaki saal, phir isi saal ke baaki subject */
  const sameSub = isPYQ ? pyqKeys(D, st, x.c, x.sub).filter(o => o !== k && sbParts(o).m === x.m).sort(byYear) : [];
  const sameYr = isPYQ ? pyqKeys(D, st, x.c).filter(o => o !== k && sbParts(o).y === x.y && sbParts(o).m === x.m && slug(sbParts(o).sub) !== slug(x.sub)) : [];
  const sibs = isPYQ ? [] : Object.keys(D.files).filter(o => o !== k && sbParts(o).st === st && sbParts(o).c === x.c).slice(0, 12);
  const qa = isPYQ ? [
    [`How can I download ${stN} Class ${x.c} ${x.sub} question paper ${x.y || ""} PDF?`, `Click "Open & Download" on this page. The ${x.sub} paper opens on PPT Store and you can view or download the PDF free, without signing up.`],
    [`Is this the real ${stN} ${lvl || "Class " + x.c} ${x.sub} paper of ${x.y || "the board exam"}?`, `Yes, it is the original ${nm} ${cls} ${x.sub} board exam question paper${x.y ? " of " + x.y : ""}${sets ? ", with " + sets + " sets" : ""}, in ${med.toLowerCase()}.`],
    [`Why should I solve ${stN} Class ${x.c} previous year papers?`, `Previous year papers show the exam pattern, the type of objective and subjective questions, marks per section and the topics that are asked again and again. Solve at least the last 5 years before the exam.`],
    [`Where can I find other years and subjects?`, `See all ${nm} Class ${x.c} previous year question papers, subject-wise and year-wise, on the PPT Store Class ${x.c} papers page.`]
  ] : [
    [`How can I download ${t} PDF?`, `Click "Open & Download" on this page. It opens on PPT Store, where you can view and download it free.`],
    [`Is it available in Hindi medium?`, x.m ? `This file is in ${x.m} medium. Other mediums, if available, are listed on the ${nm} page.` : `Files are available in Hindi and English medium where the board provides them.`]
  ];
  const yrChips = ks => `<div class="chips">${ks.map(o => { const y = sbParts(o); return `<a href="${E(sbUrl(o))}">${E(stN + " Class " + y.c + " " + y.sub + " " + (y.y || ""))}</a>`; }).join("")}</div>`;
  const body = `${crumbs(crumb)}<h1>${E(h1)}</h1>
<div class="facts">${[nm, cls, x.sub, isPYQ ? "Previous Year Paper (PYQ)" : x.t, x.y, med, sets ? sets + " sets" : "", ...fmts, "Free"].filter(Boolean).map(s => `<span>${E(s)}</span>`).join("")}</div>
<div class="btns"><a class="btn p" href="${E(sbLink(k, v))}">Open &amp; Download PDF</a>${isPYQ ? `<a class="btn" href="${E(subHub)}">All ${E(x.sub)} papers (year-wise)</a>` : `<a class="btn" href="/board/${ss}">All ${E(nm)} files</a>`}</div>
${isPYQ ? `<p class="txt">Download the ${E(nm)} ${E(cls)} ${E(x.sub)} question paper ${E(x.y || "")} in PDF, ${E(med.toLowerCase())}. This is the real board exam paper${sets ? " with " + sets + " sets" : ""}, free to view and download on PPT Store. Practise it like a mock test: set a timer for the full exam time, attempt the objective (MCQ) section first, then the short and long answer questions, and check which chapters carry the most marks.</p>
<p class="txt">Solving previous year papers helps you understand the exam pattern, important questions and marks distribution. Try to solve papers from at least the last 5 years.</p>${hiName(st, x.c) ? `
<h2 lang="hi">${E(hiName(st, x.c, x.sub))} प्रश्न पत्र ${E(x.y || "")} PDF</h2>
<p class="txt" lang="hi">${E(hiName(st, x.c, x.sub))} का ${E(x.y ? x.y + " का " : "")}असली बोर्ड परीक्षा प्रश्न पत्र (PYQ) PDF में मुफ्त डाउनलोड करें${x.m ? " (" + E(/hindi/i.test(x.m) ? "हिंदी" : /english/i.test(x.m) ? "अंग्रेजी" : x.m) + " माध्यम)" : ""}। परीक्षा से पहले कम से कम पिछले 5 साल के प्रश्न पत्र हल करें।</p>` : ""}`
  : `<p class="txt">${E(nm)} Class ${E(x.c)} ${E(x.sub)} ${E(x.t)}${x.y ? " " + E(x.y) : ""}${x.m ? " in " + E(x.m) + " medium" : ""}. View and download it free on PPT Store${fmts.length ? " in " + E(fmts.join(", ")) : ""}.</p>`}
${chapters.length ? `<h2>Chapters</h2><ol style="padding-left:20px;color:var(--muted)">${chapters.map(c => `<li>${E(c)}</li>`).join("")}</ol>` : ""}
${sameSub.length ? `<h2>${E(stN)} Class ${E(x.c)} ${E(x.sub)} question papers – other years</h2>${yrChips(sameSub)}` : ""}
${sameYr.length ? `<h2>${E(stN)} Class ${E(x.c)} question papers ${E(x.y || "")} – other subjects</h2>${yrChips(sameYr)}` : ""}
${isPYQ ? `<div class="btns"><a class="btn" href="${E(hub)}">All ${E(stN)} Class ${E(x.c)} previous year papers</a></div>` : ""}
${sibs.length ? `<h2>More ${E(st)} Board Class ${E(x.c)}</h2><ul class="list">${sibs.map(o => { const y = sbParts(o); return `<li><a href="${E(sbUrl(o))}"><b>${E([y.sub, y.t, y.y].filter(Boolean).join(" · "))}</b><small>${E(y.m ? y.m + " Medium" : "")}</small></a></li>`; }).join("")}</ul>` : ""}
${faqHTML(qa)}`;
  return page({ url, title, desc, body, ld: [crumbLD(crumb.map(([n, u]) => [n, u || url])), { "@context": "https://schema.org", "@type": "LearningResource", name: h1, url: SITE + url, description: desc, educationalLevel: "Class " + x.c, inLanguage: /hindi/i.test(x.m) ? "hi" : "en", learningResourceType: isPYQ ? "Previous year question paper" : x.t, about: x.sub, isAccessibleForFree: true, ...(x.y ? { dateCreated: String(x.y) } : {}), educationalAlignment: { "@type": "AlignmentObject", alignmentType: "educationalLevel", educationalFramework: nm, targetName: "Class " + x.c }, provider: { "@type": "Organization", name: "PPT Store", url: SITE } }, faqLD(qa)] });
}

/* /board/<state>/class-10[-<subject>]-previous-year-question-papers : saal-wise sab papers ek jagah */
function pyqHubPage(D, st, ss, c, subSlug) {
  const all = pyqKeys(D, st, c);
  const keys = subSlug ? all.filter(k => slug(sbParts(k).sub) === subSlug) : all;
  if (!keys.length) return null;
  const sub = subSlug ? sbParts(keys[0]).sub : "", nm = ALIAS[st] || st + " Board", stN = ALIAS[st] ? st + " Board" : st;
  const lvl = LEVEL_ALIAS[st] && LEVEL_ALIAS[st][c], url = pyqHubUrl(st, c, sub), range = yrRange(keys);
  const name = `${stN} Class ${c}${sub ? " " + sub : ""} Previous Year Question Papers`;
  const title = (name + " PDF " + range).length <= 66 ? fit(name, ` PDF${range ? " " + range : ""}`) : fit(name, " PDF");
  const subs = [...new Set(keys.map(k => sbParts(k).sub))].sort();
  const desc = clip(`Free download ${nm} Class ${c}${lvl ? " (" + lvl + ")" : ""}${sub ? " " + sub : ""} previous year question papers PDF${range ? " " + range : ""}, year-wise${sub ? "" : " for " + subs.slice(0, 6).join(", ")}. Real board papers in Hindi & English medium.`, 158);
  const crumb = [["Home", "/"], [nm, `/board/${ss}`], [`Class ${c} Previous Year Papers`, sub ? pyqHubUrl(st, c) : ""], ...(sub ? [[sub]] : [])];
  const meds = [...new Set(keys.map(k => sbParts(k).m || ""))];
  const rows = subs.map(s => { const ks = keys.filter(k => sbParts(k).sub === s).sort(byYear);
    return `<tr><th>${sub ? E(s) : `<a href="${E(pyqHubUrl(st, c, s))}">${E(s)}</a>`}</th><td><div class="chips">${ks.map(k => { const y = sbParts(k); return `<a href="${E(sbUrl(k))}">${E((y.y || "Paper") + (meds.length > 1 && y.m ? " · " + y.m : ""))}</a>`; }).join("")}</div></td></tr>`; }).join("");
  const otherSubs = sub ? [...new Set(all.map(k => sbParts(k).sub))].filter(s => slug(s) !== subSlug).sort() : [];
  const otherCls = [...new Set(Object.keys(D.files).filter(k => sbParts(k).st === st && sbParts(k).t === PYQ).map(k => String(sbParts(k).c)))].filter(x => x !== String(c));
  const qa = [
    [`How do I download ${name} PDF?`, `Pick the subject and year in the table on this page and open the paper. Every paper can be viewed and downloaded free on PPT Store.`],
    [`Which years of ${stN} Class ${c}${sub ? " " + sub : ""} papers are available?`, `Papers${range ? " from " + range : ""} are available${sub ? "" : " for " + subs.join(", ")}. New papers are added after every board exam.`],
    [`Are these real ${nm} board exam papers?`, `Yes, these are the original question papers of the ${nm} ${lvl || "Class " + c} annual exams.`],
    [`How many previous year papers should I solve?`, `Solve at least the last 5 years. It shows the exam pattern, the important chapters and questions that repeat, and improves your speed.`]
  ];
  const body = `${crumbs(crumb)}<h1>${E(name)} PDF${range ? " (" + E(range) + ")" : ""}</h1>
<p class="sub">${E(nm)} ${lvl ? E(lvl) + " · " : ""}Class ${E(c)} · Year-wise${sub ? "" : " &amp; subject-wise"} · Free PDF</p>
<p class="txt">Download ${E(nm)} Class ${E(c)}${lvl ? " (" + E(lvl) + ")" : ""}${sub ? " " + E(sub) : ""} previous year question papers in PDF${range ? " from " + E(range) : ""}. These are the real board exam papers, free to view and download. ${sub ? "" : "Choose a subject to see all its years, or open any year directly."}</p>
<p class="txt">All ${E(st)} Board ${lvl ? E(lvl) : "Class " + E(c)}${sub ? " " + E(sub) : ""} previous year question papers are listed here year-wise. Solve at least 5 years of papers before your exam.</p>
${hiName(st, c) ? `<p class="txt" lang="hi">${E(hiName(st, c, sub))} के पिछले वर्षों के प्रश्न पत्र (Previous Year Question Papers)${range ? " " + E(range) : ""} PDF में, साल-वार${sub ? "" : " और विषय-वार"}। सभी प्रश्न पत्र मुफ्त डाउनलोड करें।</p>` : ""}
<h2>${E(name)} – year-wise</h2>
<table class="yr"><thead><tr><th>Subject</th><th>Years</th></tr></thead><tbody>${rows}</tbody></table>
${otherSubs.length ? `<h2>Other subjects – ${E(stN)} Class ${E(c)}</h2><div class="chips">${otherSubs.map(s => `<a href="${E(pyqHubUrl(st, c, s))}">${E(s)} question papers</a>`).join("")}</div>` : ""}
${otherCls.length ? `<h2>Other classes</h2><div class="chips">${otherCls.map(x => `<a href="${E(pyqHubUrl(st, x))}">${E(stN)} Class ${E(x)} previous year papers</a>`).join("")}</div>` : ""}
${BOARD_PAGES[st] ? `<h2>Syllabus</h2><div class="chips">${BOARD_PAGES[st].map(([u, n]) => `<a href="${E(u)}">${E(stN + " " + n)}</a>`).join("")}</div>` : ""}
${faqHTML(qa)}`;
  const list = { "@context": "https://schema.org", "@type": "ItemList", name, itemListElement: keys.slice().sort(byYear).slice(0, 100).map((k, i) => ({ "@type": "ListItem", position: i + 1, url: SITE + sbUrl(k), name: sbTitle(k) })) };
  return page({ url, title, desc, body, ld: [crumbLD(crumb.map(([n, u]) => [n, u || url])), list, faqLD(qa)] });
}

/* /open/<category>/<item>: menu item me upload hui file seedhe viewer me kholo (state-board.html jaisa link) */
function openItem(D, cs, is) {
  const c = D.cats.find(x => slug(x.n) === cs), item = c && c.it.find(x => slug(x) === is); if (!item) return null;
  const st = c.n + " › " + item, keys = itemFiles(D, c.n, item).sort(), FK = [["PDF", "pdf"], ["Word", "word"], ["PPT", "ppt"]];
  const k = keys.find(x => FK.some(([, f]) => (D.files[x] || {})[f])) || "";
  if (!k) return { redirect: "/state-board.html?" + qs({ s: st }), code: 302 };
  const v = D.files[k], f = FK.find(([, f]) => v[f])[0], p = k.split("|");
  if (p[1] === "Seedha file") return { redirect: "/view.html?" + qs({ s: st, t: p[1], c: 0, m: "-", sub: "-", f }), code: 302 };
  return { redirect: "/view.html?" + qs({ s: st, t: p[1], c: p[2], m: p[3], sub: p[4], f, y: p[5], one: keys.length === 1 ? 1 : "" }), code: 302 };
}

/* /open/file?s=Bihar&t=Syllabus&c=10&m=Hindi&sub=Maths: State Books ki upload hui file seedhe viewer me */
function openFile(D, q) {
  const s = String(q.s || ""), t = String(q.t || ""), c = String(q.c || ""), m = String(q.m || ""), sub = String(q.sub || "").toLowerCase();
  const FK = [["PDF", "pdf"], ["Word", "word"], ["PPT", "ppt"]];
  const ok = k => { const x = sbParts(k); return x.st === s && x.t === t && String(x.c) === c && String(x.sub || "").toLowerCase() === sub; };
  const keys = Object.keys(D.files).filter(k => ok(k) && FK.some(([, f]) => (D.files[k] || {})[f])).sort((a, b) => (sbParts(b).m === m) - (sbParts(a).m === m));
  if (!keys.length) return { redirect: "/state-board.html?" + qs({ s, t, c, m }), code: 302 };
  const k = keys[0], x = sbParts(k), f = FK.find(([, f]) => D.files[k][f])[0];
  return { redirect: "/view.html?" + qs({ s: x.st, t: x.t, c: x.c, m: x.m, sub: x.sub, f, y: x.y }), code: 302 };
}

/* Hub par har Ready PPT / Notes / Book ka link (sirf sitemap kaafi nahi: Google andar ke links se pages ko zaroori samajhta hai) */
function allGroups(D, skip) {
  const seen = new Set(skip.map(p => p.id)), rest = D.products.filter(p => !seen.has(p.id));
  if (!rest.length) return "";
  const groups = [["Ready-made PPTs", p => !isNote(p) && !isBook(p)], ["Study Notes PDF", isNote], ["Books PDF", isBook]];
  return groups.map(([n, f]) => { const ps = rest.filter(f).sort((a, b) => String(a.title).localeCompare(String(b.title))).slice(0, 400);
    return ps.length ? `<h2>All ${E(n)}</h2>${pptList(ps)}` : ""; }).join("");
}

function hubPage(D) {
  const url = "/study-material";
  const title = "Study Material – State Boards, CBSE, NCERT, JEE, NEET Notes, PYQ & PPT | PPT Store";
  const desc = "Free and paid study material: State Board books, syllabus and previous year papers, CBSE sample papers, NCERT solutions, JEE, NEET, CUET notes, PYQ, practice questions and PPTs in Hindi & English.";
  const pyqH = [...new Set(Object.keys(D.files).map(k => sbParts(k)).filter(x => x.t === PYQ && stateOf(slug(x.st))).map(x => x.st + "|" + x.c))].sort().map(v => v.split("|"));
  const recent = D.products.slice().sort((a, b) => (b.added || 0) - (a.added || 0)).slice(0, 24);
  const body = `${crumbs([["Home", "/"], ["Study Material"]])}<h1>Study Material — Notes, PYQ, Papers &amp; PPT</h1>
<p class="sub">Every board and exam in one place · Hindi &amp; English</p>
<div class="btns"><a class="btn p" href="/cbse-date-sheet-2027.html">CBSE Date Sheet 2027 – Class 10 &amp; 12</a></div>
${pyqH.length ? `<h2>Previous Year Question Papers (PDF)</h2><div class="chips">${pyqH.map(([st, c]) => `<a href="${E(pyqHubUrl(st, c))}">${E((ALIAS[st] ? st + " Board" : st) + " Class " + c + " Previous Year Papers")}</a>`).join("")}</div>` : ""}
${allCls(D).length ? `<h2>Ready PPT &amp; Notes by class</h2><div class="chips">${allCls(D).map(c => `<a href="${E(clsUrl(c))}">Class ${E(c)} PPT &amp; Notes</a>`).join("")}</div>` : ""}
<h2 id="boards">State Boards</h2><div class="chips">${STATES.map(x => `<a href="/board/${slug(x)}">${E(ALIAS[x] || x)}</a>`).join("")}</div>
${D.cats.filter(c => c.k !== "states" && c.it.length).map(c => `<h2>${E(c.n)}</h2><div class="chips">${c.it.map(it => { const u = `/topic/${slug(c.n)}/${slug(it)}`; return `<a href="${E(ITEM_PAGE[u] || u)}">${E(it)}</a>`; }).join("")}</div>`).join("")}
${recent.length ? `<h2>Latest files</h2>${pptList(recent)}` : ""}
${allGroups(D, recent)}`;
  return page({ url, title, desc, body, ld: [crumbLD([["Home", "/"], ["Study Material", url]])] });
}

/* lastmod sirf tab jab asli tareekh pata ho: har URL par "aaj" likhne se Google lastmod ko hi ignore kar deta hai.
   Ready PPT pages me preview image bhi jaati hai (Google Images se "class 10 science ppt" wala traffic). */
const ymdOf = v => { const d = new Date(typeof v === "string" && /^\d+$/.test(v) ? Number(v) : v); return v && !isNaN(d) && d.getFullYear() > 2020 ? d.toISOString().slice(0, 10) : ""; };
function sitemap(D) {
  const u = [];
  const add = (loc, pr, lm, im) => u.push(`<url><loc>${E(SITE + "/" + loc.replace(/^\//, ""))}</loc>${lm ? `<lastmod>${lm}</lastmod>` : ""}<priority>${pr}</priority>${im ? `<image:image><image:loc>${E(im)}</image:loc></image:image>` : ""}</url>`);
  STATIC.forEach(([l, p]) => add(l, p));
  STATES.forEach(st => { if (Object.keys(D.files).some(k => sbParts(k).st === st)) add("/board/" + slug(st), "0.8"); });
  Object.keys(D.files).filter(k => !sbParts(k).st.includes(" › ")).forEach(k => add(sbUrl(k), "0.6"));
  const hubs = new Set(); Object.keys(D.files).forEach(k => { const x = sbParts(k); if (x.t !== PYQ || !stateOf(slug(x.st))) return; hubs.add(pyqHubUrl(x.st, x.c)); hubs.add(pyqHubUrl(x.st, x.c, x.sub)); });
  hubs.forEach(h => add(h, "0.8"));
  D.cats.forEach(c => { if (c.k === "states") return; let any = 0; c.it.forEach(it => { if (itemCount(D, c.n, it)) { any = 1; const u = `/topic/${slug(c.n)}/${slug(it)}`; if (!ITEM_PAGE[u]) add(u, "0.7"); } }); if (any) add(`/topic/${slug(c.n)}`, "0.7"); });
  allCls(D).forEach(c => { add(clsUrl(c), "0.8"); subsOf(forCls(D, c)).forEach(x => add(clsUrl(c, x.n), "0.8")); });
  D.products.forEach(p => add(pptUrl(p), "0.7", ymdOf(p.added), img(p)));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${u.join("\n")}\n</urlset>\n`;
}

module.exports = async (req, res) => {
  const q = req.query || {}, r = String(q.r || ""), a = String(q.a || "").toLowerCase(), b = String(q.b || "").toLowerCase();
  const D = await data();
  res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
  if (r === "sitemap") { res.setHeader("Content-Type", "application/xml; charset=utf-8"); return res.status(200).send(sitemap(D)); }
  let out = null;
  if (r === "hub") out = hubPage(D);
  else if (r === "ppt") out = pptPage(D, (/^(\d+)/.exec(a) || [])[1]);
  else if (r === "topic") out = b ? topicPage(D, a, b) : catPage(D, a);
  else if (r === "file") out = openFile(D, q);
  else if (r === "open") out = openItem(D, a, b);
  else if (r === "board") out = b ? boardFilePage(D, a, b) : boardPage(D, a);
  else if (r === "cls") out = /^\d{1,2}$/.test(a) ? classPage(D, Number(a), b) : null;
  if (out && out.redirect) { if (out.code === 302) res.setHeader("Cache-Control", "public, s-maxage=600"); res.setHeader("Location", out.redirect); return res.status(out.code || 301).end(); }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  if (!out) { res.setHeader("Cache-Control", "public, s-maxage=300"); return res.status(404).send(page({ url: "/study-material", title: "Not found | PPT Store", desc: "This page was not found.", body: `<h1>Page not found</h1><p class="txt">It may have moved. See <a href="/study-material">all study material</a>.</p>`, noindex: true })); }
  return res.status(200).send(out);
};
module.exports._test = { pyqHubPage, pyqHubUrl, slug, catKey, sbUrl, sbTitle, pptPage, classPage, tidy, topicPage, catPage, boardPage, boardFilePage, hubPage, sitemap, openItem, openFile, setData: d => { memo = { t: Date.now(), ...d }; } };
