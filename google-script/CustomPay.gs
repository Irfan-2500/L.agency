/* =====================================================================
   CUSTOM ORDER → PAYMENT → DOWNLOAD  (Track Order page)
   Admin → Orders → har order par "Final PPT" upload + daam
     → order "Done" ho jata hai, customer Track page par 10 slide ka demo dekhta hai
     → Razorpay QR / button se pay karta hai → "Order complete" + PPT download
   QR hamesha asli UPI QR (upi://pay…) hota hai, scan karte hi PhonePe / GPay / Paytm mein amount bhara hua khulta hai:
     1) Razorpay "QR Codes" chalu ho → Razorpay ka UPI QR, payment hote hi apne aap download
     2) warna apni UPI ID (Settings sheet: upiId, upiName) ka QR → customer UTR daalta hai
        → admin Orders mein status "Paid" kare (ya Settings: upiInstant = Yes) → download khul jata hai
     (Razorpay Payment Link ka QR ab nahi banta: wo rzp.io link kholta tha, "You are leaving PhonePe")
   Sheet: CustomPPTs · Files → Drive folder "Lakshay Agency - Custom PPT Delivery"
   Code.gs mein sirf 2 line judti hain:
     doPost():  if (String(d.action || '').indexOf('custom') === 0) return json_(customPublic_(d));
     admin_():  const y = adminCustom_(a, d); if (y) return y;
   ===================================================================== */
const CUSTOM_HEAD = ['Order #', 'Price (₹)', 'File (Drive ID)', 'File name', 'Slides', 'Demo slides (ek line = ek image)', 'Updated', 'Payment ID', 'Razorpay order / QR', 'Amount paid (₹)', 'Paid at', 'Locked slides (blur photo)', 'Customer UTR (UPI ID se)', 'UTR kab', 'ZIP ke andar ki files (naam|slides)'];
const CUSTOM_FOLDER = 'Lakshay Agency - Custom PPT Delivery';
const CUSTOM_DEMO = 10;            // customer kitni slides free mein dekh sakta hai
const CUSTOM_UPI = { id: '7290933116@ybl', name: 'MOHAMMAD IRFAN' };   // Settings sheet mein upiId / upiName ho to wo chalega
const CUSTOM_ORIGINS = /^https:\/\/(www\.)?pptstore\.in$|^https:\/\/[\w-]+\.vercel\.app$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;   // in website se seedha Drive upload
const CUSTOM_LOCK = 300;           // baaki slides ki dhundhli (blur) photo, Track page par lock ke saath

