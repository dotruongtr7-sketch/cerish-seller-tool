/**
 * Cerish Seller — máy chủ tài khoản + CRM, chạy trên Google Apps Script, dữ liệu nằm trong Google Sheet của chủ tool.
 *
 * Cài đặt: chạy hàm setup() một lần (cấp quyền), rồi Triển khai > Ứng dụng web:
 *   - Thực thi với tư cách: Tôi
 *   - Ai có quyền truy cập: Bất kỳ ai
 * Cấp quyền quản trị: mở Sheet, tab KhachHang, sửa ô "vai_tro" của tài khoản mình thành: admin
 *
 * File này không chứa bí mật nào. ID của Sheet nằm trong Script Properties.
 */
var TABS = {
  KhachHang: ['id', 'ngay_tao', 'sdt', 'email', 'ho_ten', 'ten_shop', 'nganh_hang', 'san_ban', 'cho_phep_lien_he', 'ngay_dong_y', 'vai_tro', 'trang_thai', 'ghi_chu', 'dang_nhap_cuoi', 'muoi', 'ma_bam'],
  SanPham: ['id', 'khach_id', 'ngay_tao', 'ngay_sua', 'ten', 'loai', 'san', 'gia_von', 'gia_ban', 'so_luong_thang', 'mo_ta'],
  PhienDangNhap: ['ma_bam', 'khach_id', 'het_han']
};
var SESSION_DAYS = 30;
var USER_STATUS = ['Mới', 'Đã gọi', 'Đang may mẫu', 'Đã chốt', 'Không phù hợp'];

function setup() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('SHEET_ID');
  var ss = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.create('Cerish Seller - Du lieu khach hang');
  if (!id) props.setProperty('SHEET_ID', ss.getId());
  Object.keys(TABS).forEach(function (name) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    if (sh.getLastRow() === 0) {
      sh.appendRow(TABS[name]);
      sh.setFrozenRows(1);
      sh.getRange(1, 1, 1, TABS[name].length).setFontWeight('bold').setBackground('#ffc93c');
    }
  });
  // Khai báo quyền gửi email (dùng cho "Quên mật khẩu") ngay lúc cấp quyền lần đầu.
  Logger.log('Còn gửi được ' + MailApp.getRemainingDailyQuota() + ' email hôm nay.');
  Logger.log('XONG. Sheet dữ liệu: ' + ss.getUrl());
}

function doGet() { return out_({ ok: true, name: 'Cerish Seller API' }); }

function doPost(e) {
  try {
    var q = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var fn = Object.prototype.hasOwnProperty.call(ACTIONS, q.action) ? ACTIONS[q.action] : null;
    if (!fn) return out_({ ok: false, error: 'Yêu cầu không hợp lệ.' });
    if (READ_ONLY[q.action]) return out_(fn(q));
    var lock = LockService.getScriptLock();
    lock.waitLock(15000);
    try { return out_(fn(q)); } finally { lock.releaseLock(); }
  } catch (err) {
    if (err && err.pub) return out_({ ok: false, error: err.pub, code: err.code || '' });
    console.error(err && err.stack || err);
    return out_({ ok: false, error: 'Máy chủ đang lỗi, bạn thử lại sau ít phút.' });
  }
}

