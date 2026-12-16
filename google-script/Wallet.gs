/* =====================================================================
   WALLET — My PPTs mein wallet: paisa add karo (Razorpay), wallet se PPT turant download.
   Naye customer ko ek baar ₹100 welcome balance (email OTP se verify hone par, har email aur
   har mobile par sirf ek baar).

   Live project mein ye file "Wallet.gs" naam se Apps Script mein add karein. Routing:
   1) Code.gs → doPost ke switch mein, 'acctMe' wali line ke paas ye ek line:
        default: { const w = walletPublic_(d.action, d); if (w) return json_(w); }
      (ya har action ki alag line: loginStart, loginVerify, walletSend, walletVerify, walletMe, walletTopup, walletTopupVerify, walletBuy, walletQr, walletQrStatus, walletPayOrder)
      walletPayOrder ke liye CustomPay.gs (customFind_, customPaid_) bhi project mein hona chahiye.
   2) Code.gs → admin_() mein  "const x = adminStore_(a, d); if (x) return x;"  ke theek upar:
        const w = walletAdmin_(a, d); if (w) return w;
   Sheet apne aap banti hai: "Wallet".
   Website ka login bhi isi file se chalta hai (loginStart / loginVerify): mobile ya email → OTP → sab kuch ek jagah.
   Wallet ka paisa sirf website par PPT kharidne ke liye hai (bank mein wapas nahi jata).
   ===================================================================== */
const WALLET_HEAD = ['Time', 'Email', 'Mobile', 'Type', 'Amount (₹)', 'Balance (₹)', 'Ref', 'Note'];
const WALLET_BONUS = 100;                          // naye customer ko ek baar
const WALLET_MIN = 10, WALLET_MAX = 10000;         // ek baar mein kitna add ho sakta hai
function walletSheet_() { return sheet_('Wallet', WALLET_HEAD); }
function wRows_() { return rows_(walletSheet_()); }
const wMoney_ = n => Math.round((Number(n) || 0) * 100) / 100;
function wBalance_(email, rows) {
  const mine = (rows || wRows_()).filter(function (r) { return str_(r[1]).toLowerCase() === email; });
  return mine.length ? wMoney_(mine[mine.length - 1][5]) : 0;
}
function wAdd_(email, mobile, type, amount, ref, note) {          // lock ke andar hi bulayein
  const bal = wMoney_(wBalance_(email) + amount);
  if (bal < 0) throw new Error('Insufficient balance');
  walletSheet_().appendRow([new Date(), safe_(email), "'" + mobile, type, wMoney_(amount), bal, safe_(clip_(ref, 120)), safe_(clip_(note, 200))]);
  return bal;
}

/* Token: acctVerify_ wala hi format (k = email), taaki purane login bhi chalein */
function wTokenKey_(token) {
  const t = String(token || '').split('.');
  if (t.length !== 2 || Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(t[0], acctSecret_())) !== t[1]) return '';
  const o = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(t[0])).getDataAsString());
  if (Date.now() - o.t > 60 * 864e5) return '';
  return { k: o.k, t: o.t };
}
/* Login kaun hai: email + mobile. Email wala token ho to seedha; mobile wala token ho to us mobile ki aakhri email (Sales / Wallet / Customers) */
function wWho_(token) {
  const o = wTokenKey_(token); if (!o) return null;
  let email = o.k.indexOf('@') > 0 ? o.k : '', mobile = o.k.indexOf('@') > 0 ? '' : o.k;
  const c = custRow_(mobile, email);
  if (c && (yes_(c[7]) || (c[6] instanceof Date && c[6].getTime() > o.t))) return null;          // admin ne block / reset kiya
  if (c) { email = email || str_(c[1]).toLowerCase(); mobile = mobile || mob_(c[0]); }
  if (!email || !mobile) {
    const s = salesOf_(o.k), last = s[s.length - 1];
    if (last) { email = email || str_(last[4]).toLowerCase(); mobile = mobile || mob_(last[5]); }
  }
  if (!email) return null;
  return { key: o.k, email: email, mobile: /^[6-9]\d{9}$/.test(mobile) ? mobile : '' };
}