function customSheet_() { return sheet_('CustomPPTs', CUSTOM_HEAD); }
function customFolder_() {
  const id = props_().getProperty('CUSTOM_FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { } }
  const f = DriveApp.createFolder(CUSTOM_FOLDER);
  props_().setProperty('CUSTOM_FOLDER_ID', f.getId());
  return f;
}
function customObj_(r) {
  const refs = slideList_(r[5]), lockRefs = slideList_(r[11]);
  return { row: r.row, id: str_(r[0]), price: Number(r[1]) || 0, file: str_(r[2]), fileName: str_(r[3]), slides: Number(r[4]) || 0,
    refs: refs, demo: refs.map(imgUrl_), updated: iso_(r[6]), payment: str_(r[7]), ref: str_(r[8]), paid: Number(r[9]) || 0, paidAt: iso_(r[10]),
    lockRefs: lockRefs, locked: lockRefs.map(imgUrl_), utr: str_(r[12]), utrAt: iso_(r[13]), parts: customPartList_(r[14]) };
}
/* ZIP ke andar ki PPT list: har line "naam|slides" */
function customPartList_(v) {
  return String(v || '').split('\n').map(function (x) { const i = x.lastIndexOf('|'); return i < 0 ? { name: x.trim(), slides: 0 } : { name: x.slice(0, i).trim(), slides: Number(x.slice(i + 1)) || 0 }; })
    .filter(function (x) { return x.name; });
}
const customPartStr_ = parts => parts.map(function (x) { return x.name + '|' + (x.slides || 0); }).join('\n');
/* Purani ZIP (list save nahi hui thi): Drive se sirf ZIP ka aakhri hissa padh kar andar ki PPT / PDF ke naam */
function customZipNames_(fileId) {
  const tok = ScriptApp.getOAuthToken(), url = 'https://www.googleapis.com/drive/v3/files/' + fileId + '?alt=media&supportsAllDrives=true';
  const total = DriveApp.getFileById(fileId).getSize(), get = function (start, len) {
    const r = UrlFetchApp.fetch(url, { headers: { Authorization: 'Bearer ' + tok, Range: 'bytes=' + start + '-' + (start + len - 1) }, muteHttpExceptions: true });
    if (r.getResponseCode() >= 300) throw new Error('ZIP read ' + r.getResponseCode());
    return r.getContent();
  };
  const tl = Math.min(total, 262144), base = total - tl, tail = get(base, tl);
  const u8 = function (b, i) { return b[i] & 255; }, u16 = function (b, i) { return u8(b, i) + u8(b, i + 1) * 256; }, u32 = function (b, i) { return u16(b, i) + u16(b, i + 2) * 65536; };
  const u64 = function (b, i) { return u32(b, i) + u32(b, i + 4) * 4294967296; };
  let e = -1; for (let i = tail.length - 22; i >= 0; i--) if (u32(tail, i) === 0x06054b50) { e = i; break; }
  if (e < 0) return [];
  let cdSize = u32(tail, e + 12), cdOff = u32(tail, e + 16);
  if (cdOff === 0xffffffff || cdSize === 0xffffffff) {
    const L = e - 20; if (L < 0 || u32(tail, L) !== 0x07064b50) return [];
    const z = u64(tail, L + 8), rec = z >= base ? tail.slice(z - base, z - base + 56) : get(z, 56);
    cdSize = u64(rec, 40); cdOff = u64(rec, 48);
  }
  const cd = cdOff >= base ? tail.slice(cdOff - base, cdOff - base + cdSize) : get(cdOff, cdSize), out = [];
  for (let p = 0; p + 46 <= cd.length && u32(cd, p) === 0x02014b50;) {
    const nl = u16(cd, p + 28), xl = u16(cd, p + 30), cl = u16(cd, p + 32);
    const name = Utilities.newBlob(cd.slice(p + 46, p + 46 + nl)).getDataAsString('UTF-8');
    if (!/\/$/.test(name) && !/(^|\/)(__MACOSX|\.)/.test(name) && /\.(pptx?|pdf)$/i.test(name)) out.push({ name: name.split('/').pop(), slides: 0 });
    p += 46 + nl + xl + cl;
  }
  return out.sort(function (a, b) { return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }); });
}
function customParts_(c) {
  if (c.parts.length || !/\.zip$/i.test(c.fileName)) return c.parts;
  let parts = []; try { parts = customZipNames_(c.file); } catch (e) { console.error(e); }
  if (parts.length) { try { const sh = customSheet_(); if (!sh.getRange(1, 15).getValue()) sh.getRange(1, 15).setValue(CUSTOM_HEAD[14]).setFontWeight('bold').setBackground('#ede9fe'); sh.getRange(c.row, 15).setValue(customPartStr_(parts)); } catch (e) { } }
  return parts;
}
function customOf_(id) {
  return rows_(customSheet_()).filter(function (r) { return str_(r[0]) === String(id); }).map(customObj_)[0] || null;
}
function orderRow_(id) {
  return rows_(sheet_('Orders', ORDER_HEAD)).filter(function (x) { return String(x[1]) === String(id); })[0] || null;
}
const customDl_ = c => 'https://drive.google.com/uc?export=download&id=' + c.file;

/* ---------- admin ---------- */
function adminCustom_(a, d) {
  switch (a) {
    case 'adminCustomList': return { ok: true, items: rows_(customSheet_()).map(customObj_), payments: payOn_() };
    case 'adminCustomStart': return adminCustomStart_(d);
    case 'adminCustomSave': return withLock_(function () { return adminCustomSave_(d); });
    case 'adminCustomRemove': return withLock_(function () { return adminCustomRemove_(d); });
    case 'adminCustomPdf': return adminCustomPdf_(d);
    case 'adminCustomFile': return adminCustomFile_(d);
  }
  return null;
}
/* Demo slides ke liye: PPTX → Google Slides → PDF (Google khud slides banata hai, badi PPT par bhi chalta hai).
   Browser is PDF ke pehle 10 page ki photo banata hai. PDF temporary hai, save ke baad hat jati hai. */
