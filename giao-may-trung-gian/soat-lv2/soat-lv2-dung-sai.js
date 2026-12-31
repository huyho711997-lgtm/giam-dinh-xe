/* soat-lv2-dung-sai.js — bộ so khớp có dung sai cho bản soát LV2 (extension TPAX).
 * Script thường (không ES module): nạp TRƯỚC soat-lv2-luat.js, dùng qua globalThis.SoatDungSai.
 * Hàm thuần, không đụng DOM/mạng, chạy được trong service worker, trang và Node (test).
 * Quy ước kết quả từng phần so: 'khop' | 'gan' (khớp có dung sai, ghi chú) | 'lech' | 'chua' (chưa so được).
 */
(function (g) {
  'use strict';

  // ---------- Chuẩn hoá ----------
  function boDau(s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd').replace(/Đ/g, 'D');
  }
  // Mã in/viết: bỏ dấu, viết hoa, bỏ mọi ký tự không phải chữ/số (giữ '?' = ký tự không đọc được).
  function chuanMa(s) { return boDau(s).toUpperCase().replace(/[^A-Z0-9?]/g, ''); }
  function chuanTen(s) { return boDau(s).toUpperCase().replace(/[^A-Z ]/g, ' ').replace(/\s+/g, ' ').trim(); }
  // "a | b" là AI trả nhiều cách đọc: tách thành danh sách.
  function cacCachDoc(s) {
    return String(s == null ? '' : s).split('|').map(function (x) { return x.trim(); }).filter(Boolean);
  }

  // Ký tự viết tay hay nhầm: đưa về một ký tự đại diện trước khi so (chỉ dùng cho TBTN viết tay).
  var NHAM_TAY = { O: '0', D: '0', Q: '0', I: '1', L: '1', J: '1', Z: '2', S: '5', B: '8', R: '8', G: '6', U: 'V', T: '7' };
  function chuanTay(s) { return chuanMa(s).replace(/[A-Z]/g, function (c) { return NHAM_TAY[c] || c; }); }
  // Mã in (số khung, số máy): VIN không có I, O, Q nên AI đọc ra I/O/Q là 1/0/0.
  function chuanIn(s) { return chuanMa(s).replace(/O|Q/g, '0').replace(/I/g, '1'); }

  // Khoảng cách sửa (Levenshtein), '?' khớp mọi ký tự. Trả {d, thay, them, bot}.
  function khoangCach(a, b) {
    var n = a.length, m = b.length, i, j, dp = [];
    for (i = 0; i <= n; i++) { dp[i] = [i]; }
    for (j = 0; j <= m; j++) { dp[0][j] = j; }
    for (i = 1; i <= n; i++) {
      for (j = 1; j <= m; j++) {
        var giong = a[i - 1] === b[j - 1] || a[i - 1] === '?' || b[j - 1] === '?';
        dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (giong ? 0 : 1));
      }
    }
    // Truy ngược để biết loại lỗi (thay / thêm / bớt).
    var thay = 0, them = 0, bot = 0; i = n; j = m;
    while (i > 0 || j > 0) {
      var g1 = i > 0 && j > 0 && (a[i - 1] === b[j - 1] || a[i - 1] === '?' || b[j - 1] === '?');
      if (i > 0 && j > 0 && dp[i][j] === dp[i - 1][j - 1] + (g1 ? 0 : 1)) { if (!g1) thay++; i--; j--; }
      else if (i > 0 && dp[i][j] === dp[i - 1][j] + 1) { bot++; i--; }
      else { them++; j--; }
    }
    return { d: dp[n][m], thay: thay, them: them, bot: bot };
  }

  // ---------- So mã viết tay trên TBTN (GPLX, số tem đăng kiểm, biển số) ----------
  // Dung sai: sau khi gộp ký tự dễ nhầm, lệch tối đa 1 ký tự (mã ≤ 8) hoặc 2 ký tự (mã ≥ 9).
  function soMaTay(tpax, tbtn) {
    var goc = chuanMa(tpax);
    var docs = cacCachDoc(tbtn).map(chuanMa).filter(function (x) { return x.replace(/\?/g, ''); });
    if (!goc || !docs.length) return { kq: 'chua', ghi: 'chưa đọc được' };
    var tot = null;
    docs.forEach(function (x) {
      if (x === goc) { tot = { kq: 'khop', d: 0 }; return; }
      var kc = khoangCach(chuanTay(goc), chuanTay(x));
      var nguong = goc.length >= 9 ? 2 : 1;
      var r = kc.d === 0 ? { kq: 'khop', d: 0 } : kc.d <= nguong ? { kq: 'gan', d: kc.d } : { kq: 'lech', d: kc.d };
      if (!tot || r.d < tot.d) tot = r;
    });
    if (tot.kq === 'gan') tot.ghi = 'chữ viết tay lệch ' + tot.d + ' ký tự';
    return tot;
  }

  // Số GCN bảo hiểm (VCX2602/930154) khách hay ghi nhầm vào ô "số đăng kiểm" trên TBTN.
  function laSoGcn(s, gcnTpax) {
    var x = chuanMa(s);
    if (gcnTpax && x && x === chuanMa(gcnTpax)) return true;
    return /^V?C?X?\d{4}\/\d{5,7}$/.test(String(s || '').toUpperCase().replace(/\s+/g, ''));
  }

  // ---------- So mã in (số khung, số máy trên đăng kiểm / cà vẹt) ----------
  // Chỉ chấp nhận đọc thừa hoặc thiếu ĐÚNG 1 ký tự (vd CANNN với CANN, VIN 18 ký tự). Không chấp nhận
  // thay ký tự khác, đảo ký tự (FA/AF) hay hụt đuôi — các trường hợp này vẫn là lệch để người soát xem.
  function soMaIn(tpax, anh, loai) {
    var a = chuanIn(tpax), b = chuanIn(anh);
    if (!a || !b || /^\?+$/.test(b)) return { kq: 'chua', ghi: 'ảnh không thấy rõ' };
    if (a === b) return { kq: 'khop' };
    var kc = khoangCach(a, b);
    var duDai = loai === 'so_khung' ? a.length === 17 : a.length >= 8;
    if (duDai && kc.d === 1 && kc.thay === 0) {
      return { kq: 'gan', ghi: (kc.them ? 'ảnh đọc thừa 1 ký tự' : 'ảnh đọc thiếu 1 ký tự') };
    }
    return { kq: 'lech', d: kc.d };
  }

  // Biển số VN sau chuẩn hoá: 2 số + 1-2 chữ + 4-6 số (vd 47A12345, 49H11111, 62H01234).
  function laBienSo(s) { return /^\d{2}[A-Z]{1,2}\d{4,6}$/.test(chuanMa(s)); }
  // AI đọc nhầm ô: giá trị ở ô biển số lại giống số máy của xe.
  function nhamBienSoVoiSoMay(bienAnh, soMayTpax) {
    if (laBienSo(bienAnh)) return false;
    var kc = khoangCach(chuanIn(bienAnh), chuanIn(soMayTpax));
    return kc.d <= 2;
  }

  // ---------- Ngày giờ ----------
  function docNgay(s) {
    var m = String(s || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    return m ? Date.UTC(+m[3], +m[2] - 1, +m[1]) : NaN;
  }
  function docGio(s) {
    var m = String(s || '').match(/(\d{1,2})\s*[:hH]\s*(\d{2})?/);
    return m ? (+m[1]) * 60 + (+(m[2] || 0)) : NaN;
  }
  // Hiệu lực đăng kiểm trên ảnh hay lệch đúng 1 ngày so với TPAX (ngày kiểm định / ngày nhập).
  function ngayGan(tpax, anh, soNgay) {
    var a = docNgay(tpax), b = docNgay(anh);
    if (isNaN(a) || isNaN(b)) return { kq: 'chua' };
    var lech = Math.round(Math.abs(a - b) / 864e5);
    if (lech === 0) return { kq: 'khop' };
    if (lech <= (soNgay == null ? 1 : soNgay)) return { kq: 'gan', ghi: 'lệch ' + lech + ' ngày' };
    return { kq: 'lech', lech: lech };
  }
  // Giờ tai nạn trên TBTN cùng ngày, lệch tối đa 30 phút (khách ghi giờ ước chừng).
  function ngayGioGan(tpax, tbtn, phut) {
    var n = ngayGan(tpax, tbtn, 0);
    if (n.kq !== 'khop') return n.kq === 'chua' ? n : { kq: 'lech', ghi: 'khác ngày' };
    var a = docGio(tpax), b = docGio(tbtn);
    if (isNaN(a) || isNaN(b)) return { kq: 'khop' };
    var l = Math.abs(a - b);
    if (l === 0) return { kq: 'khop' };
    return l <= (phut == null ? 30 : phut) ? { kq: 'gan', ghi: 'giờ lệch ' + l + ' phút' } : { kq: 'lech', ghi: 'giờ lệch ' + l + ' phút' };
  }

  // ---------- GPLX ----------
  // "A, C1" chứa hạng hệ thống "C1" là khớp (bằng tích hợp nhiều hạng).
  function hangCoTrong(hangHeThong, hangAnh) {
    var h = chuanMa(hangHeThong);
    var ds = String(hangAnh || '').toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
    return !!h && ds.indexOf(h) >= 0;
  }
  // VNeID/VNeTraffic: "Đang hoạt động", "Đang sử dụng", "Còn hiệu lực" đều là trạng thái hiệu lực.
  function gplxConHieuLuc(text) {
    var t = boDau(text).toLowerCase();
    if (/(thu hoi|tam giu|het han|khong con hieu luc|bi khoa|tam dung)/.test(t)) return false;
    if (/(dang hoat dong|dang su dung|con hieu luc|hop le)/.test(t)) return true;
    return null;
  }

  // ---------- Cỡ lốp ----------
  // Chuẩn hoá: 235/50ZR18 = 235/50R18, LT285/70R17 = 285/70R17, 11.00R20 = 11.00-20, 185/60 R 15.
  function coLop(s) {
    var x = boDau(s).toUpperCase().replace(/\s+/g, '');
    var m = x.match(/(\d{3})\/(\d{2})Z?R?F?(\d{2})/);
    if (m) return { loai: 'met', chuan: m[1] + '/' + m[2] + 'R' + m[3] };
    m = x.match(/(\d{1,2}(?:\.\d{1,2})?)(?:R|-|X)(\d{2})/);
    if (m) {
      var r = parseFloat(m[1]);
      if (r >= 5 && r <= 14) return { loai: 'inch', chuan: r.toFixed(2) + '-' + m[2] };
    }
    return null;
  }
  // docs: [{ma:'TPAX/GTTL/18', lan1, lan2}] ; nhomLop: mã nhóm ảnh được dùng làm căn cứ khi LỆCH.
  // Ảnh ngoài nhóm lốp chỉ được dùng để xác nhận khớp; lệch từ ảnh ngoài nhóm hay hai lần đọc khác nhau,
  // hay khác loại cỡ (lốp xe con trên xe tải) thì bỏ, coi như chưa so được.
  function soLop(dk, docs, nhomLop) {
    var d = coLop(dk);
    if (!d) return { kq: 'chua', ghi: 'không đọc được cỡ lốp trên đăng kiểm' };
    var nhom = nhomLop || ['TPAX/GTTL/18'];
    var lech = [], bo = [];
    for (var i = 0; i < (docs || []).length; i++) {
      var x = docs[i], c1 = coLop(x.lan1), c2 = x.lan2 ? coLop(x.lan2) : c1;
      if (!c1) continue;
      if (c2 && c1.chuan !== c2.chuan) { bo.push('hai lần đọc khác nhau trên một ảnh'); continue; }
      if (c1.chuan === d.chuan) return { kq: 'khop' };
      if (c1.loai !== d.loai) { bo.push('ảnh có cỡ lốp khác loại xe (có thể ảnh xe khác)'); continue; }
      if (nhom.indexOf(x.ma) < 0) { bo.push('ảnh không thuộc nhóm Thông số lốp'); continue; }
      lech.push(c1.chuan);
    }
    if (lech.length) return { kq: 'lech', ghi: 'ảnh lốp ghi ' + lech[0] + ', đăng kiểm ghi ' + d.chuan };
    return { kq: 'chua', ghi: bo.length ? 'bỏ cách đọc lốp: ' + bo[0] : 'chưa đọc được cỡ lốp trên ảnh' };
  }

  // ---------- Địa điểm, diễn biến (TBTN viết dài, TPAX ghi ngắn) ----------
  // Tỉnh cũ -> tỉnh mới sau sáp nhập 2025 (TBTN khách hay ghi tên cũ, TPAX ghi tên mới).
  var TINH_MOI = {
    HAGIANG: 'TUYENQUANG', YENBAI: 'LAOCAI', BACKAN: 'THAINGUYEN', HOABINH: 'PHUTHO', VINHPHUC: 'PHUTHO',
    BACGIANG: 'BACNINH', THAIBINH: 'HUNGYEN', HANAM: 'NINHBINH', NAMDINH: 'NINHBINH', HAIDUONG: 'HAIPHONG',
    QUANGBINH: 'QUANGTRI', THUATHIENHUE: 'HUE', QUANGNAM: 'DANANG', KONTUM: 'QUANGNGAI', BINHDINH: 'GIALAI',
    PHUYEN: 'DAKLAK', DAKLAK: 'DAKLAK', DACLAC: 'DAKLAK', NINHTHUAN: 'KHANHHOA', DAKNONG: 'LAMDONG', BINHTHUAN: 'LAMDONG',
    BINHPHUOC: 'DONGNAI', BINHDUONG: 'HOCHIMINH', BARIAVUNGTAU: 'HOCHIMINH', HCM: 'HOCHIMINH', LONGAN: 'TAYNINH',
    TIENGIANG: 'DONGTHAP', BENTRE: 'VINHLONG', TRAVINH: 'VINHLONG', HAUGIANG: 'CANTHO', SOCTRANG: 'CANTHO',
    BACLIEU: 'CAMAU', KIENGIANG: 'ANGIANG'
  };
  var CAC_TINH = ['LAMDONG', 'DONGNAI', 'GIALAI', 'KHANHHOA', 'QUANGNGAI', 'DANANG', 'HUE', 'QUANGTRI', 'NGHEAN', 'HATINH',
    'THANHHOA', 'HANOI', 'HAIPHONG', 'CANTHO', 'TAYNINH', 'ANGIANG', 'CAMAU', 'VINHLONG', 'DONGTHAP', 'HOCHIMINH',
    'LAOCAI', 'THAINGUYEN', 'PHUTHO', 'BACNINH', 'HUNGYEN', 'NINHBINH', 'TUYENQUANG', 'CAOBANG', 'LANGSON', 'LAICHAU',
    'DIENBIEN', 'SONLA', 'QUANGNINH'].concat(Object.keys(TINH_MOI));
  function tinhMoi(t) { return TINH_MOI[t] || t; }
  var TU_HANH_CHINH = /\b(TINH LO|TINH|THANH PHO|TP|HUYEN|QUAN|THI XA|THI TRAN|XA|PHUONG|THON|AP|BUON|TO|KHU PHO|DUONG|SO|KM|DOAN|GAN|NGA BA|NGA TU)\b/g;
  function cacDiaDanh(s) {
    var tinh = null, ds = [];
    boDau(s).toUpperCase().split(/[|,;\-]/).forEach(function (seg) {
      var t = seg.trim();
      if (!t) return;
      var mt = t.match(/^TINH\s+(?!LO\b)(.+)$/);
      if (mt) { tinh = tinhMoi(mt[1].replace(/[^A-Z]/g, '')); return; }
      t.split(TU_HANH_CHINH).forEach(function (p) {
        var k = p.replace(/[^A-Z0-9]/g, '');
        if (k.length < 3 || ds.indexOf(k) >= 0) return;
        if (CAC_TINH.indexOf(k) >= 0) { if (!tinh) tinh = tinhMoi(k); return; } // tên tỉnh không tính là địa danh chung
        ds.push(k);
      });
    });
    return { tinh: tinh, ds: ds };
  }
  // Khớp khi cùng tỉnh (đã quy tên cũ về tên mới) và có chung ít nhất một địa danh dưới cấp tỉnh
  // (so không dấu, bỏ khoảng trắng: "E T Linh" = "E TLinh").
  function diaDiemKhop(tpax, tbtn) {
    var a = cacDiaDanh(tpax), b = cacDiaDanh(tbtn);
    if (!b.ds.length && !b.tinh) return { kq: 'chua' };
    if (a.tinh && b.tinh && a.tinh !== b.tinh) return { kq: 'lech', ghi: 'khác tỉnh' };
    for (var i = 0; i < a.ds.length; i++) {
      for (var j = 0; j < b.ds.length; j++) {
        var x = a.ds[i], y = b.ds[j];
        if (x === y || (x.length >= 4 && y.indexOf(x) >= 0) || (y.length >= 4 && x.indexOf(y) >= 0)) return { kq: 'khop' };
      }
    }
    return { kq: 'lech' };
  }
  var TU_CHUNG = ['VA', 'VAO', 'VOI', 'BI', 'CUA', 'CAC', 'TRONG', 'QUA', 'XE', 'DO', 'LA', 'THI', 'KHI', 'DEN', 'DI', 'TU',
    'TOI', 'NGAY', 'LUC', 'KHOANG', 'MOT', 'NHUNG', 'DA', 'DANG', 'CO', 'KHONG', 'BIEN', 'SO', 'PHAN', 'NEN', 'VA', 'LAM'];
  function tuKhoa(s) {
    return boDau(s).toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/)
      .filter(function (w) { return w.length >= 2 && TU_CHUNG.indexOf(w) < 0; });
  }
  // Nguyên nhân: TBTN kể dài chứa phần lớn từ khoá dòng ngắn TPAX, hoặc cùng nhắc biển xe bên kia.
  function nguyenNhanKhop(tpax, tbtn) {
    if (!String(tbtn || '').replace(/[?.\s…]/g, '')) return { kq: 'chua' };
    var bienA = (boDau(tpax).toUpperCase().match(/\d{2}[A-Z]{1,2}\-?\d{3}\.?\d{2,3}/g) || []).map(chuanMa);
    var bienB = (boDau(tbtn).toUpperCase().match(/\d{2}[A-Z?]{1,2}\-?[\d?]{3}\.?[\d?]{2,3}/g) || []).map(chuanMa);
    for (var i = 0; i < bienA.length; i++) for (var j = 0; j < bienB.length; j++) {
      if (khoangCach(bienA[i], bienB[j]).d <= 1) return { kq: 'khop', ghi: 'cùng nhắc xe ' + bienA[i] };
    }
    var a = tuKhoa(tpax), b = tuKhoa(tbtn);
    if (!a.length) return { kq: 'khop' };
    var co = a.filter(function (w) { return b.indexOf(w) >= 0; }).length;
    var tl = co / a.length;
    return tl >= 0.6 ? { kq: 'khop' } : { kq: 'lech', ghi: 'trùng ' + Math.round(tl * 100) + '% từ khoá' };
  }

  // ---------- Người ký, xe ----------
  function tenGan(a, b) {
    var x = chuanTen(a), y = chuanTen(b);
    if (!x || !y) return { kq: 'chua' };
    if (x === y) return { kq: 'khop' };
    var kc = khoangCach(x, y).d;
    return kc <= 2 ? { kq: 'gan', ghi: 'tên lệch dấu/chữ (' + kc + ' ký tự)' } : { kq: 'lech' };
  }
  // Chủ xe trên cà vẹt: AI đọc ra nhiều tên thì MỌI tên đều phải khớp (không nới mục chủ xe khác người được BH).
  function chuXe(tpax, anh) {
    var ds = cacCachDoc(anh).map(function (x) { return x.replace(/[-–]\s*\d{4}\s*$/, ''); });
    if (!ds.length) return { kq: 'chua' };
    var kq = ds.map(function (x) { return tenGan(tpax, x); });
    if (kq.some(function (r) { return r.kq === 'lech'; })) return { kq: 'lech' };
    if (kq.every(function (r) { return r.kq === 'khop'; })) return { kq: 'khop' };
    return { kq: 'gan', ghi: 'tên lệch dấu' };
  }
  // Người ký TBTN hợp lệ nếu là người lái, chủ xe hoặc người được bảo hiểm.
  function nguoiKy(ky, ds) {
    var cacTen = cacCachDoc(ky), tot = { kq: 'chua' };
    var ung = [['người lái', ds && ds.laiXe], ['chủ xe', ds && ds.chuXe], ['người được bảo hiểm', ds && ds.nguoiDuocBH]];
    for (var i = 0; i < cacTen.length; i++) for (var j = 0; j < ung.length; j++) {
      if (!ung[j][1]) continue;
      var r = tenGan(cacTen[i], ung[j][1]);
      if (r.kq === 'khop' || r.kq === 'gan') {
        return { kq: r.kq === 'khop' && j === 0 ? 'khop' : 'gan', ghi: (j ? 'người ký là ' + ung[j][0] : '') + (r.ghi ? (j ? '; ' : '') + r.ghi : '') };
      }
      tot = { kq: 'lech' };
    }
    return tot;
  }
  // Số khung/số máy kiểu xe máy (Honda RLHJF…/JF33E…, Yamaha RLCS…) trên hồ sơ ô tô: ảnh của xe khác.
  function laMaXeMay(soKhung, soMay) {
    var k = chuanMa(soKhung), m = chuanMa(soMay);
    return /^(RLHJ[AFKC]|RLCS|RLCU|RLCM|RLSB|RLGS|MH1J|RLHH)/.test(k) || /^(JF|JA|JK|KF|HC|JC|KC)\d{2}E/.test(m);
  }
  // TBTN có 2 xe: biển AI đọc ra là xe bên kia nếu khác biển TPAX mà gần biển được nhắc trong lời khai.
  function laXeBenKia(bienTbtn, bienTpax, loiKhai) {
    var b = chuanMa(bienTbtn);
    if (!b || b === chuanMa(bienTpax)) return false;
    var nhac = (boDau(loiKhai).toUpperCase().match(/\d{2}[A-Z]{1,2}\-?\d{3}\.?\d{2,3}/g) || []).map(chuanMa);
    return nhac.some(function (x) { return khoangCach(x, b).d <= 1; });
  }

  // ---------- Kết luận một mục từ các phần so ----------
  // phan: [{ten, kq, ghi, batBuoc}] . Lệch bất kỳ phần nào: cần soát. Không lệch và có phần khớp: hợp lệ (ghi chú phần
  // gần/chưa so). Không phần nào so được: cần soát nếu mục bắt buộc phải đọc được (batBuocMuc), ngược lại hợp lệ kèm ghi chú.
  function ketLuan(phan, batBuocMuc) {
    var lech = phan.filter(function (p) { return p.kq === 'lech' || p.kq === 'nham'; });
    var khop = phan.filter(function (p) { return p.kq === 'khop' || p.kq === 'gan'; });
    var thieuBatBuoc = phan.filter(function (p) { return p.batBuoc && p.kq === 'chua'; });
    var ghi = phan.filter(function (p) { return p.kq !== 'khop'; })
      .map(function (p) { return p.ten + ': ' + (p.ghi || ({ gan: 'gần khớp', chua: 'chưa so được', lech: 'lệch', nham: 'ảnh nhầm' })[p.kq]); });
    if (lech.length) return { st: 'soat', ghi: ghi };
    if (thieuBatBuoc.length) return { st: 'soat', ghi: ghi };
    if (khop.length || !batBuocMuc) return { st: 'ok', ghi: ghi };
    return { st: 'soat', ghi: ghi.length ? ghi : ['chưa đọc được gì để so'] };
  }

  // ---------- Chọn mô hình cho agy ----------
  // danhSach: dòng "id\tTên" từ `agy models`. Tên app gửi không có trong danh sách (vd gpt-6-luna) thì dùng mặc định
  // thay vì báo lỗi "agy không có mô hình tên này".
  function chonMoHinh(muon, danhSach, macDinh) {
    var ids = (danhSach || []).map(function (x) { return String(x).split('\t')[0].trim(); }).filter(Boolean);
    if (muon && ids.indexOf(muon) >= 0) return { id: muon, doi: false };
    var md = macDinh && ids.indexOf(macDinh) >= 0 ? macDinh : (ids.filter(function (x) { return /carbon-medium$/.test(x); })[0] || ids[0]);
    return { id: md || null, doi: true, ly_do: muon ? 'agy không có "' + muon + '", dùng ' + md : 'chưa chọn mô hình, dùng ' + md };
  }

  var api = {
    boDau: boDau, chuanMa: chuanMa, chuanTen: chuanTen, cacCachDoc: cacCachDoc, khoangCach: khoangCach,
    soMaTay: soMaTay, laSoGcn: laSoGcn, soMaIn: soMaIn, laBienSo: laBienSo, nhamBienSoVoiSoMay: nhamBienSoVoiSoMay,
    ngayGan: ngayGan, ngayGioGan: ngayGioGan, hangCoTrong: hangCoTrong, gplxConHieuLuc: gplxConHieuLuc,
    coLop: coLop, soLop: soLop, diaDiemKhop: diaDiemKhop, nguyenNhanKhop: nguyenNhanKhop, tenGan: tenGan,
    nguoiKy: nguoiKy, chuXe: chuXe, tinhMoi: tinhMoi, cacDiaDanh: cacDiaDanh, laMaXeMay: laMaXeMay, laXeBenKia: laXeBenKia, ketLuan: ketLuan, chonMoHinh: chonMoHinh,
    PHIEN_BAN: 1
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  g.SoatDungSai = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