/* ---------- naya account (pehli baar): naam + mobile + email → OTP email par ---------- */
function walletSend_(d) {
  const email = clip_(d.email, 120).toLowerCase(), mobile = mob_(d.phone), name = clip_(d.name, 80);
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(email)) return { ok: false, error: 'Please enter a valid email.' };
  if (!/^[6-9]\d{9}$/.test(mobile)) return { ok: false, error: 'Please enter a valid 10-digit mobile number.' };
  if (name.length < 2) return { ok: false, error: 'Please enter your name.' };
  const c = custRow_(mobile, email);
  if (c && yes_(c[7])) return { ok: false, error: 'This account is blocked. Please contact us on WhatsApp.' };
  const cache = CacheService.getScriptCache(), n = Number(cache.get('wotpn:' + email) || 0), g = Number(cache.get('wotpg') || 0);
  if (n >= 5) return { ok: false, error: 'Too many OTP requests. Please try again in 1 hour.' };
  if (g >= 200) return { ok: false, error: 'Please try again later.' };                      // poori website par ghante ki had
  const code = String(Math.floor(100000 + Math.random() * 900000));
  cache.put('wotp:' + email, JSON.stringify({ code: code, tries: 0, mobile: mobile, name: name }), 600);
  cache.put('wotpn:' + email, String(n + 1), 3600); cache.put('wotpg', String(g + 1), 3600);
  MailApp.sendEmail({ to: email, name: 'PPT Store', subject: 'PPT Store OTP: ' + code,
    htmlBody: '<div style="font-family:Arial,sans-serif;max-width:520px"><h2>Verify your email</h2><p>Your OTP:</p><p style="font-size:28px;font-weight:bold;letter-spacing:6px">' + code +
      '</p><p>Valid for 10 minutes. If you did not request this, please ignore this email.</p><p>— PPT Store</p></div>' });
  return { ok: true, via: 'email', to: maskMail_(email) };
}
function walletVerify_(d) {
  const email = clip_(d.email, 120).toLowerCase(), cache = CacheService.getScriptCache();
  const o = JSON.parse(cache.get('wotp:' + email) || 'null');
  if (!o) return { ok: false, error: 'OTP expired. Please request a new one.' };
  if (String(d.otp || '').trim() !== o.code) {
    o.tries++; if (o.tries >= 5) cache.remove('wotp:' + email); else cache.put('wotp:' + email, JSON.stringify(o), 600);
    return { ok: false, error: 'Incorrect OTP.' };
  }
  cache.remove('wotp:' + email);
  const now = new Date(), dev = clip_(d.device, 60);
  let bonus = 0;
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const sh = custSheet_(), c = custRow_(o.mobile, email);
    if (c) sh.getRange(c.row, 1, 1, 6).setValues([[c[0] || "'" + o.mobile, c[1] || email, c[2] || safe_(o.name), (Number(c[3]) || 0) + 1, now, safe_(dev)]]);
    else sh.appendRow(["'" + o.mobile, safe_(email), safe_(o.name), 1, now, safe_(dev), '', 'No', now]);
    /* ₹100 sirf ek baar: na is email ko, na is mobile ko pehle mila ho, aur pehle kuch khareeda na ho */
    const rows = wRows_(), had = rows.some(function (r) { return str_(r[3]) === 'Bonus' && (str_(r[1]).toLowerCase() === email || mob_(r[2]) === o.mobile); });
    if (!had && !salesOf_(email).length && !salesOf_(o.mobile).length && WALLET_BONUS > 0) { wAdd_(email, o.mobile, 'Bonus', WALLET_BONUS, 'welcome', 'Welcome bonus'); bonus = WALLET_BONUS; }
  } finally { lock.releaseLock(); }
  const body = Utilities.base64EncodeWebSafe(JSON.stringify({ k: email, t: now.getTime() }));
  const token = body + '.' + Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(body, acctSecret_()));
  return Object.assign(walletMe_({ token: token }), { token: token, bonus: bonus });
}

