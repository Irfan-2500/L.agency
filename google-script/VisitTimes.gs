/* =====================================================================
   VISIT TIMES — kis din, kis time par website par visit aaya (Admin → Analytics)
   1) Apps Script mein NAYI file "VisitTimes" banakar ye poora code paste karein.
   2) Store.gs mein  case 'adminStats'  wali line ke theek neeche ye ek line daalein:
          case 'adminVisitTimes': return adminVisitTimes_(d);
   3) Deploy → Manage deployments → Edit (pencil) → Version: New version → Deploy.
   Device model + IP (Store.gs): VISIT_HEAD ke aakhir mein 'Model', 'IP' aur addVisit_ ki appendRow mein
   os ke baad  clip_(d.model, 60), clip_(d.ip, 45)  (api/hit.js ye dono bhejta hai).
   ===================================================================== */
function adminVisitTimes_(d) {
  const tz = 'Asia/Kolkata', fmt = function (t, f) { return Utilities.formatDate(t, tz, f); };
  const day = /^\d{4}-\d{2}-\d{2}$/.test(String((d && d.day) || '')) ? String(d.day) : fmt(new Date(), 'yyyy-MM-dd');
  const sh = visitSheet_(), last = sh.getLastRow();
  const hours = [], seen = {}, list = [];
  for (let h = 0; h < 24; h++) hours.push({ v: 0, u: {} });
  // Sheet mein nayi rows neeche hoti hain: neeche se upar 5000-5000 rows padho, us din se pehle ki row mile to ruk jao
  let end = last, done = false;
  while (!done && end > 1 && last - end < 200000) {
    const start = Math.max(2, end - 4999), rows = sh.getRange(start, 1, end - start + 1, Math.min(12, sh.getMaxColumns())).getValues();
    for (let i = rows.length - 1; i >= 0; i--) {
      const r = rows[i]; if (!(r[0] instanceof Date)) continue;
      const k = fmt(r[0], 'yyyy-MM-dd');
      if (k < day) { done = true; break; }
      if (k > day) continue;
      const h = +fmt(r[0], 'H');
      hours[h].v++; hours[h].u[r[1]] = 1; seen[r[1]] = 1;
      if (list.length < 500) list.push({ t: fmt(r[0], 'HH:mm:ss'), who: String(r[1]).slice(-4).toUpperCase(), page: String(r[2] || '/'), src: String(r[3] || ''),
        place: [r[6], r[4] === 'IN' ? r[5] : r[4]].filter(function (x) { return String(x || '').trim(); }).join(', '), device: String(r[7] || ''), browser: String(r[8] || ''), os: String(r[9] || ''), model: String(r[10] || ''), ip: String(r[11] || '') });
    }
    end = start - 1;
  }
  return { ok: true, day: day, visitors: Object.keys(seen).length,
    hours: hours.map(function (h) { return { visits: h.v, visitors: Object.keys(h.u).length }; }), list: list };
}
