/* Google AdSense (visitors ko ads dikhte hain, click / dekhne par aapko paise milte hain).
   ⚙️ Sirf ek kaam: AdSense account approve hone par apna Publisher ID neeche CLIENT mein daalo,
      jaise "ca-pub-1234567890123456". Khaali rahe to koi ad nahi dikhega, website pehle jaisi.
   Ads sirf free study pages par lagte hain (syllabus, papers, date sheet, state boards, notes view,
   /study-material ke SEO pages). Bechne wale pages (Ready PPTs, cart, order, payment, account, admin)
   par yeh file lagi hi nahi hai, taaki koi kharidne wala ad par click karke chala na jaye.
   Ads kahan aur kitne dikhein, yeh AdSense → Ads → "Auto ads" mein set hota hai. */
(function () {
  var CLIENT = "";   // ← yahan Publisher ID, e.g. "ca-pub-1234567890123456"

  try {
    if (!/^ca-pub-\d{10,20}$/.test(CLIENT)) return;
    if (window.claude || location.protocol === "file:" || /^(localhost|127\.|\[)/.test(location.hostname)) return;
    if (/admin|team|order|account|checkout|thank-you|track/.test(location.pathname)) return;
    if (document.querySelector('script[src*="adsbygoogle.js"]')) return;
    var s = document.createElement("script");
    s.async = true;
    s.crossOrigin = "anonymous";
    s.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + CLIENT;
    document.head.appendChild(s);
  } catch (e) {}
})();