/* ---------- My PPTs: balance + history + khareedi PPTs ---------- */
function walletMe_(d) {
  const w = wWho_(d.token); if (!w) return { ok: true, loggedIn: false, otp: true };
  const all = wRows_(), mine = all.filter(function (r) { return str_(r[1]).toLowerCase() === w.email; });
  const sales = salesOf_(w.email).concat(w.mobile ? salesOf_(w.mobile) : []).filter(function (r, i, a) { return a.findIndex(function (x) { return x.row === r.row; }) === i; })
    .sort(function (a, b) { return a.row - b.row; });
  const out = acctItems_(w.key, sales);
  const c = custRow_(w.mobile, w.email);
  return Object.assign(out, { wallet: true, name: c ? str_(c[2]).split(' ')[0] : '', phoneFull: w.mobile, orders: (function () { try { return wOrders_(w.mobile); } catch (e) { return []; } })(), email: maskMail_(w.email), mobile: w.mobile ? '******' + w.mobile.slice(-4) : '', balance: wBalance_(w.email, all),
    history: mine.slice(-50).reverse().map(function (r) { return { time: iso_(r[0]), type: str_(r[3]), amount: wMoney_(r[4]), balance: wMoney_(r[5]), note: str_(r[7]) }; }) });
}

/* ---------- paisa add: Razorpay order → verify → balance ---------- */
function walletTopup_(d) {
  const w = wWho_(d.token); if (!w) return { ok: false, auth: true, error: 'Please sign in again.' };
  if (!payOn_()) return { ok: false, error: 'Online payment is not available right now.' };
  const amt = Math.round(Number(d.amount) || 0);
  if (amt < WALLET_MIN || amt > WALLET_MAX) return { ok: false, error: 'Amount must be ₹' + WALLET_MIN + ' to ₹' + WALLET_MAX + '.' };
  try {
    const o = rzp_('orders', { amount: amt * 100, currency: 'INR', receipt: 'wal_' + Date.now(), notes: { wallet: w.email, mobile: w.mobile } });
    return { ok: true, key: rzpKeys_().id, amount: amt * 100, rzpOrderId: o.id, name: 'PPT Store', prefill: { email: w.email, contact: w.mobile } };
  } catch (e) { return { ok: false, error: 'Could not start payment: ' + e.message }; }
}
function walletTopupVerify_(d) {
  const w = wWho_(d.token); if (!w) return { ok: false, auth: true, error: 'Please sign in again.' };
  const o = String(d.razorpay_order_id || ''), p = String(d.razorpay_payment_id || ''), s = String(d.razorpay_signature || '');
  if (!payOn_() || !o || !p) return { ok: false, error: 'Payment could not be verified.' };
  if (hex_(Utilities.computeHmacSha256Signature(o + '|' + p, rzpKeys_().secret)) !== s) return { ok: false, error: 'Payment not verified. If money was deducted, WhatsApp us your payment ID.' };
  let order; try { order = rzp_('orders/' + encodeURIComponent(o)); } catch (e) { return { ok: false, error: 'Paid, but wallet not updated yet. WhatsApp us payment ID: ' + p }; }
  const n = order.notes || {};
  if (String(n.wallet || '').toLowerCase() !== w.email) return { ok: false, error: 'This payment belongs to another account.' };
  wCredit_(w, p, (Number(order.amount_paid || order.amount) || 0) / 100, 'Added via Razorpay');
  return walletMe_(d);
}
function wCredit_(w, paymentId, amt, note) {                     // ek payment ek hi baar wallet mein
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    if (wRows_().some(function (r) { return str_(r[6]) === paymentId; })) return false;
    wAdd_(w.email, w.mobile, 'Top-up', amt, paymentId, note);
  } finally { lock.releaseLock(); }
  mail_('👛 Wallet top-up ₹' + amt + ' — ' + w.email, table_([['Email', esc_(w.email)], ['Mobile', esc_(w.mobile)], ['Amount', '₹' + amt], ['Payment ID', esc_(paymentId)]]));
  return true;
}

