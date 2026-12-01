import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import zlib from 'node:zlib';

function load() {
  const ctx = { window: {}, document: { getElementById: () => null, querySelectorAll: () => [] }, localStorage: { getItem: () => null } };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync('js/features/documents/damage-report.js', 'utf8'), ctx);
  return ctx.window.DamageReport;
}
// Đọc word/document.xml từ .docx (zip) bằng zlib, không cần thư viện ngoài.
function docXml() {
  const buf = fs.readFileSync('assets/templates/bien-ban-giam-dinh.docx');
  let eocd = buf.length - 22; while (buf.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  let p = buf.readUInt32LE(eocd + 16);
  for (let i = 0, n = buf.readUInt16LE(eocd + 10); i < n; i++) {
    const method = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20), nameLen = buf.readUInt16LE(p + 28), extra = buf.readUInt16LE(p + 30), comment = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    if (buf.toString('utf8', p + 46, p + 46 + nameLen) === 'word/document.xml') {
      const start = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28), raw = buf.subarray(start, start + size);
      return (method === 8 ? zlib.inflateRawSync(raw) : raw).toString('utf8');
    }
    p += 46 + nameLen + extra + comment;
  }
  throw new Error('không thấy document.xml');
}
const text = xml => xml.replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const clone = value => JSON.parse(JSON.stringify(value));

const NODE = {
  bienSo: '48H02485', tenGara: 'CÔNG TY TNHH LINH LỰC',
  thongTinVuTonThat: {chuXe: 'Trần Văn Thương', hangXe: 'VINFAST', vcx: 'Có', ngayVTT: '29/11/2026 20:00', diaDiemVTT: 'Thuận Hạnh, Lâm Đồng', nguyenNhan: 'va quẹt đá', gdht: 'Hồ Quang Huy'},
  thongTinGiayTo: {truong: {owner: 'TRẦN VĂN THƯƠNG', plate: '48H02485', vin: 'RLL1', soMay: 'ENB1', nhanHieu: 'VINFAST', loaiXe: 'Xe chở người kinh doanh vận tải', namSx: '2025', soCho: '7'}}
};
const DAMAGE = [
  {tenHangMuc: 'Tai xe phải', mucDoHuHong: 'Móp', phuongAnDeXuat: 'sua_chua'},
  {tenHangMuc: 'Ốp bạc pavole phải', mucDoHuHong: 'Rách/thủng', phuongAnDeXuat: 'thay_the'}
];

test('mẫu biên bản có đủ ô đánh dấu và một dòng mẫu cho bảng hạng mục', () => {
  const xml = docXml();
  ['gdvName', 'plate', 'soKhungMay', 'noiTaiNan', 'nguyenNhan', 'yKien', 'donViSc', 'diaChiSc', 'sdtSc', 'soPhuLuc', 'box:loaiVcx', 'box:dongY', 'it.stt', 'it.ten', 'it.thay', 'it.khong'].forEach(key => assert.ok(xml.includes('{{' + key + '}}'), key));
});

test('hạng mục Garage đề xuất thành dòng biên bản: thay thế thu hồi vật tư, sửa chữa thì không', () => {
  assert.deepEqual(clone(load().itemsFromCase(DAMAGE)), [
    {ten: 'Tai xe phải', moTa: 'Móp', xuLy: 'sua', thuHoi: 'khong', vu: 'Vụ 1'},
    {ten: 'Ốp bạc pavole phải', moTa: 'Rách/thủng', xuLy: 'thay', thuHoi: 'co', vu: 'Vụ 1'}
  ]);
});

test('buildData: lấy từ vụ tổn thất + OCR cà vẹt, bản lưu tay ưu tiên hơn', () => {
  const api = load(), data = clone(api.buildData(NODE, DAMAGE));
  assert.equal(data.gdvName, 'Hồ Quang Huy'); assert.equal(data.place, 'CÔNG TY TNHH LINH LỰC'); assert.equal(data.donViSc, 'CÔNG TY TNHH LINH LỰC');
  assert.equal(data.plate, '48H02485'); assert.equal(data.soKhungMay, 'RLL1/ ENB1'); assert.equal(data.trongTai, '0/ 7'); assert.equal(data.namSx, '2025');
  assert.equal(data.ngayTaiNan, '29/11/2026'); assert.equal(data.noiTaiNan, 'Thuận Hạnh, Lâm Đồng'); assert.equal(data.nguyenNhan, 'va quẹt đá'); assert.equal(data.loaiTt, 'vcx');
  assert.equal(data.items.length, 2);
  const saved = clone(api.buildData({...NODE, thongTinBienBan: {plate: '48H-99999', gdvName: '', itemsSaved: true, items: [{ten: 'Cửa trước phải', moTa: 'Móp', xuLy: 'sua', thuHoi: 'khong', vu: 'Vụ 2'}], loaiTt: 'tpb', yKienKh: 'dongY'}}, DAMAGE));
  assert.equal(saved.plate, '48H-99999'); assert.equal(saved.gdvName, ''); assert.equal(saved.items.length, 1); assert.equal(saved.items[0].vu, 'Vụ 2'); assert.equal(saved.loaiTt, 'tpb'); assert.equal(saved.yKienKh, 'dongY');
  assert.equal(clone(api.buildData({...NODE, thongTinBienBan: {itemsSaved: true}}, DAMAGE)).items.length, 0);
});

