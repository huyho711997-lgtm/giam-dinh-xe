// node --test tests/soat-lv2-dung-sai.test.cjs  — số liệu trong test là số giả, cùng kiểu lỗi đã gặp.
const test = require('node:test');
const assert = require('node:assert');
const S = require('../soat-lv2-dung-sai.js');

test('TBTN viết tay: ký tự dễ nhầm, ?, thiếu 1-2 ký tự là gần khớp', () => {
  assert.equal(S.soMaTay('VB-1234567', 'VR-1234567').kq, 'khop');      // R/B
  assert.equal(S.soMaTay('XA0123456', 'XA-012345?').kq, 'khop');       // ? = không đọc được
  assert.equal(S.soMaTay('XA-0012345', 'XA 012345').kq, 'gan');        // thiếu số 0
  assert.equal(S.soMaTay('123456789012', '12345678901').kq, 'gan');    // thiếu 1 số
  assert.equal(S.soMaTay('123456789012', '987654321098').kq, 'lech');
  assert.equal(S.soMaTay('123456789012', '').kq, 'chua');
});

test('ô số đăng kiểm ghi số GCN', () => {
  assert.equal(S.laSoGcn('VCX2601/123456', 'VCX2601/123456'), true);
  assert.equal(S.laSoGcn('VC2601/123456'), true);
  assert.equal(S.laSoGcn('XA-0123456'), false);
});

test('số khung, số máy in: chỉ nhận thừa/thiếu đúng 1 ký tự', () => {
  assert.equal(S.soMaIn('ABCD1234EFGH56789', 'ABCD1234EFGHH56789', 'so_khung').kq, 'gan'); // 18 ký tự
  assert.equal(S.soMaIn('ABCD1234EFGH56789', 'ABCD1234EFGX56789', 'so_khung').kq, 'lech'); // thay ký tự
  assert.equal(S.soMaIn('VFXABC123456789', 'VFXBAC123456789', 'so_may').kq, 'lech');       // đảo ký tự giữ nguyên lệch
  assert.equal(S.soMaIn('VFX123/VFY456', 'VFX123VFY456999', 'so_may').kq, 'lech');         // hụt đuôi giữ nguyên lệch
  assert.equal(S.soMaIn('4A91XYZ1234', '4A1XYZ1234', 'so_may').kq, 'gan');
  assert.equal(S.soMaIn('ABCD1234EFGH56789', null, 'so_khung').kq, 'chua');
});

test('biển số đọc nhầm sang số máy', () => {
  assert.equal(S.laBienSo('47A12345'), true);
  assert.equal(S.nhamBienSoVoiSoMay('49A1XYZ1234', '4A91XYZ1234'), true);
  assert.equal(S.nhamBienSoVoiSoMay('47A12345', '4A91XYZ1234'), false);
});

test('ngày lệch 1 ngày, giờ lệch ≤ 30 phút', () => {
  assert.equal(S.ngayGan('17/05/2024', '16/05/2024').kq, 'gan');
  assert.equal(S.ngayGan('17/05/2024', '10/05/2024').kq, 'lech');
  assert.equal(S.ngayGioGan('15:20 22/12/2026', '15:40 22/12/2026').kq, 'gan');
  assert.equal(S.ngayGioGan('07:15 29/12/2026', '07:10 29/10/2026').kq, 'lech');
  assert.equal(S.ngayGioGan('04:30 09/12/2026', '4h30 09/12/2026').kq, 'khop');
});

test('GPLX: hạng trong danh sách, trạng thái đang hoạt động', () => {
  assert.equal(S.hangCoTrong('C1', 'A, C1'), true);
  assert.equal(S.hangCoTrong('C1', 'B2'), false);
  assert.equal(S.gplxConHieuLuc('Đang hoạt động, điểm 12'), true);
  assert.equal(S.gplxConHieuLuc('Đã thu hồi'), false);
  assert.equal(S.gplxConHieuLuc('điểm 12'), null);
});

test('cỡ lốp: chuẩn hoá, ảnh ngoài nhóm lốp, hai cách đọc, khác loại xe', () => {
  assert.equal(S.soLop('235/50R18', [{ ma: 'TPAX/GTTL/18', lan1: '235/50ZR18' }]).kq, 'khop');
  assert.equal(S.soLop('11.00-20', [{ ma: 'TPAX/GTTL/18', lan1: '11.00R20' }]).kq, 'khop');
  assert.equal(S.soLop('165/70R14', [{ ma: 'TPAX/GTTL/18', lan1: '185/65R14' }]).kq, 'lech'); // đúng nhóm: vẫn lệch
  assert.equal(S.soLop('165/70R14', [{ ma: 'TPAX/GTTL/16', lan1: '185/65R14' }]).kq, 'chua'); // nhóm Số máy: bỏ
  assert.equal(S.soLop('7.50-16', [{ ma: 'TPAX/GTTL/18', lan1: '195/65R15' }]).kq, 'chua');   // lốp xe con trên xe tải
  assert.equal(S.soLop('7.50-16', [{ ma: 'TPAX/GTTL/18', lan1: '195/65R15', lan2: '205/65R16' }]).kq, 'chua');
  assert.equal(S.soLop('', []).kq, 'chua');
});