/* ---------- paisa add: UPI QR (PhonePe / GPay / Paytm se scan) — amount fixed, 30 min ---------- */
function walletQr_(d) {
  const w = wWho_(d.token); if (!w) return { ok: false, auth: true, error: 'Please sign in again.' };
  if (!payOn_()) return { ok: false, error: 'Online payment is not available right now.' };
  const amt = Math.round(Number(d.amount) || 0);
  if (amt < WALLET_MIN || amt > WALLET_MAX) return { ok: false, error: 'Amount must be ₹' + WALLET_MIN + ' to ₹' + WALLET_MAX + '.' };
  const paise = amt * 100, cache = CacheService.getScriptCache(), key = 'wqr_' + w.email + '_' + paise;
  const hit = cache.get(key); if (hit) return Object.assign({ ok: true }, JSON.parse(hit));
  const notes = { wallet: w.email, mobile: w.mobile }, until = Math.floor(Date.now() / 1000) + 1800;
  let out;
  try {
    const q = rzp_('payments/qr_codes', { type: 'upi_qr', name: 'PPT Store', usage: 'single_use', fixed_amount: true, payment_amount: paise, description: 'Wallet top-up', close_by: until, notes: notes });
    out = { qrId: q.id, image: q.image_url, amount: paise };
  } catch (e) {
    try {                                                                     // QR feature band ho to: Payment Link ka QR
      const pl = rzp_('payment_links', { amount: paise, currency: 'INR', accept_partial: false, description: 'Wallet top-up', expire_by: until,
        customer: { email: w.email, contact: w.mobile ? '+91' + w.mobile : undefined }, notify: { sms: false, email: false }, reminder_enable: false, notes: notes });
      out = { qrId: pl.id, link: pl.short_url, amount: paise };
    } catch (e2) { return { ok: false, noQr: true, error: 'QR could not be created: ' + e2.message }; }
  }
  cache.put(key, JSON.stringify(out), 1500);
  return Object.assign({ ok: true }, out);
}
/* Wallet page har 4 sec poochta hai: QR se paisa aaya? Aaya to wallet mein jod do */
function walletQrStatus_(d) {
  const w = wWho_(d.token); if (!w) return { ok: false, auth: true, error: 'Please sign in again.' };
  const qrId = String(d.qrId || '');
  let pay = null;
  try {
    if (/^plink_\w+$/.test(qrId)) {
      const pl = rzp_('payment_links/' + qrId);
      if (String((pl.notes || {}).wallet || '').toLowerCase() !== w.email) return { ok: false, error: 'This QR belongs to another account.' };
      const ps = (pl.payments || []).filter(function (x) { return x.status === 'captured'; });
      if (pl.status === 'paid' && ps.length) pay = { id: ps[0].payment_id, paise: Number(pl.amount_paid) || 0 };
    } else if (/^qr_\w+$/.test(qrId)) {
      const q = rzp_('payments/qr_codes/' + qrId);
      if (String((q.notes || {}).wallet || '').toLowerCase() !== w.email) return { ok: false, error: 'This QR belongs to another account.' };
      const p = (rzp_('payments/qr_codes/' + qrId + '/payments').items || []).filter(function (x) { return x.status === 'captured'; })[0];
      if (p) pay = { id: p.id, paise: Number(p.amount) || 0 };
    }
  } catch (e) { return { ok: true, paid: false }; }
  if (!pay || !(pay.paise > 0)) return { ok: true, paid: false };
  wCredit_(w, pay.id, pay.paise / 100, 'Added via UPI QR');
  CacheService.getScriptCache().remove('wqr_' + w.email + '_' + pay.paise);
  return Object.assign(walletMe_(d), { paid: true, added: pay.paise / 100 });
}