function inCustomFolder_(id) {
  try { const p = DriveApp.getFileById(id).getParents(), fid = customFolder_().getId(); while (p.hasNext()) if (p.next().getId() === fid) return true; } catch (e) { }
  return false;
}
function adminCustomPdf_(d) {
  const c = customOf_(clip_(d.id, 30));
  if (!c || !c.file) return { ok: false, error: 'This order has no PPT file' };
  if (/\.pdf$/i.test(c.fileName)) return { ok: true, pdf: c.file, keep: true };
  if (!/\.pptx?$/i.test(c.fileName)) return { ok: false, error: 'A demo can only be made from PPT / PPTX / PDF' };
  const tok = ScriptApp.getOAuthToken();
  const cp = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + c.file + '/copy?supportsAllDrives=true&fields=id', {
    method: 'post', contentType: 'application/json', payload: JSON.stringify({ name: 'tmp-demo-' + c.id, mimeType: 'application/vnd.google-apps.presentation', parents: [customFolder_().getId()] }),
    headers: { Authorization: 'Bearer ' + tok }, muteHttpExceptions: true });
  if (cp.getResponseCode() >= 300) return { ok: false, error: 'Google could not convert the PPT (code ' + cp.getResponseCode() + ')' };
  const gid = JSON.parse(cp.getContentText()).id;
  try {
    const ex = UrlFetchApp.fetch('https://docs.google.com/presentation/d/' + gid + '/export/pdf', { headers: { Authorization: 'Bearer ' + tok }, muteHttpExceptions: true });
    if (ex.getResponseCode() >= 300) return { ok: false, error: 'Could not create PDF (code ' + ex.getResponseCode() + ')' };
    const f = customFolder_().createFile(ex.getBlob().setName('Order ' + c.id + ' - demo.pdf'));
    return { ok: true, pdf: f.getId(), size: f.getSize() };
  } finally { try { DriveApp.getFileById(gid).setTrashed(true); } catch (e) { } }
}
function adminCustomFile_(d) {
  const id = clip_(d.file, 100);
  if (!/^[\w-]{10,100}$/.test(id) || !inCustomFolder_(id)) return { ok: false, error: 'File not found' };
  const start = Math.max(0, Number(d.start) || 0), len = Math.min(8 * 1048576, Math.max(1, Number(d.len) || 1048576));
  const res = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + id + '?alt=media&supportsAllDrives=true', {
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), Range: 'bytes=' + start + '-' + (start + len - 1) }, muteHttpExceptions: true });
  const code = res.getResponseCode();
  if (code === 416) return { ok: true, data: '', total: DriveApp.getFileById(id).getSize() };
  if (code >= 300) return { ok: false, error: 'Could not read file (code ' + code + ')' };
  const total = Number((String(header_(res, 'Content-Range') || '').split('/')[1])) || DriveApp.getFileById(id).getSize();
  return { ok: true, data: Utilities.base64Encode(res.getBlob().getBytes()), total: total };
}
function adminCustomStart_(d) {
  const name = clip_(d.name, 200), ext = (name.split('.').pop() || '').toLowerCase(), size = Number(d.size) || 0;
  if (PPT_EXT.indexOf(ext) < 0) return { ok: false, error: 'Only PPT, PPTX, PDF or ZIP files' };
  if (size < 1 || size > MAX_FILE_MB * 1048576) return { ok: false, error: 'File is empty or larger than ' + MAX_FILE_MB + ' MB' };
  // origin (pptstore.in) mile to Drive is website ko seedha upload karne deta hai (browser → Drive, Script beech mein nahi = bahut tez)
  const origin = CUSTOM_ORIGINS.test(String(d.origin || '')) ? String(d.origin) : '';
  const headers = { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'X-Upload-Content-Length': String(size), 'X-Upload-Content-Type': clip_(d.mime, 100) || 'application/octet-stream' };
  if (origin) headers.Origin = origin;
  const res = UrlFetchApp.fetch(DRIVE_INIT, {
    method: 'post', contentType: 'application/json; charset=UTF-8',
    payload: JSON.stringify({ name: 'Order ' + clip_(d.id, 30) + ' - ' + name, parents: [customFolder_().getId()] }),
    headers: headers, muteHttpExceptions: true, followRedirects: false
  });
  const loc = header_(res, 'Location');
  if (res.getResponseCode() !== 200 || !loc) return { ok: false, error: 'Drive upload did not start (code ' + res.getResponseCode() + ')' };
  return { ok: true, session: loc, direct: !!origin };
}
function adminCustomSave_(d) {
  const id = clip_(d.id, 30), order = orderRow_(id);
  if (!id || !order) return { ok: false, error: 'Order not found. Please refresh' };
  const price = Math.round(Number(d.price) * 100) / 100;
  if (!(price >= 1)) return { ok: false, error: 'Price must be at least ₹1' };
  const sh = customSheet_(), old = customOf_(id);
  if (old && old.payment) return { ok: false, error: 'This order is already paid, the PPT can no longer be changed' };
  const file = clip_(d.file, 100) || (old ? old.file : '');
  if (!/^[\w-]{10,100}$/.test(file)) return { ok: false, error: 'Please upload a PPT / PDF file' };
  let f; try { f = DriveApp.getFileById(file); } catch (e) { return { ok: false, error: 'File not found in Drive, please upload again' }; }
  const refs = Array.isArray(d.refs) ? d.refs.map(cleanRef_).filter(String).slice(0, CUSTOM_DEMO) : (old ? old.refs : []);
  const lock = Array.isArray(d.lock) ? d.lock.map(cleanRef_).filter(String).slice(0, CUSTOM_LOCK) : (old && (file === old.file) ? old.lockRefs : []);
  if (old) {
    trashDrive_(old.refs.filter(function (x) { return refs.indexOf(x) < 0; }));
    trashDrive_(old.lockRefs.filter(function (x) { return lock.indexOf(x) < 0; }));
    if (old.file && old.file !== file) { try { DriveApp.getFileById(old.file).setTrashed(true); } catch (e) { } }
  }
  const parts = Array.isArray(d.parts) ? d.parts.slice(0, 200).map(function (x) { return { name: safe_(clip_(String((x && x.name) || '').replace(/[|\n]/g, ' '), 200)), slides: Math.max(0, Math.round(Number(x && x.slides) || 0)) }; }).filter(function (x) { return x.name; })
    : (old && file === old.file ? old.parts : []);
  const vals = [safe_(id), price, file, safe_(clip_(d.fileName, 200) || f.getName()), Math.max(0, Math.round(Number(d.slides) || 0)), refs.join('\n'), new Date(), '', '', '', '', lock.join('\n'), '', '', customPartStr_(parts)];
  const tmp = clip_(d.tmp, 100);                        // demo ke liye bani temporary PDF hatao
  if (tmp && tmp !== file && inCustomFolder_(tmp)) { try { const tf = DriveApp.getFileById(tmp); if (/ - demo\.pdf$/.test(tf.getName())) tf.setTrashed(true); } catch (e) { } }
  [12, 13, 14, 15].forEach(function (k) { if (!sh.getRange(1, k).getValue()) sh.getRange(1, k).setValue(CUSTOM_HEAD[k - 1]).setFontWeight('bold').setBackground('#ede9fe'); });
  if (old) sh.getRange(old.row, 1, 1, vals.length).setValues([vals]);
  else sh.appendRow(vals);
  // PPT ready → order "Done" (customer ko Track page par pay ka option dikhe)
  const st = String(order[13] || 'New');
  if (st === 'New' || st === 'In Progress' || st === '') sheet_('Orders', ORDER_HEAD).getRange(order.row, 14).setValue('Done');
  return { ok: true, item: customOf_(id), status: (st === 'New' || st === 'In Progress' || st === '') ? 'Done' : st };
}
function adminCustomRemove_(d) {
  const c = customOf_(clip_(d.id, 30));
  if (!c) return { ok: true };
  if (c.payment) return { ok: false, error: 'Payment is already done, this cannot be removed' };
  trashDrive_(c.refs); trashDrive_(c.lockRefs);
  if (c.file) { try { DriveApp.getFileById(c.file).setTrashed(true); } catch (e) { } }
  customSheet_().deleteRow(c.row);
  return { ok: true };
}