var READ_ONLY = { me: 1, products: 1, adminData: 1 };
var ACTIONS = {
  register: function (q) {
    throttle_('reg', 40, 600);
    var phone = phone_(q.phone), email = email_(q.email), key = key_(q.key);
    var name = need_(q.name, 80, 'Bạn nhập họ tên giúp nhé.'), industry = need_(q.industry, 60, 'Bạn chọn ngành hàng giúp nhé.');
    if (q.agree !== true) fail_('Bạn cần đồng ý điều khoản để tạo tài khoản.');
    var plat = str_(q.platforms, 60), shop = str_(q.shop, 80);
    if (!shop && plat !== 'Chưa bán') fail_('Bạn nhập tên shop trên sàn giúp nhé.');
    var users = rows_('KhachHang');
    if (users.some(function (u) { return u.sdt === phone; })) fail_('Số điện thoại này đã có tài khoản. Bạn đăng nhập hoặc bấm Quên mật khẩu.');
    if (users.some(function (u) { return u.email === email; })) fail_('Email này đã có tài khoản.');
    var salt = rand_(), now = now_();
    var u = {
      id: 'KH' + rand_().slice(0, 10), ngay_tao: now, sdt: phone, email: email, ho_ten: name, ten_shop: shop, nganh_hang: industry,
      san_ban: plat, cho_phep_lien_he: q.contact === true ? 'có' : 'không', ngay_dong_y: now, vai_tro: 'seller', trang_thai: 'Mới',
      ghi_chu: '', dang_nhap_cuoi: now, muoi: salt, ma_bam: hash_(salt + key)
    };
    add_('KhachHang', u);
    return { ok: true, token: session_(u.id), user: pub_(u) };
  },
  login: function (q) {
    var phone = phone_(q.phone), key = key_(q.key), c = CacheService.getScriptCache(), ck = 'fail_' + phone, n = Number(c.get(ck) || 0);
    if (n >= 6) fail_('Sai quá nhiều lần. Bạn thử lại sau 15 phút hoặc bấm Quên mật khẩu.');
    var u = rows_('KhachHang').filter(function (x) { return x.sdt === phone; })[0];
    if (!u || hash_(u.muoi + key) !== u.ma_bam) { c.put(ck, String(n + 1), 900); fail_('Số điện thoại hoặc mật khẩu chưa đúng.'); }
    c.remove(ck);
    set_('KhachHang', u._r, { dang_nhap_cuoi: now_() });
    return { ok: true, token: session_(u.id), user: pub_(u) };
  },
  logout: function (q) {
    var h = hash_(String(q.token || ''));
    rows_('PhienDangNhap').forEach(function (s) { if (s.ma_bam === h) sheet_('PhienDangNhap').deleteRow(s._r); });
    return { ok: true };
  },
  me: function (q) { return { ok: true, user: pub_(auth_(q)) }; },
  forgot: function (q) {
    var phone = phone_(q.phone), email = email_(q.email);
    throttle_('fg_' + phone, 3, 900);
    var u = rows_('KhachHang').filter(function (x) { return x.sdt === phone && x.email === email; })[0];
    if (u) {
      var code = String(parseInt(rand_().slice(0, 8), 16) % 900000 + 100000);
      CacheService.getScriptCache().put('code_' + phone, JSON.stringify({ h: hash_(phone + code), n: 0 }), 900);
      MailApp.sendEmail(email, 'Mã đặt lại mật khẩu Cerish Seller', 'Mã của bạn là ' + code + '. Mã dùng được trong 15 phút.\nNếu bạn không yêu cầu, hãy bỏ qua email này.');
    }
    return { ok: true };
  },
  reset: function (q) {
    var phone = phone_(q.phone), key = key_(q.key), c = CacheService.getScriptCache(), raw = c.get('code_' + phone), bad = 'Mã chưa đúng hoặc đã hết hạn.';
    if (!raw) fail_(bad);
    var s = JSON.parse(raw);
    if (s.n >= 5) fail_(bad);
    if (hash_(phone + String(q.code || '').trim()) !== s.h) { s.n++; c.put('code_' + phone, JSON.stringify(s), 900); fail_(bad); }
    c.remove('code_' + phone); c.remove('fail_' + phone);
    var u = rows_('KhachHang').filter(function (x) { return x.sdt === phone; })[0];
    if (!u) fail_(bad);
    var salt = rand_();
    set_('KhachHang', u._r, { muoi: salt, ma_bam: hash_(salt + key), dang_nhap_cuoi: now_() });
    dropSessions_(u.id);
    return { ok: true, token: session_(u.id), user: pub_(u) };
  },
  setContact: function (q) {
    var u = auth_(q);
    u.cho_phep_lien_he = q.contact === true ? 'có' : 'không';
    set_('KhachHang', u._r, { cho_phep_lien_he: u.cho_phep_lien_he, ngay_dong_y: now_() });
    return { ok: true, user: pub_(u) };
  },
  deleteAccount: function (q) {
    var u = auth_(q);
    if (hash_(u.muoi + key_(q.key)) !== u.ma_bam) fail_('Mật khẩu chưa đúng.');
    ['SanPham', 'PhienDangNhap'].forEach(function (t) { purge_(t, function (r) { return r.khach_id === u.id; }); });
    purge_('KhachHang', function (r) { return r.id === u.id; });
    return { ok: true };
  },
  products: function (q) {
    var u = auth_(q), mine = function (r) { return r.khach_id === u.id; };
    return { ok: true, products: rows_('SanPham').filter(mine).map(clean_) };
  },
  // Tự lưu từ trang Tính giá bán: cùng tên + cùng sàn thì cập nhật, chưa có thì thêm mới.
  syncProduct: function (q) {
    var u = auth_(q), p = q.product || {}, name = str_(p.ten, 120).toLowerCase(), san = str_(p.san, 20);
    var old = rows_('SanPham').filter(function (r) { return r.khach_id === u.id && String(r.ten).toLowerCase() === name && (r.san === san || r.san === 'Cả hai'); })[0];
    var np = { id: old ? old.id : '', ten: p.ten, san: old ? old.san : san, gia_von: p.gia_von, gia_ban: p.gia_ban, loai: old ? old.loai : 'Chưa phân loại', mo_ta: old ? old.mo_ta : '', so_luong_thang: num_(p.so_luong_thang) || (old ? old.so_luong_thang : 0) };
    return ACTIONS.saveProduct({ token: q.token, product: np });
  },
  saveProduct: function (q) {
    var u = auth_(q), p = q.product || {}, all = rows_('SanPham').filter(function (r) { return r.khach_id === u.id; });
    var rec = {
      ngay_sua: now_(), ten: need_(p.ten, 120, 'Bạn nhập tên sản phẩm giúp nhé.'), loai: need_(p.loai, 60, 'Bạn chọn loại hàng giúp nhé.'), san: str_(p.san, 20),
      gia_von: num_(p.gia_von), gia_ban: num_(p.gia_ban), so_luong_thang: num_(p.so_luong_thang), mo_ta: str_(p.mo_ta, 400)
    };
    if (!rec.gia_von) fail_('Bạn nhập giá vốn giúp nhé.');
    var old = p.id ? all.filter(function (r) { return r.id === p.id; })[0] : null;
    if (p.id && !old) fail_('Không tìm thấy sản phẩm này.');
    if (old) { set_('SanPham', old._r, rec); rec.id = old.id; rec.ngay_tao = old.ngay_tao; }
    else {
      if (all.length >= 300) fail_('Tài khoản đã lưu tối đa 300 sản phẩm.');
      rec.id = 'SP' + rand_().slice(0, 10); rec.ngay_tao = rec.ngay_sua; rec.khach_id = u.id; add_('SanPham', rec);
    }
    rec.khach_id = u.id;
    return { ok: true, product: rec };
  },
  deleteProduct: function (q) {
    var u = auth_(q);
    purge_('SanPham', function (r) { return r.khach_id === u.id && r.id === q.id; });
    return { ok: true };
  },
  adminData: function (q) {
    admin_(q);
    return {
      ok: true, userStatus: USER_STATUS,
      users: rows_('KhachHang').map(function (u) { var o = clean_(u); delete o.muoi; delete o.ma_bam; return o; }),
      products: rows_('SanPham').map(clean_)
    };
  },
  adminUpdate: function (q) {
    admin_(q);
    var r = rows_('KhachHang').filter(function (x) { return x.id === q.id; })[0];
    if (!r) fail_('Không tìm thấy dòng này.');
    if (USER_STATUS.indexOf(q.status) < 0) fail_('Trạng thái không hợp lệ.');
    set_('KhachHang', r._r, { trang_thai: q.status, ghi_chu: str_(q.note, 1000) });
    return { ok: true };
  }
};