/* ---------- Custom PPT (Track page) ka payment wallet se: order ready (Done) ho to price katega, download turant ---------- */
function walletPayOrder_(d) {
  const w = wWho_(d.token); if (!w) return { ok: false, auth: true, error: 'Please sign in again.' };
  if (typeof customFind_ !== 'function') return { ok: false, error: 'Wallet payment for orders is not set up yet. Please WhatsApp us.' };
  const x = customFind_({ id: d.id, phone: d.phone });
  if (!x.t.ok) return x.t;
  if (!x.c || !x.c.file) return { ok: false, error: 'The PPT is not ready yet.' };
  if (x.t.status === 'Paid') return { ok: true, paid: true, download: customDl_(x.c), paymentId: x.c.payment, fileName: x.c.fileName, balance: wBalance_(w.email) };
  if (x.t.status !== 'Done') return { ok: false, error: 'Payment for this order is not available yet.' };
  const price = wMoney_(x.c.price); if (!(price > 0)) return { ok: false, error: 'The price for this order is not set yet. Please message us on WhatsApp.' };
  const ref = 'WALLET-ORD-' + x.t.id;
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const all = wRows_(), bal = wBalance_(w.email, all);
    if (!all.some(function (r) { return str_(r[6]) === ref; })) {                   // ek order ka paisa ek hi baar
      if (bal < price) return { ok: false, low: true, balance: bal, need: wMoney_(price - bal), error: 'Your wallet is short by ₹' + wMoney_(price - bal) + '. Please add money first.' };
      wAdd_(w.email, w.mobile, 'Purchase', -price, ref, 'Custom PPT · Order #' + x.t.id);
    }
  } finally { lock.releaseLock(); }
  const r = customPaid_(x, ref, 'wallet', Math.round(price * 100));
  r.balance = wBalance_(w.email);
  return r;
}

/* ---------- wallet se PPT khareedna: balance katega, link turant ---------- */
function walletBuy_(d) {
  const w = wWho_(d.token); if (!w) return { ok: false, auth: true, error: 'Please sign in again.' };
  const all = rows_(pptSheet_()).map(pptObj_), live = all.filter(function (p) { return p.show && p.file && p.price > 0; });
  const ids = (Array.isArray(d.items) ? d.items : []).map(Number).filter(function (x, i, a) { return x && a.indexOf(x) === i; });
  const items = ids.map(function (id) { return live.filter(function (p) { return p.id === id; })[0]; }).filter(Boolean);
  if (!items.length || items.length !== ids.length) return { ok: false, error: 'PPT not found. Please refresh the page.' };
  const link = x => ({ id: x.id, title: x.title, url: 'https://drive.google.com/uc?export=download&id=' + x.file });
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    /* Pehle se khareedi PPT ka paisa dobara nahi katega */
    const owned = {}; salesOf_(w.email).concat(w.mobile ? salesOf_(w.mobile) : []).forEach(function (r) { str_(r[8]).split(',').forEach(function (id) { owned[Number(id)] = 1; }); });
    const fresh = items.filter(function (x) { return !owned[x.id]; });
    const total = wMoney_(fresh.reduce(function (s, x) { return s + x.price; }, 0));
    const bal = wBalance_(w.email);
    if (total > bal) return { ok: false, low: true, balance: bal, need: wMoney_(total - bal), error: 'Not enough wallet balance. Please add ₹' + Math.ceil(total - bal) + ' or more.' };
    if (fresh.length) {
      const ref = 'WALLET-' + Date.now(), c = custRow_(w.mobile, w.email), name = c ? str_(c[2]) : '';
      const left = wAdd_(w.email, w.mobile, 'Purchase', -total, ref, fresh.map(function (x) { return x.title; }).join(', '));
      saleSheet_().appendRow([new Date(), ref, 'wallet', safe_(name), safe_(w.email), "'" + w.mobile, safe_(fresh.map(function (x) { return x.title; }).join(', ')), total, fresh.map(function (x) { return x.id; }).join(','), '']);
      const sh = pptSheet_(); fresh.forEach(function (x) { sh.getRange(x.row, 20).setValue(x.sold + 1); });
      bustPpts_();
      mail_('👛 Wallet sale ₹' + total + ' — ' + w.email, table_([['Email', esc_(w.email)], ['Mobile', esc_(w.mobile)], ['PPTs', esc_(fresh.map(function (x) { return x.title; }).join(', ')), true], ['Balance left', '₹' + left]]));
      return { ok: true, paid: total, balance: left, orderId: ref, links: items.map(link) };
    }
    return { ok: true, paid: 0, balance: bal, orderId: '', links: items.map(link) };
  } finally { lock.releaseLock(); }
}

