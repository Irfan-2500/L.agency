<?php
/* UPI checkout, step 2: customer ne pay kar diya, UTR / screenshot bheja. Admin verify karke link bhejega. */
require dirname(__DIR__) . '/includes/bootstrap.php';
api_start();
rate_limit('upi-confirm', 10, 600);

$id = (int)($_POST['orderId'] ?? 0);
$phone = clean_phone($_POST['phone'] ?? '');
$utr = preg_replace('/\s+/', '', clean($_POST['utr'] ?? '', 40));
if (!preg_match('/^\d{12}$/', $utr)) json_err('Please enter the 12-digit UTR (you can find it in your payment app history).');

$o = q("SELECT * FROM orders WHERE id=? AND method='upi'", [$id])->fetch();
if (!$o || $o['phone'] !== $phone) json_err('Order not found. Please refresh the page and try again.', 404);
if ($o['status'] === 'paid') json_out(['ok' => true, 'status' => 'paid', 'orderId' => $id, 'email' => $o['email'], 'links' => order_links($o)]);
if ($o['status'] === 'rejected') json_err('This order has been rejected. Please contact us on WhatsApp.');
// Ek UTR = ek hi order. Purani / kisi aur ki UTR dobara use nahi ho sakti
if (q('SELECT id FROM orders WHERE utr=? AND id<>? LIMIT 1', [$utr, $id])->fetchColumn())
    json_err('This UTR has already been used. Please enter the UTR for this payment.');

$proof = $o['proof'];
$pf = files_list('proof');
if ($pf) {
    $f = $pf[0];
    $info = $f['error'] === UPLOAD_ERR_OK && $f['size'] <= 8 * 1048576 ? @getimagesize($f['tmp_name']) : false;
    $ext = [IMAGETYPE_JPEG => 'jpg', IMAGETYPE_PNG => 'png', IMAGETYPE_WEBP => 'webp'][$info[2] ?? 0] ?? null;
    if (!$ext) json_err('The screenshot must be a JPG/PNG image (up to 8 MB).');
    if (!is_dir(ROOT . '/storage/proofs')) mkdir(ROOT . '/storage/proofs', 0755, true);
    $proof = rand_name($ext);
    move_uploaded_file($f['tmp_name'], ROOT . '/storage/proofs/' . $proof);
}
q("UPDATE orders SET status='review', utr=?, proof=? WHERE id=?", [$utr, $proof, $id]);
notify_admin('🔔 UPI payment check karo — Order #' . $id . ' — ₹' . ($o['amount'] / 100), ['Name' => $o['name'], 'Phone' => $o['phone'], 'Email' => $o['email'], 'UTR' => $utr . (utr_date_ok($utr, $o['created_at']) ? '' : ' ⚠️ date match nahi (purani UTR ho sakti hai)'), 'Screenshot' => $proof ? 'Haan' : 'Nahi']);
if (!upi_instant()) json_out(['ok' => true, 'status' => 'review', 'orderId' => $id]);

// UTR ke saath turant download. Admin baad mein check karke Paid / Reject karega (Reject = download band).
$o['status'] = 'review';
$links = order_links($o);
cust_login($o['phone']);   // seedha "My PPTs" download page khule
if ($o['email'] !== '') {
    $li = implode('', array_map(fn($l) => '<li style="margin:8px 0"><a href="' . e($l['url']) . '">' . e($l['title']) . ' — Download</a></li>', $links));
    send_mail($o['email'], 'Your PPT download — Order #' . $id, '<div style="font-family:Arial,sans-serif;font-size:15px"><p>Hi ' . e($o['name']) . ',</p><p>Thank you! Download your PPT here:</p><ul>' . $li . '</ul><p>— ' . e($CFG['site']['name']) . '</p></div>');
}
json_out(['ok' => true, 'status' => 'review', 'orderId' => $id, 'email' => $o['email'], 'links' => $links]);