/* ---------- xác thực ---------- */
function auth_(q) {
  var h = hash_(String(q.token || '')), now = Date.now();
  var s = rows_('PhienDangNhap').filter(function (x) { return x.ma_bam === h && Number(x.het_han) > now; })[0];
  var u = s && rows_('KhachHang').filter(function (x) { return x.id === s.khach_id; })[0];
  if (!u) fail_('Phiên đăng nhập đã hết hạn. Bạn đăng nhập lại nhé.', 'AUTH');
  return u;
}
function admin_(q) { var u = auth_(q); if (String(u.vai_tro).trim().toLowerCase() !== 'admin') fail_('Bạn không có quyền xem mục này.'); return u; }
function session_(uid) {
  var t = rand_() + rand_(), now = Date.now();
  purge_('PhienDangNhap', function (s) { return Number(s.het_han) <= now; });
  add_('PhienDangNhap', { ma_bam: hash_(t), khach_id: uid, het_han: now + SESSION_DAYS * 864e5 });
  return t;
}
function dropSessions_(uid) { purge_('PhienDangNhap', function (s) { return s.khach_id === uid; }); }
function pub_(u) {
  return { id: u.id, phone: u.sdt, email: u.email, name: u.ho_ten, shop: u.ten_shop, industry: u.nganh_hang, contact: u.cho_phep_lien_he === 'có', admin: String(u.vai_tro).trim().toLowerCase() === 'admin' };
}
function throttle_(k, max, sec) {
  var c = CacheService.getScriptCache(), n = Number(c.get('t_' + k) || 0);
  if (n >= max) fail_('Hệ thống đang nhận nhiều yêu cầu, bạn thử lại sau ít phút.');
  c.put('t_' + k, String(n + 1), sec);
}

