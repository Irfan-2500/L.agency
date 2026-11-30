/* Visitor count (admin panel → Analytics). Koi naam/number nahi jata, sirf ek random ID + phone ka model (Android Chrome batata hai). */
(function(){
  try {
    if (window.claude || /^(localhost|127\.|\[)/.test(location.hostname) || location.protocol === "file:" || /admin/.test(location.pathname)) return;
    var v = localStorage.getItem("la_vid");
    if (!v) { v = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem("la_vid", v); }
    var q = new URLSearchParams(location.search), ref = document.referrer && document.referrer.indexOf(location.host) < 0 ? document.referrer : "";
    var send = function (m) {
      var data = JSON.stringify({ v: v, p: location.pathname.replace(/\.html$/, "").replace(/\/index$/, "/") || "/", r: q.get("utm_source") || ref, m: m || "" });
      if (navigator.sendBeacon) navigator.sendBeacon("/api/hit", data);
      else fetch("/api/hit", { method: "POST", body: data, keepalive: true });
    };
    var ua = navigator.userAgentData, sent = false, once = function (m) { if (!sent) { sent = true; send(m); } };
    if (ua && ua.getHighEntropyValues) { ua.getHighEntropyValues(["model"]).then(function (x) { once(x && x.model); }, function () { once(""); }); setTimeout(function () { once(""); }, 800); }
    else once("");
  } catch (e) {}
})();
