/* =====================================================================
   STATUS NOTE — Admin order par customer ke liye ek chhota sa note likhe
   (jaise "Cancel ka reason" ya "In Progress kyu ruka hai"). Customer ko
   Track page par order status ke saath ye note dikhta hai.
   Note "Orders" sheet ke 15th column ("Note for customer") mein rehta hai.

   Live project mein ye code Store.gs ke aakhir mein (ya alag file) rakhein. Routing —
     adminCustom_   → case 'adminOrderNotes':   return adminOrderNotes_();
                      case 'adminOrderNoteSet': return withLock_(function () { return adminOrderNoteSet_(d); });
     customPublic_  → case 'customNote':        return customNote_(d);
   ===================================================================== */
const NOTE_COL = 15;
function noteSheet_() {
  const sh = sheet_('Orders', ORDER_HEAD);
  if (!str_(sh.getRange(1, NOTE_COL).getValue())) sh.getRange(1, NOTE_COL).setValue('Note for customer').setFontWeight('bold');
  return sh;
}

/* Admin: saare orders ke notes → { "Order #": "note" } */
function adminOrderNotes_() {
  const notes = {};
  rows_(noteSheet_()).forEach(function (r) { const n = str_(r[NOTE_COL - 1]); if (n) notes[String(r[1])] = n; });
  return { ok: true, notes: notes };
}

/* Admin: ek order ka note save / hatana (khaali = hata do) */
function adminOrderNoteSet_(d) {
  const sh = noteSheet_(), row = Number(d.row);
  if (!(row >= 2 && row <= sh.getLastRow())) return { ok: false, error: 'Order not found' };
  if (String(sh.getRange(row, 2).getValue()) !== String(d.id)) return { ok: false, error: 'Sheet changed — please refresh' };
  const note = clip_(d.note, 500);
  sh.getRange(row, NOTE_COL).setValue(note ? safe_(note) : '');
  return { ok: true, note: note };
}

/* Track page: order number + mobile sahi ho to us order ka note */
function customNote_(d) {
  const t = trackOrder_(d); if (!t.ok) return t;
  const o = orderRow_(t.id);
  return { ok: true, id: t.id, status: t.status, note: o ? str_(o[NOTE_COL - 1]) : '' };
}