/* ---------- kiểm tra dữ liệu vào ---------- */
function fail_(msg, code) { var e = new Error(msg); e.pub = msg; e.code = code; throw e; }
function str_(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, max); }
function need_(v, max, msg) { var s = str_(v, max); if (!s) fail_(msg); return s; }
function num_(v) { var n = Math.round(Number(v)); return isFinite(n) && n > 0 && n < 1e10 ? n : 0; }
function phone_(v) { var s = String(v || '').replace(/\D/g, '').replace(/^84(?=\d{9}$)/, '0'); if (!/^0[35789]\d{8}$/.test(s)) fail_('Số điện thoại chưa đúng (10 số, bắt đầu bằng 0).'); return s; }
function email_(v) { var s = String(v || '').trim().toLowerCase(); if (s.length > 120 || !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(s)) fail_('Email chưa đúng.'); return s; }
function key_(v) { if (!/^[0-9a-f]{64}$/.test(String(v || ''))) fail_('Mật khẩu chưa hợp lệ.'); return v; }

/* ---------- Sheet ---------- */
var SS_ = null;
function sheet_(name) {
  if (!SS_) { var id = PropertiesService.getScriptProperties().getProperty('SHEET_ID'); if (!id) fail_('Máy chủ chưa được cài đặt.'); SS_ = SpreadsheetApp.openById(id); }
  return SS_.getSheetByName(name);
}
function rows_(name) {
  var sh = sheet_(name), n = sh.getLastRow(), H = TABS[name];
  if (n < 2) return [];
  return sh.getRange(2, 1, n - 1, H.length).getValues().map(function (r, i) {
    var o = { _r: i + 2 };
    H.forEach(function (h, j) { o[h] = r[j] instanceof Date ? r[j].toISOString() : r[j]; });
    return o;
  });
}
// Dấu nháy đơn đầu ô: Sheet luôn hiểu là chữ, giữ số 0 đầu SĐT và chặn chèn công thức.
function cell_(v) { return typeof v === 'number' ? v : (v == null || v === '' ? '' : "'" + v); }
function add_(name, o) { sheet_(name).appendRow(TABS[name].map(function (h) { return cell_(o[h]); })); }
function set_(name, row, ch) { var sh = sheet_(name); Object.keys(ch).forEach(function (k) { sh.getRange(row, TABS[name].indexOf(k) + 1).setValue(cell_(ch[k])); }); }
function purge_(name, test) { rows_(name).filter(test).reverse().forEach(function (r) { sheet_(name).deleteRow(r._r); }); }
function clean_(r) { var o = {}; Object.keys(r).forEach(function (k) { if (k !== '_r') o[k] = r[k]; }); return o; }

function now_() { return Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd HH:mm:ss'); }
function rand_() { return Utilities.getUuid().replace(/-/g, ''); }
function hash_(s) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8).map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join(''); }
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