/* ---------- website (Track page) ---------- */
function customPublic_(d) {
  switch (d.action) {
    case 'customTrack': return customTrack_(d);
    case 'customPayOrder': return customPayOrder_(d);
    case 'customPayVerify': return customPayVerify_(d);
    case 'customPayQr': return customPayQr_(d);
    case 'customPayStatus': return customPayStatus_(d);
    case 'customPayUtr': return customPayUtr_(d);
  }
  return { ok: false, error: 'Unknown action' };
}
/* order number + mobile dono milein tabhi kuch milta hai */
function customFind_(d) {
  const t = trackOrder_(d);
  if (!t.ok) return { t: t };
  return { t: t, c: customOf_(t.id), order: orderRow_(t.id) };
}
function customTrack_(d) {
  const x = customFind_(d), t = x.t, c = x.c;
  if (!t.ok || !c || !c.file) return t;
  if (t.status === 'Paid') { if (!c.payment) customAdminPaid_(t, c); t.download = customDl_(c); }   // pay ho gaya (online ya admin ne Paid kiya)
  else if (t.status === 'Done') t.ppt = { price: c.price, slides: c.slides, demo: c.demo.slice(0, CUSTOM_DEMO), locked: c.locked, type: (c.fileName.split('.').pop() || '').toLowerCase(), payments: payOn_() };
  if (t.ppt && c.utr) t.ppt.utr = c.utr;                                      // UTR bhej chuka: "check ho raha hai" dikhe
  if (t.download) { t.fileName = c.fileName; t.paymentId = c.payment; }
  if (t.ppt || t.download) { const parts = customParts_(c); if (parts.length > 1) { if (t.ppt) t.ppt.parts = parts; else t.parts = parts; } }   // ZIP: andar ki PPT list
  return t;
}
/* Admin ne Orders mein khud "Paid" kiya (UPI ID wala payment): file share karo aur UTR ko payment ID bana do, ek hi baar */
function customAdminPaid_(t, c) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const n = customOf_(t.id); if (!n || n.payment) { if (n) c.payment = n.payment; return; }
    const pid = n.utr ? 'UTR ' + n.utr : 'ADMIN';
    customSheet_().getRange(n.row, 8, 1, 4).setValues([[pid, n.utr ? 'upi' : 'admin', n.price, new Date()]]);
    try { DriveApp.getFileById(n.file).setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { console.error(e); }
    c.payment = pid;
  } finally { lock.releaseLock(); }
}
/* Apni UPI ID: Settings sheet (upiId / upiName) warna CUSTOM_UPI */
function customUpi_() {
  let s = {}; try { s = settings_(); } catch (e) { }
  const id = String(s.upiId || CUSTOM_UPI.id).trim(), name = String(s.upiName || CUSTOM_UPI.name).trim();
  return /^[\w.-]{2,}@[a-z][a-z0-9.]+$/i.test(id) ? { id: id, name: name || 'PPT Store', instant: yes_(s.upiInstant || '') } : null;
}
/* upi://pay intent: koi bhi UPI app scan / tap karte hi khulta hai, amount fixed. tn mein order number (UTR milane mein aasani) */
function customUpiLink_(u, rupees, orderId) {
  const enc = v => encodeURIComponent(v).replace(/%40/g, '@');
  return 'upi://pay?pa=' + enc(u.id) + '&pn=' + enc(u.name) + '&am=' + Number(rupees).toFixed(2) + '&cu=INR&tn=' + enc('PPT Store Order ' + orderId);
}
/* UPI UTR / RRN: 1st digit = saal ka aakhri digit, agle 3 = saal ka din. Aaj ya kal ki honi chahiye (purani UTR nahi chalegi) */
function customUtrDateOk_(utr) {
  const tz = 'Asia/Kolkata';
  return [0, -86400000].some(function (ms) { const t = new Date(Date.now() + ms);
    return utr.slice(0, 4) === Utilities.formatDate(t, tz, 'yy').slice(1) + ('00' + Utilities.formatDate(t, tz, 'D')).slice(-3); });
}
/* Customer ne apni UPI ID par pay karke 12 digit UTR bheji */
function customPayUtr_(d) {
  const r = customReady_(d); if (!r.ok || r.paid) return r;
  const utr = String(d.utr || '').replace(/\s+/g, '');
  if (!/^\d{12}$/.test(utr)) return { ok: false, error: 'Please enter the 12-digit UTR (you can find it in your payment app History).' };
  if (!customUpi_()) return { ok: false, error: 'UPI payment is currently unavailable. Please message us on WhatsApp.' };
  const x = r.x, u = customUpi_();
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  let c;
  try {
    const used = rows_(customSheet_()).some(function (row) { return str_(row[0]) !== String(x.t.id) && (str_(row[12]) === utr || str_(row[7]) === 'UTR ' + utr); });
    if (used) return { ok: false, error: 'This UTR has already been used for another order. Please enter the UTR for this payment.' };
    c = customOf_(x.t.id);
    if (c.utr !== utr) customSheet_().getRange(c.row, 13, 1, 2).setValues([[utr, new Date()]]);
  } finally { lock.releaseLock(); }
  const dateOk = customUtrDateOk_(utr), o = x.order;
  if (u.instant && dateOk) return customPaid_(x, 'UTR ' + utr, 'upi', Math.round(c.price * 100));
  if (c.utr !== utr) mail_('🔎 UPI check karo — ₹' + c.price + ' — Order #' + x.t.id,
    table_([['Order', '#' + esc_(x.t.id)], ['Customer', esc_(o ? str_(o[2]) : '')], ['Mobile', esc_(o ? mob_(o[3]) : '')], ['PPT', esc_(x.t.topic), true], ['Amount', '₹' + c.price],
      ['UTR', esc_(utr) + (dateOk ? '' : ' ⚠️ date aaj / kal ki nahi lagti')], ['Kya karein', 'Apne UPI app mein ye UTR aur amount milao. Paise aa gaye hon to Admin → Orders mein status "Paid" karo. Customer ke Track page par download apne aap khul jayega.']]));
  return { ok: true, paid: false, pending: true, utr: utr };
}
function customReady_(d) {
  const x = customFind_(d);
  if (!x.t.ok) return x.t;
  if (!x.c || !x.c.file) return { ok: false, error: 'The PPT is not ready yet.' };
  if (x.t.status === 'Paid') return { ok: true, paid: true, download: customDl_(x.c), paymentId: x.c.payment };
  if (x.t.status !== 'Done') return { ok: false, error: 'Payment for this order is not available yet.' };
  if (!payOn_()) return { ok: false, error: 'Online payment is currently unavailable. Please contact us on WhatsApp.' };
  return { ok: true, x: x };
}
function customPayOrder_(d) {
  const r = customReady_(d); if (!r.ok || r.paid) return r;
  const t = r.x.t, c = r.x.c, o = r.x.order;
  try {
    const ro = rzp_('orders', { amount: Math.round(c.price * 100), currency: 'INR', receipt: 'cu_' + t.id + '_' + Date.now(), notes: { custom: t.id, name: str_(o[2]), phone: mob_(o[3]) } });
    return { ok: true, key: rzpKeys_().id, amount: ro.amount, rzpOrderId: ro.id, prefill: { name: str_(o[2]), contact: mob_(o[3]) }, title: 'Order #' + t.id + ' — ' + t.topic };
  } catch (e) { return { ok: false, error: 'Could not start payment: ' + e.message }; }
}
function customPayVerify_(d) {
  const r = customReady_(d); if (!r.ok || r.paid) return r;
  const o = String(d.razorpay_order_id || ''), p = String(d.razorpay_payment_id || ''), s = String(d.razorpay_signature || '');
  if (!o || !p || hex_(Utilities.computeHmacSha256Signature(o + '|' + p, rzpKeys_().secret)) !== s) return { ok: false, error: 'Payment could not be verified. If money was deducted, please message us on WhatsApp.' };
  let ro; try { ro = rzp_('orders/' + encodeURIComponent(o)); } catch (e) { return { ok: false, error: 'Could not check the payment. Please message us on WhatsApp with your payment ID: ' + p }; }
  if (String((ro.notes || {}).custom) !== String(r.x.t.id)) return { ok: false, error: 'This payment does not belong to this order.' };
  return customPaid_(r.x, p, o, Number(ro.amount_paid || ro.amount) || 0);
}
/* Razorpay QR: amount fixed, ek baar chalne wala, 30 min tak. Wahi QR dobara mile (har refresh par naya nahi) */
function customPayQr_(d) {
  const r = customReady_(d); if (!r.ok || r.paid) return r;
  const t = r.x.t, c = r.x.c, amount = Math.round(c.price * 100), cache = CacheService.getScriptCache(), key = 'cqr2_' + t.id + '_' + amount;
  const hit = cache.get(key); if (hit) return Object.assign({ ok: true }, JSON.parse(hit));
  let out;
  try {
    if (cache.get('cqr_off')) throw new Error('Razorpay QR Codes disabled');      // pichhli baar fail hua: 6 ghante seedha UPI ID wala QR
    const q = rzp_('payments/qr_codes', { type: 'upi_qr', name: 'PPT Store', usage: 'single_use', fixed_amount: true, payment_amount: amount,
      description: 'Order #' + t.id, close_by: Math.floor(Date.now() / 1000) + 1800, notes: { custom: t.id } });
    out = { qrId: q.id, image: q.image_url, amount: amount };
  } catch (e) {
    /* Razorpay account mein "QR Codes" feature band ho to: apni UPI ID ka QR (upi://pay, amount bhara hua).
       Pehle yahan Payment Link (rzp.io) ka QR tha — wo PhonePe mein "You are leaving PhonePe" dikhata tha. */
    if (!cache.get('cqr_off')) cache.put('cqr_off', '1', 21600);
    const u = customUpi_();
    if (!u) return { ok: false, noQr: true, error: 'Could not create QR code: ' + e.message };
    return { ok: true, upi: customUpiLink_(u, c.price, t.id), upiId: u.id, upiName: u.name, amount: amount, utr: c.utr || '' };
  }
  cache.put(key, JSON.stringify(out), 1500);
  return Object.assign({ ok: true }, out);
}
/* Track page har 4 sec poochta hai: QR se payment aaya? */
function customPayStatus_(d) {
  const r = customReady_(d); if (!r.ok || r.paid) return r;
  const qrId = String(d.qrId || '');
  if (/^plink_\w+$/.test(qrId)) {
    try {
      const pl = rzp_('payment_links/' + qrId);
      if (String((pl.notes || {}).custom) !== String(r.x.t.id)) return { ok: false, error: 'This link does not belong to this order.' };
      const pays = (pl.payments || []).filter(function (x) { return x.status === 'captured'; });
      if (pl.status !== 'paid' || Number(pl.amount_paid) < Math.round(r.x.c.price * 100) || !pays.length) return { ok: true, paid: false };
      return customPaid_(r.x, pays[0].payment_id, qrId, Number(pl.amount_paid) || 0);
    } catch (e) { return { ok: true, paid: false }; }
  }
  if (!/^qr_\w+$/.test(qrId)) return { ok: true, paid: false };
  try {
    const q = rzp_('payments/qr_codes/' + qrId);
    if (String((q.notes || {}).custom) !== String(r.x.t.id)) return { ok: false, error: 'This QR code does not belong to this order.' };
    const list = rzp_('payments/qr_codes/' + qrId + '/payments').items || [];
    const p = list.filter(function (x) { return x.status === 'captured' && Number(x.amount) >= Math.round(r.x.c.price * 100); })[0];
    if (!p) return { ok: true, paid: false };
    return customPaid_(r.x, p.id, qrId, Number(p.amount) || 0);
  } catch (e) { return { ok: true, paid: false }; }
}
function customPaid_(x, paymentId, ref, paise) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  let c;
  try {
    c = customOf_(x.t.id);
    if (!c.payment) {
      customSheet_().getRange(c.row, 8, 1, 4).setValues([[paymentId, ref, paise / 100, new Date()]]);
      const o = orderRow_(x.t.id); if (o) sheet_('Orders', ORDER_HEAD).getRange(o.row, 14).setValue('Paid');
      try { DriveApp.getFileById(c.file).setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { console.error(e); }
      bust_();
      mail_('💰 Custom PPT paid — ₹' + (paise / 100) + ' — Order #' + x.t.id,
        table_([['Order', '#' + esc_(x.t.id)], ['Customer', esc_(o ? str_(o[2]) : '')], ['Mobile', esc_(o ? mob_(o[3]) : '')], ['PPT', esc_(x.t.topic), true], ['Amount', '₹' + (paise / 100)], ['Payment ID', esc_(paymentId)]]));
      c.payment = paymentId;
    }
  } finally { lock.releaseLock(); }
  return { ok: true, paid: true, download: customDl_(c), paymentId: c.payment, fileName: c.fileName };
}
