/* =====================================================================
   WEBSITE ON / OFF — admin panel ke topbar ka button.
   OFF: Vercel middleware.js har public page par 404 + noindex deta hai (Google page hata deta hai).
   ON: sab kuch pehle jaisa. Setting Script Properties mein 'SITE_OFF' naam se rehti hai.
   Live project mein (Store.gs ke andar):
     walletPublic_ ke switch mein:  case 'siteStatus': return { ok: true, on: siteOn_() };
     walletAdmin_ ke switch mein:   case 'adminSite': return adminSite_(d);
   ===================================================================== */
function siteOn_() { return PropertiesService.getScriptProperties().getProperty('SITE_OFF') !== '1'; }
function adminSite_(d) {
  const p = PropertiesService.getScriptProperties();
  if (d.on === true || d.on === false) {
    if (d.on) p.deleteProperty('SITE_OFF'); else p.setProperty('SITE_OFF', '1');
    p.setProperty('SITE_AT', new Date().toISOString());
  }
  return { ok: true, on: siteOn_(), at: p.getProperty('SITE_AT') || '' };
}
