/* =====================================================================
   SECURITY — Google Script (backend) ke liye 3 chhoti suraksha.
   Live project mein ye file "Security.gs" naam se Apps Script mein add karein, phir neeche ki lines lagayein
   aur Deploy → Manage deployments → Edit → New version.

   1) Track / order-number login par limit (koi order number + mobile guess karke doosre ke order na dekh sake).
      Code.gs → doPost ke andar, switch (d.action) se THEEK PEHLE ye ek line:
        if (!trackRateOk_(d)) return json_({ ok: false, error: 'Bahut baar try kiya. 1 ghante baad try karein.' });

   2) Admin login ki email alert (koi aur login kare to turant pata chale, aur galat password ki baarish ho to bhi).
      Code.gs → admin_() ke 'adminLogin' wale hisse mein:
        - galat password wali line mein  cache.put('fails', ...)  ke baad:   adminLoginAlert_(false, fails + 1);
        - sahi login par  cache.remove('fails');  ke baad:                     adminLoginAlert_(true);

   3) Token / signature ki tulna barabar time mein (timing attack se bachav). Code.gs → tokenOk_ mein
        p[1] === sign_(p[0])   ko   same_(p[1], sign_(p[0]))   se badlein.

   (Wallet / website login ka code alag file Wallet.gs mein hai, use yahan nahi chheda gaya.)
   ===================================================================== */

/* Ek "bucket" mein `secs` second ke andar `max` baar tak hi. CacheService par chalta hai, sheet nahi bharti. */
function rateOk_(bucket, max, secs) {
  const cache = CacheService.getScriptCache(), k = 'rl:' + String(bucket).slice(0, 200);
  const n = Number(cache.get(k) || 0);
  if (n >= max) return false;
  cache.put(k, String(n + 1), secs);
  return true;
}

/* Order number + mobile wale actions: har mobile par 20 / ghanta, aur poori site par 300 / ghanta.
   (Asli customer ko kabhi itni baar zaroorat nahi padti.) */
const TRACK_ACTIONS = { track: 1, customTrack: 1, customMine: 1, customChange: 1, acctByOrder: 1 };
function trackRateOk_(d) {
  if (!d || !TRACK_ACTIONS[d.action]) return true;
  const phone = String(d.phone || '').replace(/\D/g, '').slice(-10) || 'x';
  return rateOk_('trk:' + phone, 20, 3600) && rateOk_('trk:all', 300, 3600);
}

/* Admin login hone par email. Galat password: 5th aur 10th (lock) koshish par ek email. */
function adminLoginAlert_(ok, fails) {
  try {
    const when = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'dd MMM yyyy, hh:mm a');
    if (ok) {
      MailApp.sendEmail(NOTIFY_EMAIL, '🔐 Admin panel login — ' + when,
        'Abhi aapke PPT Store admin panel mein login hua (' + when + ' IST).\n\n' +
        'Agar ye aap nahi the: turant Admin → Settings mein password badlein, ya Apps Script mein resetAdminPassword chalayein.');
    } else if (fails === 5 || fails === 10) {
      MailApp.sendEmail(NOTIFY_EMAIL, '⚠️ Admin panel: ' + fails + ' galat password — ' + when,
        'Admin panel par ' + fails + ' baar galat password daala gaya (' + when + ' IST).' +
        (fails >= 10 ? '\nLogin 15 minute ke liye band kar diya gaya hai.' : '') +
        '\n\nAgar ye aap nahi the to koi aapka password guess karne ki koshish kar raha hai. Lamba password rakhein (12+ akshar).');
    }
  } catch (e) { console.error('adminLoginAlert_', e); }   // email fail ho to bhi login chalta rahe
}

/* Do strings ki tulna barabar time mein */
function same_(a, b) {
  a = String(a == null ? '' : a); b = String(b == null ? '' : b);
  if (a.length !== b.length) return false;
  let x = 0;
  for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
}