function walletPublic_(a, d) {
  switch (a) {
    case 'loginStart': return loginStart_(d);
    case 'loginVerify': return loginVerify_(d);
    case 'walletSend': return walletSend_(d);
    case 'walletVerify': return walletVerify_(d);
    case 'walletMe': return walletMe_(d);
    case 'walletTopup': return walletTopup_(d);
    case 'walletTopupVerify': return walletTopupVerify_(d);
    case 'walletBuy': return walletBuy_(d);
    case 'walletQr': return walletQr_(d);
    case 'walletQrStatus': return walletQrStatus_(d);
    case 'walletPayOrder': return walletPayOrder_(d);
  }
  return null;
}

/* =====================================================================
   EK HI LOGIN — mobile ya email → OTP (email par) → kharidi PPTs + custom orders + wallet, sab ek saath.
   1) Mobile / email kisi purane record (Customers / Sales / Wallet) se juda hai → OTP us email par.
   2) Sirf custom order wala mobile (email kabhi nahi diya) → ek baar: koi bhi order number + email → OTP → jud gaya.
   3) Bilkul naya → naam + email (ya mobile) → OTP → account + ₹100 welcome bonus.
   ===================================================================== */
function lEmailOf_(mobile) {                       // is mobile ki email (pehle Customers, phir Sales, phir Wallet)
  const c = custRow_(mobile, ''); if (c && /@/.test(str_(c[1]))) return str_(c[1]).toLowerCase();
  const s = salesOf_(mobile); for (let i = s.length - 1; i >= 0; i--) if (/@/.test(str_(s[i][4]))) return str_(s[i][4]).toLowerCase();
  const w = wRows_().filter(function (r) { return mob_(r[2]) === mobile; }).pop(); return w ? str_(w[1]).toLowerCase() : '';
}
function lMobileOf_(email) {
  const c = custRow_('', email); if (c && /^[6-9]\d{9}$/.test(mob_(c[0]))) return mob_(c[0]);
  const s = salesOf_(email); for (let i = s.length - 1; i >= 0; i--) if (/^[6-9]\d{9}$/.test(mob_(s[i][5]))) return mob_(s[i][5]);
  const w = wRows_().filter(function (r) { return str_(r[1]).toLowerCase() === email && mob_(r[2]); }).pop(); return w ? mob_(w[2]) : '';
}
function lKnownEmail_(email) {
  return !!(custRow_('', email) || salesOf_(email).length || wRows_().some(function (r) { return str_(r[1]).toLowerCase() === email; }));
}
function lHasOrders_(mobile) { return rows_(sheet_('Orders', ORDER_HEAD)).some(function (x) { return mob_(x[3]) === mobile; }); }
function lOtp_(key, o) {
  const cache = CacheService.getScriptCache(), n = Number(cache.get('lotpn:' + key) || 0), g = Number(cache.get('wotpg') || 0);
  if (n >= 5) return { ok: false, error: 'Too many OTP requests. Please try again in 1 hour.' };
  if (g >= 200) return { ok: false, error: 'Please try again later.' };
  o.code = String(Math.floor(100000 + Math.random() * 900000)); o.tries = 0;
  cache.put('lotp:' + key, JSON.stringify(o), 600); cache.put('lotpn:' + key, String(n + 1), 3600); cache.put('wotpg', String(g + 1), 3600);
  MailApp.sendEmail({ to: o.email, name: 'PPT Store', subject: 'PPT Store login OTP: ' + o.code,
    htmlBody: '<div style="font-family:Arial,sans-serif;max-width:520px"><h2>Your login OTP</h2><p style="font-size:28px;font-weight:bold;letter-spacing:6px">' + o.code +
      '</p><p>Valid for 10 minutes. If you did not request this, please ignore this email.</p><p>— PPT Store</p></div>' });
  return { ok: true, step: 'otp', to: maskMail_(o.email) };
}
function loginStart_(d) {
  const key = idKey_(d.id);
  if (!key) return { ok: false, error: 'Please enter a valid mobile number or email.' };
  const isMail = key.indexOf('@') > 0;
  let email = isMail ? key : lEmailOf_(key), mobile = isMail ? lMobileOf_(key) : key;
  const c = custRow_(mobile, email); if (c && yes_(c[7])) return { ok: false, error: 'This account is blocked. Please contact us on WhatsApp.' };
  if (email && (!isMail || lKnownEmail_(email))) return lOtp_(key, { email: email, mobile: mobile, name: c ? str_(c[2]) : '' });   // 1) purana customer
  /* Aage ki jaankari chahiye: naya customer ya sirf custom order wala */
  const name = clip_(d.name, 80), em = clip_(d.email, 120).toLowerCase(), ph = mob_(d.phone);
  if (!isMail && lHasOrders_(key)) {                                                                     // 2) custom order wala mobile
    if (!d.orderId && !d.email) return { ok: true, step: 'link' };
    const t = trackOrder_({ id: d.orderId, phone: key }); if (!t.ok) return { ok: false, error: 'Order number does not match this mobile.' };
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(em)) return { ok: false, error: 'Please enter a valid email.' };
    return lOtp_(key, { email: em, mobile: key, name: name });
  }
  if (!name && !em && !ph) return { ok: true, step: 'new', need: isMail ? 'mobile' : 'email' };          // 3) bilkul naya
  if (name.length < 2) return { ok: false, error: 'Please enter your name.' };
  email = isMail ? key : em; mobile = isMail ? ph : key;
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(email)) return { ok: false, error: 'Please enter a valid email.' };
  if (!/^[6-9]\d{9}$/.test(mobile)) return { ok: false, error: 'Please enter a valid 10-digit mobile number.' };
  if (isMail && lEmailOf_(mobile) && lEmailOf_(mobile) !== email) return { ok: false, error: 'This mobile is already linked to another email. Please sign in with the mobile number.' };
  return lOtp_(key, { email: email, mobile: mobile, name: name });
}
function loginVerify_(d) {
  const key = idKey_(d.id), cache = CacheService.getScriptCache();
  const o = key && JSON.parse(cache.get('lotp:' + key) || 'null');
  if (!o) return { ok: false, error: 'OTP expired. Please request a new one.' };
  if (String(d.otp || '').trim() !== o.code) {
    o.tries++; if (o.tries >= 5) cache.remove('lotp:' + key); else cache.put('lotp:' + key, JSON.stringify(o), 600);
    return { ok: false, error: 'Incorrect OTP.' };
  }
  cache.remove('lotp:' + key);
  const now = new Date(), dev = clip_(d.device, 60);
  let bonus = 0;
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const sh = custSheet_(), c = custRow_(o.mobile, o.email);
    if (c) sh.getRange(c.row, 1, 1, 6).setValues([[o.mobile ? "'" + o.mobile : c[0], o.email || c[1], c[2] || safe_(o.name), (Number(c[3]) || 0) + 1, now, safe_(dev)]]);
    else sh.appendRow([o.mobile ? "'" + o.mobile : '', safe_(o.email), safe_(o.name), 1, now, safe_(dev), '', 'No', now]);
    const rows = wRows_(), had = rows.some(function (r) { return str_(r[3]) === 'Bonus' && (str_(r[1]).toLowerCase() === o.email || (o.mobile && mob_(r[2]) === o.mobile)); });
    if (!had && !salesOf_(o.email).length && !(o.mobile && salesOf_(o.mobile).length) && WALLET_BONUS > 0) { wAdd_(o.email, o.mobile, 'Bonus', WALLET_BONUS, 'welcome', 'Welcome bonus'); bonus = WALLET_BONUS; }
  } finally { lock.releaseLock(); }
  const body = Utilities.base64EncodeWebSafe(JSON.stringify({ k: o.email, t: now.getTime() }));
  const token = body + '.' + Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(body, acctSecret_()));
  return Object.assign(walletMe_({ token: token }), { token: token, bonus: bonus });
}
/* Is mobile ke custom orders (track page wala hi data) */
function wOrders_(mobile) {
  if (!/^[6-9]\d{9}$/.test(mobile)) return [];
  const custom = {}; rows_(customSheet_()).forEach(function (r) { custom[str_(r[0])] = r; });
  return rows_(sheet_('Orders', ORDER_HEAD)).filter(function (x) { return mob_(x[3]) === mobile; }).reverse().slice(0, 100).map(function (x) {
    const c = custom[String(x[1])];
    return { id: String(x[1]), time: iso_(x[0]), topic: str_(x[5]), slides: str_(x[7]), status: str_(x[13]) || 'New', ready: !!(c && str_(c[2])), price: c ? Number(c[1]) || 0 : 0 };
  });
}