test('điền mẫu: ngày, các bên, bảng hạng mục nhân dòng, ô tích [ x ] và thoát ký tự XML', () => {
  const api = load(), xml = docXml(), data = clone(api.buildData(NODE, DAMAGE));
  data.ngay = '01/12/2026'; data.gdvPhone = '0917828538'; data.ownerName = 'A & B <C>'; data.yKienKh = 'dongY'; data.yKien = 'Sửa chữa\ntheo báo giá'; data.diaChiSc = 'Thôn 8'; data.soPhuLuc = '1';
  const out = api.fillReportXml(xml, data), t = text(out);
  assert.doesNotMatch(t, /\{\{|\}\}/);
  assert.match(t, /Hôm nay, ngày 01 tháng 12 năm 2026, tại: CÔNG TY TNHH LINH LỰC/);
  assert.match(t, /Hồ Quang Huy\s*0917828538\s*Bảo hiểm Tasco/); assert.match(t, /A & B <C>\s*Chủ xe/); assert.ok(out.includes('A &amp; B &lt;C&gt;'));
  assert.match(t, /\[ x \] Xe tham gia VCX tại BH Tasco/); assert.match(t, /\[\s+\] Xe là tài sản bên thứ ba/);
  assert.match(t, /Biển kiểm soát:\s*48H02485/); assert.match(t, /SK\/SM:\s*RLL1\/ ENB1/); assert.match(t, /Trọng tải\/Số chỗ:\s*0\/ 7/);
  assert.match(t, /\[ x \] Đồng ý/); assert.match(t, /\[\s+\] Không đồng ý/);
  assert.match(t, /b\. Ý kiến giải quyết: Sửa chữa\s*theo báo giá/); assert.ok(out.includes('<w:br/>'));
  assert.match(t, /Đ\/c : Thôn 8/); assert.match(t, /bao gồm 1 phụ lục/);
  assert.equal((out.match(/Tai xe phải|Ốp bạc pavole phải/g) || []).length, 2);
  assert.match(t, /1\nTai xe phải\nMóp\nx\n\n\nx\nVụ 1\n/); assert.match(t, /2\nỐp bạc pavole phải\nRách\/thủng\n\nx\nx\n\nVụ 1\n/);
});

test('điền mẫu: không có hạng mục vẫn giữ một dòng trống, hồ sơ trống không còn ô đánh dấu', () => {
  const api = load(), xml = docXml(), out = api.fillReportXml(xml, {items: []});
  assert.doesNotMatch(text(out), /\{\{|\}\}/);
  assert.equal((out.match(/<w:tr[ >]/g) || []).length, (xml.match(/<w:tr[ >]/g) || []).length);
});

test('tab BB giám định: ô nhập, bảng hạng mục sửa được, nút lưu và tải; escape HTML', () => {
  const api = load(), html = api.renderPane({...NODE, thongTinVuTonThat: {...NODE.thongTinVuTonThat, nguyenNhan: '<img src=x onerror=1>'}}, DAMAGE);
  ['gdvName', 'plate', 'nguyenNhan', 'yKien', 'donViSc'].forEach(key => assert.match(html, new RegExp('data-bb="' + key + '"')));
  assert.doesNotMatch(html, /data-bb="soPhuLuc"/);
  assert.match(html, /data-bb-radio="loaiTt" value="vcx" checked/); assert.match(html, /data-bb-radio="yKienKh" value="dongY"/);
  assert.equal((html.match(/data-bb-item/g) || []).length, 2); assert.match(html, /data-dd-open="xuLy" data-v="thay"/); assert.match(html, /data-combo="moTa"/); assert.doesNotMatch(html, /<select/);
  assert.match(html, /damageReportAddItem\(\)/); assert.doesNotMatch(html, /damageReportDownload/);
  const actions = api.renderActions(); assert.match(actions, /bb-top-actions/); assert.match(actions, /damageReportSave\(\)/); assert.match(actions, /damageReportDownload\(\)/);
  assert.doesNotMatch(html, /<img src=x/); assert.match(html, /&lt;img/);
});


