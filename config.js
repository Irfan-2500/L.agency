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
  if (window.claude || location.protocol === "file:" || /^(localhost|127\.|\[)/.test(location.hostname)) return direct();
  var ctl = window.AbortController ? new AbortController() : null, t = ctl && setTimeout(function () { ctl.abort(); }, 9000);
  return fetch("/api/feed?" + qs, ctl ? { signal: ctl.signal } : {}).then(function (r) { clearTimeout(t); return r.ok ? r.json() : null; })
    .catch(function () { return null; }).then(function (j) { return j && j.ok ? j : direct(); });
};