/* ---------- admin: sabke balance + haath se jodna / kaatna ---------- */
function adminWallets_() {
  const rows = wRows_(), by = {};
  rows.forEach(function (r) {
    const e = str_(r[1]).toLowerCase(); if (!e) return;
    const x = by[e] || (by[e] = { email: e, mobile: mob_(r[2]), balance: 0, added: 0, spent: 0, bonus: 0, last: '' });
    const amt = wMoney_(r[4]), t = str_(r[3]);
    x.balance = wMoney_(r[5]); x.last = iso_(r[0]); if (mob_(r[2])) x.mobile = mob_(r[2]);
    if (t === 'Purchase') x.spent = wMoney_(x.spent - amt); else if (t === 'Bonus') x.bonus = wMoney_(x.bonus + amt); else if (t === 'Top-up') x.added = wMoney_(x.added + amt);
  });
  return { ok: true, bonus: WALLET_BONUS, wallets: Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return a.last < b.last ? 1 : -1; }),
    recent: rows.slice(-100).reverse().map(function (r) { return { time: iso_(r[0]), email: str_(r[1]), mobile: mob_(r[2]), type: str_(r[3]), amount: wMoney_(r[4]), balance: wMoney_(r[5]), ref: str_(r[6]), note: str_(r[7]) }; }) };
}
function adminWalletAdjust_(d) {
  const email = clip_(d.email, 120).toLowerCase(), amt = wMoney_(d.amount), note = clip_(d.note, 200);
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(email)) return { ok: false, error: 'Enter a valid email' };
  if (!amt || Math.abs(amt) > 100000) return { ok: false, error: 'Enter an amount (use minus to deduct)' };
  const prev = wRows_().filter(function (r) { return str_(r[1]).toLowerCase() === email; }).pop(), c = custRow_('', email);
  const mobile = mob_(d.phone) || (prev ? mob_(prev[2]) : '') || (c ? mob_(c[0]) : '');
  if (wBalance_(email) + amt < 0) return { ok: false, error: 'Balance cannot go below ₹0' };
  wAdd_(email, mobile, 'Admin', amt, 'admin', note || (amt > 0 ? 'Added by admin' : 'Deducted by admin'));
  return adminWallets_();
}
function walletAdmin_(a, d) {
  switch (a) {
    case 'adminWallets': return adminWallets_();
    case 'adminWalletAdjust': return withLock_(function () { return adminWalletAdjust_(d); });
  }
  return null;
}
