import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const SAMPLE = `GĐHT:
GĐCT: VCX - GR/

- Hiện trường: Không / BSX: 47H16260
- Địa điểm VTT: Nơ Trang Long - Xã Krông Năng - Tỉnh Đắk Lắk
- Nguyên nhân: Va quẹt xe khác
- Mô tả tổn thất: Bể đèn sau bên phụ
- Ngày thông báo: 30/11/2026 16:31:35
- Ngày tổn thất: 30/11/2026 14:37:00
- Lái xe: NGUYỄN ĐỨC THUẬN - 0943942992
- Người liên hệ: NGUYỄN ĐỨC THUẬN - 0943942992

- VCX: Có BS01, BS02, BS03, BS08
- Hiệu lực: 19giờ 00 phút 13/5/2026 - 13/5/2027 (Số GCNBH: VCX2605/530337)
- Hãng xe: VINFAST / Hiệu xe: Limo Green
- Đơn vị cấp đơn: Chi nhánh Hà Nội 5/NGÂN HÀNG TMCP VIỆT NAM THỊNH VƯỢNG - CN SỞ GIAO DỊCH/Bancassurance
- Chủ xe: NGUYỄN VĂN TÂN

- Mã số vụ tổn thất: VTT/XCG/2026/0000813
- Cán bộ xử lý: Mạc Thị Nhớ`;

function load() {
  const ctx = { window: {}, document: { getElementById: () => null } };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync('js/features/claims/pending-editor.js', 'utf8').match(/function parseDamageReportText[\s\S]*?\n    }\n/)[0], ctx);
  vm.runInContext(fs.readFileSync('js/features/claims/case-intake.js', 'utf8'), ctx);
  return ctx.window;
}

test('tách đủ trường từ mẫu thông tin vụ tổn thất', () => {
  const d = load().parseCaseIntake(SAMPLE);
  assert.equal(d.bienSo, '47H16260');
  assert.equal(d.maVuTonThat, 'VTT/XCG/2026/0000813');
  assert.equal(d.nguyenNhan, 'Va quẹt xe khác');
  assert.equal(d.moTaTonThat, 'Bể đèn sau bên phụ');
  assert.equal(d.ngayVTT, '30/11/2026 14:37:00');
  assert.equal(d.chuXe, 'NGUYỄN VĂN TÂN');
  assert.equal(d.canBoXuLy, 'Mạc Thị Nhớ');
  assert.match(d.hieuLuc, /13\/5\/2027/);
  assert.match(d.hangXe, /VINFAST/);
  assert.equal(d.gdct, 'VCX - GR/');
  assert.equal(d.gdht, undefined);
});

test('văn bản rỗng hoặc không đúng mẫu không tạo trường', () => {
  const w = load();
  assert.deepEqual(Object.keys(w.parseCaseIntake('')), []);
  assert.deepEqual(Object.keys(w.parseCaseIntake('xin chào')), []);
});
