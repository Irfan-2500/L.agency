/* =====================================================================
   ⚙️ LAKSHAY AGENCY — WEBSITE SETTINGS (Vercel)
   Orders aapke paas aise aate hain:
     1) orderUrl laga ho  → Google Sheet + Drive (files) + email   (SETUP-GUIDE Step B)
     2) warna             → seedha aapke Gmail par (FormSubmit)    (SETUP-GUIDE Step A — sirf ek baar "Activate")
     3) dono na chalein   → customer ko WhatsApp button
   ===================================================================== */
window.LA_CONFIG = {
  backend: "google",

  // Google Apps Script ka "Web app URL" (…/exec) — optional. Khaali = orders sirf email par.
  orderUrl: "https://script.google.com/macros/s/AKfycbxFBXZWpNRMohfEHCgr95BzbNiES1zQQbl7aY6Ov2zXscpEvxeFOFL7FftMlb6DNSVm/exec",

  emailOrders: true,                 // order ki saari details is email par aayengi
  email: "Mdirfan7216@gmail.com",

  whatsapp: "919711069435",          // country code ke saath, bina + aur space
  phoneDisplay: "+91 97110 69435"
};

/* Tez loading: public lists (PPTs, themes, slides) pehle Vercel ke cache (/api/feed) se — turant milti hain.
   Wahan na milein (localhost / preview / koi dikkat) to seedha Google Script se, jaise pehle hota tha.
   laFeed("ppts") · laFeed("data") · laFeed("pvsGet", 12)  → Promise<JSON> */
window.laFeed = function (action, id) {
  var U = String((window.LA_CONFIG || {}).orderUrl || "").trim(), qs = "action=" + action + (id != null ? "&id=" + encodeURIComponent(id) : "");
  var direct = function () { return U ? fetch(U + (U.indexOf("?") < 0 ? "?" : "&") + qs, { cache: "no-store" }).then(function (r) { return r.json(); }) : Promise.reject(new Error("no script")); };
  var done = function (j) { return laNoCover(action, id, j); };
  if (window.claude || location.protocol === "file:" || /^(localhost|127\.|\[)/.test(location.hostname)) return direct().then(done);
  var ctl = window.AbortController ? new AbortController() : null, t = ctl && setTimeout(function () { ctl.abort(); }, 9000);
  return fetch("/api/feed?" + qs, ctl ? { signal: ctl.signal } : {}).then(function (r) { clearTimeout(t); return r.ok ? r.json() : null; })
    .catch(function () { return null; }).then(function (j) { return j && j.ok ? j : direct(); }).then(done);
};

/* Study Notes: PDF ka pehla page (chapter ka cover page) website par nahi dikhana — preview seedha asli notes se shuru ho.
   Har Notes PDF ka page 1 cover hai, isliye "ppts" list mein Notes ki pehli preview photo hata dete hain (pages bhi 1 kam),
   aur "pvsGet" (poore preview) mein bhi us Notes ka pehla page. Admin panel laFeed use nahi karta, wahan sab waise hi dikhega. */
function laNoCover(action, id, j) {
  try {
    if (!j || !j.ok) return j;
    var KEY = "la_nocover", ids = {};
    try { ids = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) {}
    if (action === "ppts" && Array.isArray(j.products)) {
      var MARK = "https://pptstore.in/#card-end", now = {};
      j.products.forEach(function (p) {
        var lv = Array.isArray(p.level) ? p.level : [];
        if (lv.indexOf("Books") >= 0 || !(p.cat === "notes" || lv.indexOf("Study Notes") >= 0)) return;
        now[p.id] = 1;
        var a = (p.previews || []).filter(Boolean), m = a.indexOf(MARK), s = m + 1;   // card photos (MARK se pehle) waise hi rahein
        if (a.length - s < 2) return;                                                  // sirf ek hi page ho to rehne do
        a.splice(s, 1); p.previews = a;
        if (+p.slides > 1) p.slides = +p.slides - 1;
      });
      ids = now; try { localStorage.setItem(KEY, JSON.stringify(ids)); } catch (e) {}
    } else if (action === "pvsGet" && ids[id] && Array.isArray(j.imgs) && j.imgs.length > 1) {
      j.imgs = j.imgs.slice(1);
    }
  } catch (e) {}
  return j;
}