test('ưu tiên tên và số điện thoại lái xe, giữ thông tin đã lưu', () => {
  const api=load();
  const node={...NODE, thongTinVuTonThat:{...NODE.thongTinVuTonThat, laiXe:'LÊ VĂN A - 0912345678'}, thongTinGiayTo:{truong:{owner:'Chủ xe'}}};
  const data=api.buildData(node,[]); assert.equal(data.ownerName,'LÊ VĂN A'); assert.equal(data.ownerPhone,'0912345678');
  const noDriverPhone=api.buildData({...node, thongTinVuTonThat:{...node.thongTinVuTonThat,laiXe:'LÊ VĂN A'}, thongTinGiayTo:{truong:{ownerPhone:'0909999999'}}},[]);
  assert.equal(noDriverPhone.ownerPhone,'');
  const manual=api.buildData({...node, thongTinBienBan:{ownerName:'Tên đã lưu',ownerPhone:'0900000000'}},[]);
  assert.equal(manual.ownerName,'Tên đã lưu'); assert.equal(manual.ownerPhone,'0900000000');
});


test('ẩn ô phụ lục và giữ giá trị đã lưu khi lưu biên bản', async () => {
  let saved; const c={window:{activeResultsCaseKey:'case1'},document:{getElementById:()=>null,querySelectorAll:()=>[],querySelector:()=>null},localStorage:{getItem:()=>null},localActiveCaseNode:{thongTinBienBan:{soPhuLuc:'PL-01'}},dbNodeInstance:{ref:()=>({child:()=>({set:async v=>{saved=v;}})})}};
  vm.createContext(c);vm.runInContext(fs.readFileSync('js/features/documents/damage-report.js','utf8'),c);
  assert.doesNotMatch(c.window.DamageReport.renderPane(c.localActiveCaseNode,[]),/data-bb="soPhuLuc"/);
  await c.window.damageReportSave();assert.equal(saved.soPhuLuc,'PL-01');
});

test('hãng xe dạng "HÃNG / Hiệu xe: TÊN" chỉ lấy hãng cho ô Nhãn hiệu', () => {
  const api = load(), node = {...NODE, thongTinGiayTo: null, thongTinVuTonThat: {hangXe: 'VINFAST / Hiệu xe: LIMO GREEN N7TP01'}};
  assert.equal(api.buildData(node, []).nhanHieu, 'VINFAST');
  assert.equal(api.buildData({...node, thongTinVuTonThat: {hangXe: 'TOYOTA'}}, []).nhanHieu, 'TOYOTA');
});

test('bản BB đã lưu với chuỗi hãng xe nguyên bản được sửa lại thành hãng xe', () => {
  const raw = 'VINFAST / Hiệu xe: LIMO GREEN N7TP01', api = load();
  assert.equal(api.buildData({thongTinVuTonThat: {hangXe: raw}, thongTinBienBan: {nhanHieu: raw}}, []).nhanHieu, 'VINFAST');
  assert.equal(api.buildData({thongTinVuTonThat: {hangXe: raw}, thongTinBienBan: {nhanHieu: 'HYUNDAI'}}, []).nhanHieu, 'HYUNDAI');
});


test('nhiều giám định viên: dữ liệu cũ tương thích, lưu hiển thị và xuất đủ tên, số', () => {
  const api=load();
  const old=api.buildData({...NODE,thongTinBienBan:{gdvName:'Hồ Quang Huy',gdvPhone:'0917828538'}},[]);
  assert.equal(old.gdvName,'Hồ Quang Huy'); assert.equal(old.extraInspectors.length,0);
  const node={...NODE,thongTinBienBan:{gdvName:'Hồ Quang Huy',gdvPhone:'0917828538',extraInspectors:[{name:'Lê & An',phone:'0901234567'},{name:'Nguyễn B',phone:''}]}};
  const data=api.buildData(node,[]), html=api.renderPane(node,[]);
  assert.equal(data.extraInspectors.length,2);assert.match(html,/Thêm giám định viên/);assert.match(html,/Lê &amp; An/);assert.equal((html.match(/data-bb-inspector>/g)||[]).length,2);
  const xml=api.fillReportXml(docXml(),data),txt=text(xml);
  assert.match(txt,/Hồ Quang Huy\s*Lê & An\s*Nguyễn B/);assert.match(txt,/0917828538\s*0901234567/);assert.ok(xml.includes('Lê &amp; An'));
});

test('mẫu biên bản có dấu tích xanh xác nhận của giám định viên', () => {
  const xml = docXml();
  assert.match(xml, /r:embed="rIdCheck"/);
  assert.ok(fs.readFileSync('assets/templates/bien-ban-giam-dinh.docx').includes('word/media/check.png'));
  assert.match(load().fillReportXml(xml, {items: []}), /r:embed="rIdCheck"/);
});