test('địa điểm: viết dài/ngắn, tên tỉnh cũ, khác tỉnh', () => {
  assert.equal(S.diaDiemKhop('Thôn Ea Tling, Tỉnh Lâm Đồng', 'Đường Ea T Ling, Xã Cư Jút, Tỉnh Lâm Đồng').kq, 'khop');
  assert.equal(S.diaDiemKhop('Gia Nghĩa, Tỉnh Lâm Đồng', 'Phường Gia Nghĩa, tỉnh Đắk Nông').kq, 'khop');
  assert.equal(S.diaDiemKhop('QL14, Tỉnh Lâm Đồng', 'QL28 xã Đắk Ha, tỉnh Lâm Đồng').kq, 'lech');
  assert.equal(S.diaDiemKhop('Tuy Đức, Tỉnh Lâm Đồng', 'Tỉnh lộ 6, xã Tân Đức, tỉnh Bình Phước').kq, 'lech');
});

test('nguyên nhân: lời kể dài chứa từ khoá ngắn, cùng xe bên kia', () => {
  assert.equal(S.nguyenNhanKhop('Va chạm con chó', 'Bất ngờ có chó chạy qua đường, va chạm con chó').kq, 'khop');
  assert.equal(S.nguyenNhanKhop('Va quẹt xe 79A12345', 'Xe tôi bị xe 79A12346 đâm').kq, 'khop');
  assert.equal(S.nguyenNhanKhop('Va vào ổ gà và leo lề vỉa hè', 'Đoạn đường cua, xe lao xuống mương').kq, 'lech');
  assert.equal(S.nguyenNhanKhop('Va cột điện', '').kq, 'chua');
});

test('người ký: sai dấu, là chủ xe; chủ xe nhiều cách đọc phải khớp hết', () => {
  assert.equal(S.nguoiKy('Trần Thị Yến', { laiXe: 'TRẦN THỊ VIÊN' }).kq, 'gan');
  assert.equal(S.nguoiKy('Lê Văn A', { laiXe: 'NGÔ B', chuXe: 'LÊ VĂN A' }).kq, 'gan');
  assert.equal(S.nguoiKy('Phan Văn X', { laiXe: 'NGÔ B', chuXe: 'LÊ VĂN A' }).kq, 'lech');
  assert.equal(S.chuXe('NGUYỄN VĂN A', 'ĐINH DUY B | NGUYỄN VĂN A - 1991').kq, 'lech');
  assert.equal(S.chuXe('NGUYỄN VĂN A', 'Nguyen Van A').kq, 'khop');
});

test('ảnh xe máy trên hồ sơ ô tô, TBTN đọc nhầm xe bên kia', () => {
  assert.equal(S.laMaXeMay('RLHJF1234AB123456', 'JF33E-1234567'), true);
  assert.equal(S.laMaXeMay('RL4X12F34N5123456', '2NRX123456'), false);
  assert.equal(S.laXeBenKia('79A12346', '49H11111', 'Xe khách va quẹt vào xe 79A12345'), true);
  assert.equal(S.laXeBenKia('49H11111', '49H11111', 'x'), false);
});

test('kết luận mục: lệch thì cần soát, chưa đọc được phần bắt buộc thì cần soát', () => {
  assert.equal(S.ketLuan([{ ten: 'a', kq: 'khop' }, { ten: 'b', kq: 'chua' }]).st, 'ok');
  assert.equal(S.ketLuan([{ ten: 'a', kq: 'gan' }, { ten: 'b', kq: 'lech' }]).st, 'soat');
  assert.equal(S.ketLuan([{ ten: 'a', kq: 'chua' }], true).st, 'soat');
  assert.equal(S.ketLuan([{ ten: 'a', kq: 'chua' }], false).st, 'ok');
  assert.equal(S.ketLuan([{ ten: 'a', kq: 'khop' }, { ten: 'b', kq: 'chua', batBuoc: true }]).st, 'soat');
});

test('chọn mô hình agy: tên không có thì dùng mặc định', () => {
  const ds = ['gemini-4-carbon-high\tGemini Carbon (High)', 'gemini-4-carbon-medium\tGemini Carbon (Medium)'];
  assert.deepEqual(S.chonMoHinh('gemini-4-carbon-high', ds).id, 'gemini-4-carbon-high');
  const r = S.chonMoHinh('gpt-6-luna', ds);
  assert.equal(r.id, 'gemini-4-carbon-medium');
  assert.equal(r.doi, true);
});
