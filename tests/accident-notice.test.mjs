import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import zlib from 'node:zlib';

function load(withDocuments = false) {
  const ctx = { window: {}, document: { getElementById: () => null }, localStorage: { getItem: () => null } };
  if (withDocuments) {
    ctx.localActiveRequestedItems = [{tenHangMuc: "Giấy tờ"}];
    ctx.getCategoryGroupInfo = () => ({key: "documents"});
    ctx.normalizeEvidenceImageUrls = () => ["https://example.test/document.jpg"];
  }
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync('js/features/documents/accident-notice.js', 'utf8'), ctx);
  return ctx.window.AccidentNotice;
}
// Đọc word/document.xml từ .docx (zip) bằng zlib, không cần thư viện ngoài.
function docXml() {
  const buf = fs.readFileSync('assets/templates/thong-bao-tai-nan.docx');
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
const text = xml => xml.replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '').replace(/\u00a0/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

const NODE = {
  bienSo: '47H16260', tenGara: 'Gara Tiên Phong',
  thongTinVuTonThat: {
    chuXe: 'NGUYỄN VĂN TÂN', laiXe: 'NGUYỄN ĐỨC THUẬN - 0943942992', ngayVTT: '30/11/2026 14:37:00', diaDiemVTT: 'Xã Krông Năng, Đắk Lắk',
    nguyenNhan: 'Va quẹt xe khác', moTaTonThat: 'Bể đèn sau', vcx: 'Có BS01', hieuLuc: '19giờ 00 phút 13/5/2026 - 13/5/2027 (Số GCNBH: VCX2605/530337)', hangXe: 'VINFAST / Limo Green'
  }
};

test('gộp thông tin vụ tổn thất vào dữ liệu thông báo', () => {
  const d = load().buildData(NODE);
  assert.equal(d.owner, 'NGUYỄN VĂN TÂN');
  assert.equal(d.driver, 'NGUYỄN ĐỨC THUẬN');
  assert.equal(d.driverPhone, '0943942992');
  assert.equal(d.ngayGio, '14:37 ngày 30/11/2026');
  assert.equal(d.dienBien, 'Va quẹt xe khác. Bể đèn sau');
  assert.equal(d.bhTnSo, 'VCX2605/530337');
  assert.equal(d.bhTnFrom, '13/05/2026');
  assert.equal(d.loaiHinh.vcx, true);
});

test('OCR giấy tờ: cà vẹt, GPLX, đăng kiểm, GCN và ưu tiên chỉnh sửa tay', () => {
  const api = load();
  const docs = api.parseOcr('```json\n{"giay_to":[{"loai":"ca_vet","ho_ten":"TRẦN A","dia_chi":"Buôn Ma Thuột","bien_so":"47H-162.60","so_khung":"RLV123","nhan_hieu":"VINFAST","so_loai":"VF e34"},'
    + '{"loai":"gplx","ho_ten":"LÊ B","so_giay":"480012345678","hang":"B2","tu_ngay":"1/2/2020","den_ngay":"2030-02-01"},'
    + '{"loai":"dang_kiem","so_giay":"DK-99","den_ngay":"05/05/2027"},{"loai":"gcn_bao_hiem","so_giay":"BB1","loai_gcn":"bat_buoc","pham_vi":["TNDSBB"]}]}\n```');
  const f = api.mapDocs(docs);
  assert.equal(f.owner, 'TRẦN A'); assert.equal(f.hieuLoai, 'VINFAST'); assert.equal(f.tenXe, 'VF e34'); assert.equal(f.gplxFrom, '01/02/2020'); assert.equal(f.gplxTo, '01/02/2030');
  assert.equal(f.dkTo, '05/05/2027'); assert.equal(f.bhBbSo, 'BB1'); assert.equal(f.loaiHinh.tndsbb, true);
  const d = api.buildData({ ...NODE, thongTinGiayTo: { truong: f }, thongTinTaiNan: { owner: 'SỬA TAY' } });
  assert.equal(d.owner, 'SỬA TAY'); assert.equal(d.plate, '47H-162.60'); assert.equal(d.driver, 'LÊ B');
  assert.equal(api.parseOcr('không phải json').length, 0);
});

test('điền mẫu docx: ô đánh dấu, 1 GCN BH, ô tích [ x ], phụ lục và thoát ký tự XML', () => {
  const api = load(), xml = docXml();
  const out = api.fillNoticeXml(xml, {
    owner: 'A & B <C>', ownerPhone: '0900000001', ownerAddress: 'Thôn 1', driverPhone: '0900000002', plate: '47H16260', vin: 'RLV1', gplxSo: '4800', gplxHang: 'B2', gplxFrom: '01/02/2020', gplxTo: '01/02/2030',
    bhBbSo: 'BB1', bhBbFrom: '01/01/2026', bhBbTo: '01/01/2027', bhTnSo: 'TN9', bhTnFrom: '02/01/2026', bhTnTo: '02/01/2027', dkSo: 'DK-99', dkFrom: '01/03/2026', dkTo: '01/03/2027',
    ngayGio: '14:37 ngày 30/11/2026', diaDiem: 'Krông Năng', taiTrong: '7 Người/ 0 Tấn', dienBien: 'Va quẹt\nđá', deXuat: 'Sửa chữa tại: Gara X', loaiHinh: { vcx: true }
  });
  const t = text(out);
  assert.doesNotMatch(t, /\{\{|\}\}/);
  assert.match(t, /Tên Chủ xe:\s*A & B <C>/); assert.match(t, /Địa chỉ:\s*Thôn 1/);
  assert.match(t, /SĐT:\s*0900000001/); assert.match(t, /SĐT:\s*0900000002/);
  assert.match(t, /Biển số xe\/ Số khung:\s*47H16260 \/ RLV1/);
  assert.match(t, /GPLX số:\s*4800/); assert.match(t, /Hạng:\s*B2/);
  assert.match(t, /Hiệu lực từ:\s*01\/02\/2020/); assert.match(t, /đến:\s*01\/02\/2030/);
  // Chỉ một dòng GCN BH: ưu tiên GCN tự nguyện (VCX)
  assert.match(t, /GCN BH số:\s*TN9 \/ BB1/); assert.match(t, /Hiệu lực từ:\s*02\/01\/2026/); assert.match(t, /đến:\s*02\/01\/2027/);
  assert.match(t, /Đăng kiểm số:\s*DK-99/); assert.match(t, /Hiệu lực từ:\s*01\/03\/2026 đến:\s*01\/03\/2027/);
  assert.match(t, /Ngày, giờ xảy ra tai nạn:\s*14:37 ngày 30\/11\/2026/); assert.match(t, /Số người\/ Trọng tải:\s*7 Người\/ 0 Tấn/);
  assert.match(t, /Địa điểm:\s*Krông Năng/); assert.match(t, /Nguyên nhân tai nạn:\s*Va quẹt/);
  assert.match(t, /\[\s*\]\s*TNDSBB\s*\[\s*x\s*\]\s*VCX\s*\[\s*\]\s*TNDS TN\s*\[\s*\]\s*TNDS với HH/);
  assert.match(t, /\[\s*x\s*\]\s*Một vụ\s*\[\s*\]\s*Hai vụ\s*\[\s*\]\s*Nhiều vụ/);
  assert.match(t, /Thiệt hại VCX:\s*Xe ô tô: 47H16260/);
  assert.match(t, /Sửa chữa tại: Gara X/);
  assert.ok(out.includes('A &amp; B &lt;C&gt;'));
  // Phụ lục: dòng chữ thay đúng 1 dòng chấm
  assert.equal((out.match(/…{10,}/g) || []).length, (xml.match(/…{10,}/g) || []).length - 1);
});

test('điền mẫu docx: hồ sơ trống để ô trống, không còn ô đánh dấu và giữ đủ dòng chấm phụ lục', () => {
  const api = load(), xml = docXml(), out = api.fillNoticeXml(xml, {loaiHinh: {}}), t = text(out);
  assert.doesNotMatch(t, /\{\{|\}\}/); assert.match(t, /Tên Chủ xe:\s*SĐT:/); assert.match(t, /GCN BH số:\s*Hiệu lực từ:/);
  assert.equal((out.match(/…{10,}/g) || []).length, (xml.match(/…{10,}/g) || []).length);
  assert.doesNotMatch(t, /Thiệt hại VCX:\s*Xe ô tô/);
});

test('thao tác thông báo nằm riêng trên thanh trên và đọc lại chỉ hiện khi có giấy tờ', () => {
  const empty = load();
  const pane = empty.renderPane(NODE);
  const actions = empty.renderActions();
  assert.match(pane, /id="anStatus"/);
  assert.match(pane, /data-an="owner"/);
  assert.doesNotMatch(pane, /an-hero|accidentNoticeDownload/);
  assert.match(actions, /accidentNoticeSave/);
  assert.match(actions, /accidentNoticeDownload/);
  assert.doesNotMatch(actions, /id="anRun"/);
  assert.match(load(true).renderActions(), /id="anRun"/);
});


test('ẩn nơi sửa chữa nhưng giữ giá trị khi lưu và xuất', async () => {
  let saved;
  const c = {window:{activeResultsCaseKey:'case1'}, document:{getElementById:()=>null,querySelectorAll:()=>[]}, localStorage:{getItem:()=>null},
    localActiveCaseNode:{tenGara:'Gara mặc định',thongTinTaiNan:{deXuat:'Sửa chữa tại: Gara đã lưu'}},
    dbNodeInstance:{ref:()=>({child:()=>({set:async value=>{saved=value;}})})}};
  vm.createContext(c); vm.runInContext(fs.readFileSync('js/features/documents/accident-notice.js','utf8'), c);
  assert.doesNotMatch(c.window.AccidentNotice.renderPane(c.localActiveCaseNode), /data-an="deXuat"|Nơi sửa chữa/);
  assert.equal(c.window.AccidentNotice.buildData(c.localActiveCaseNode).deXuat, 'Sửa chữa tại: Gara đã lưu');
  await c.window.accidentNoticeSave();
  assert.equal(saved.deXuat, 'Sửa chữa tại: Gara đã lưu');
});

test('loại hình bảo hiểm nằm trước các trường bảo hiểm', () => {
  const pane = load().renderPane(NODE);
  assert.ok(pane.indexOf('data-an-box="tndsbb"') < pane.indexOf('data-an="bhBbSo"'));
  assert.match(pane, /data-an-insurance="mandatory"[^>]*>[^]*?data-an="bhBbSo"/);
  assert.match(pane, /data-an-insurance="voluntary"[^>]*>[^]*?data-an="bhTnSo"/);
});


test('thông tin đăng kiểm là nhóm riêng 03, đứng trước bảo hiểm 04 và tai nạn 05', () => {
  const pane = load().renderPane(NODE);
  const cards = pane.split('<section class="an-card">').slice(1);
  assert.equal(cards.length, 5);
  const dk = cards.findIndex(card => card.includes('data-an="dkSo"'));
  assert.equal(dk, 2);
  assert.ok(cards[dk].includes('data-an="dkFrom"') && cards[dk].includes('data-an="dkTo"'));
  assert.ok(cards[dk].includes('<em>03</em>') && cards[3].includes('<em>04</em>') && cards[3].includes('data-an="bhTnSo"'));
  assert.ok(cards[3].includes('data-an-box="tndsbb"') && !cards[dk].includes('data-an-box'));
  assert.ok(cards[4].includes('data-an="ngayGio"'));
});


test('nút Kiểm tra TT chỉ hiện khi có ảnh giấy tờ', () => {
  assert.doesNotMatch(load().renderActions(), /accidentNoticeCheck/);
  assert.match(load(true).renderActions(), /id="anCheckBtn"[^>]*onclick="accidentNoticeCheck\(\)"/);
});

test('slimDocs chỉ giữ trường đã biết và ghi nhận số thứ tự ảnh', () => {
  const out = load().slimDocs([{anh: '2', loai: 'gplx', ho_ten: ' A  B ', so_giay: '123', tu_ngay: '1-2-2020', xyz: 'bỏ', pham_vi: ['VCX', '']}]);
  assert.deepEqual(JSON.parse(JSON.stringify(out)), [{anh: 2, loai: 'gplx', ho_ten: 'A B', so_giay: '123', tu_ngay: '01/02/2020', pham_vi: ['VCX']}]);
});

test('màn kiểm tra: gộp theo loại giấy tờ, mỗi loại một tab dù nhiều ảnh', () => {
  const api = load(true), urls = ['https://e.test/1.jpg', 'https://e.test/2.jpg', 'https://e.test/3.jpg', 'https://e.test/4.jpg'];
  const node = {thongTinGiayTo: {at: 1, docs: [
    {anh: 1, loai: 'ca_vet', ho_ten: 'TRẦN VĂN A', bien_so: '48H-024.85'},
    {anh: 2, loai: 'gplx', ho_ten: 'LÊ B', so_giay: '0702', hang: 'C'},
    {anh: 3, loai: 'gplx', ho_ten: 'LÊ B', so_giay: '0702', hang: 'C'},
    {anh: 4, loai: 'gplx', ho_ten: 'LÊ B'}]}};
  const entries = api.checkEntries(node);
  assert.equal(entries.length, 2); assert.equal(entries[1].label, 'Giấy phép lái xe');
  assert.deepEqual(JSON.parse(JSON.stringify(entries[1].images)), [1, 2, 3]); assert.equal(entries[1].items.length, 3);
  const html = api.renderCheck(node, urls, 1, 1);
  assert.ok(html.indexOf('an-check-left') < html.indexOf('an-check-right'));
  assert.match(html, /src="https:\/\/e\.test\/2\.jpg"/);
  assert.equal((html.match(/class="an-check-tab[ "]/g) || []).length, 2);
  assert.match(html, /an-check-tab is-active"[^>]*data-an-check-entry="1"/); assert.doesNotMatch(html, /value="TRẦN VĂN A"/);
  assert.match(api.renderCheck(node, urls, 0, 0), /value="TRẦN VĂN A"/);
  assert.match(api.renderCheck(node, urls, 1, -1), /không nhận ra giấy tờ nào/);
  assert.match(api.renderCheck({}, urls, 0, -1), /Chưa có kết quả OCR/);
});

test('màn kiểm tra: ô OCR là ô nhập sửa được, ô đã sửa được đánh dấu và hiện thanh lưu', () => {
  const api = load(true), node = {thongTinGiayTo: {docs: [{anh: 1, loai: 'gplx', ho_ten: 'LÊ B', so_giay: '0702'}]}};
  const clean = api.renderCheck(node, ['u'], 0, 0);
  assert.match(clean, /<input[^>]*data-an-edit="d0\.so_giay"[^>]*value="0702"/); assert.match(clean, /an-check-dirty" hidden/);
  const dirty = api.renderCheck(node, ['u'], 0, 0, null, '', {'d0.so_giay': '9999'});
  assert.match(dirty, /is-edited[^]*data-an-edit="d0\.so_giay"[^>]*value="9999"/); assert.doesNotMatch(dirty, /an-check-dirty" hidden/); assert.match(dirty, /data-an-edit-save/);
});

test('applyOcrEdits: áp ô sửa tay, báo trường thông báo bị đổi', () => {
  const api = load(), read = {docs: [{anh: 1, loai: 'gplx', ho_ten: 'LÊ B', so_giay: '0702', hang: 'C'}], truong: {}};
  read.truong = api.mapDocs(read.docs);
  const out = api.applyOcrEdits(read, {'d0.so_giay': '1234', 'x.bad': 'bỏ', 'd9.so_giay': 'bỏ'});
  assert.equal(out.docs[0].so_giay, '1234'); assert.equal(out.truong.gplxSo, '1234'); assert.ok(out.changedKeys.includes('gplxSo'));
  const same = api.applyOcrEdits(read, {}); assert.equal(same.changedKeys.length, 0); assert.equal(same.loaiChanged, false);
});

test('applyOcrEdits: hồ sơ cũ chỉ có truong gộp vẫn sửa được', () => {
  const api = load(), out = api.applyOcrEdits({truong: {owner: 'A', plate: '48H'}}, {'m.owner': ' B  C '});
  assert.equal(out.truong.owner, 'B C'); assert.ok(out.changedKeys.includes('owner')); assert.equal(out.docs.length, 0);
});

test('màn kiểm tra: có thanh zoom/xoay/lật, nút Đóng và Đọc lại có kiểu riêng', () => {
  const api = load(true), html = api.renderCheck({}, ['https://e.test/1.jpg'], 0, -1);
  ['zin', 'zout', 'fit', 'rl', 'rr', 'flip'].forEach(key => assert.match(html, new RegExp('data-an-view="' + key + '"')));
  assert.match(html, /class="an-check-x" data-an-check-close/); assert.match(html, /class="an-check-btn is-quiet" data-an-check-rerun/);
  assert.equal(api.viewTransform({zoom: 2, rot: 90, flip: true, x: 10, y: -5}), 'translate(10px,-5px) rotate(90deg) scale(-2,2)');
  assert.match(api.renderCheck({}, ['u'], 0, -1, {zoom: 1.5, rot: 0, flip: false, x: 0, y: 0}), /scale\(1\.5,1\.5\)[^]*150%/);
});

test('màn kiểm tra: hồ sơ cũ gộp theo loại giấy tờ, escape HTML', () => {
  const api = load(true);
  const entries = api.checkEntries({thongTinGiayTo: {truong: {owner: '<img src=x onerror=alert(1)>', plate: '48H', dkSo: 'XA1', gplxSo: '07'}}});
  assert.deepEqual(JSON.parse(JSON.stringify(entries.map(e => e.label))), ['Đăng ký xe (cà vẹt)', 'Giấy phép lái xe', 'Đăng kiểm']);
  assert.ok(entries.every(e => e.merged && e.images.length === 0));
  const html = api.renderCheck({thongTinGiayTo: {truong: {owner: '<img src=x onerror=alert(1)>'}}}, ['u'], 0, 0);
  assert.match(html, /đọc trước khi lưu chi tiết/); assert.match(html, /Tên chủ xe/); assert.doesNotMatch(html, /<img src=x/); assert.match(html, /&lt;img/);
  assert.equal(api.checkEntries({}).length, 0);
});

test('cài đặt OCR: lựa chọn lưu được chuẩn hóa, mặc định là Tự động và bật dự phòng', () => {
  const api = load();
  const j = value => JSON.parse(JSON.stringify(value));
  assert.deepEqual(j(api.normalizeOcrPref(null)), {mode: 'auto', id: '', fallback: true});
  assert.deepEqual(j(api.normalizeOcrPref('{"mode":"model","id":"gemini:gemini-3.8-flash","fallback":false}')), {mode: 'model', id: 'gemini:gemini-3.8-flash', fallback: false});
  assert.deepEqual(j(api.normalizeOcrPref({mode: 'model', id: '<script>'})), {mode: 'auto', id: '', fallback: true});
  assert.deepEqual(j(api.normalizeOcrPref('không phải json')), {mode: 'auto', id: '', fallback: true});
});

test('cài đặt OCR: hiện thẻ Tự động, nhóm theo nhà cung cấp, trạng thái khoá và công tắc dự phòng', () => {
  const api = load(), entries = [
    {id: 'antigravity:gemini-3-flash', provider: 'antigravity', model: 'gemini-3-flash', providerLabel: 'Antigravity trên máy này', short: 'gemini-3-flash', free: false},
    {id: 'gemini:gemini-3.8-flash', provider: 'gemini', model: 'gemini-3.8-flash', providerLabel: 'Google Gemini', short: 'gemini-3.8-flash', free: true}];
  const html = api.renderOcrSettings(entries, {antigravity: true, gemini: false}, {mode: 'model', id: 'gemini:gemini-3.8-flash', fallback: false});
  assert.ok(html.indexOf('value="antigravity:gemini-3-flash"') < html.indexOf('value="gemini:gemini-3.8-flash"'));
  assert.match(html, /value="auto"/); assert.match(html, /Khuyên dùng/); assert.match(html, /value="antigravity:gemini-3-flash"/);
  assert.match(html, /value="gemini:gemini-3\.8-flash" checked/); assert.doesNotMatch(html, /value="auto" checked/);
  assert.match(html, /is-ok">Sẵn sàng/); assert.match(html, /is-warn">Chưa có khoá/); assert.match(html, /có gói miễn phí/);
  assert.doesNotMatch(html, /id="anOcrFallback" checked/); assert.match(api.renderOcrSettings(entries, null, null), /value="auto" checked[^]*id="anOcrFallback" checked/);
  assert.match(api.renderOcrSettings(entries, null, null), /Đang kiểm tra/);
  assert.match(api.renderOcrSettings([], null, null), /Chưa tải được danh sách mô hình/);
});

test('cài đặt OCR: giao diện hai tab cho Admin, một tab cho người dùng thường, nút nằm ở danh sách hồ sơ', () => {
  const api = load(), entries = [{id: 'antigravity:gemini-3-flash', provider: 'antigravity', model: 'gemini-3-flash', providerLabel: 'Antigravity trên máy này', short: 'gemini-3-flash', free: false}];
  const user = api.renderOcrSettings(entries, null, null, null);
  assert.doesNotMatch(user, /data-ocs-tab/); assert.doesNotMatch(user, /data-ocs-pane="worker"/); assert.match(user, /data-an-set-save/);
  const worker = {loaded: true, status: null, settings: api.normalizeWorkerSettings(null)};
  const admin = api.renderOcrSettings(entries, null, null, worker, 'worker');
  assert.match(admin, /data-ocs-tab="model"/); assert.match(admin, /data-ocs-tab="worker"[^>]*aria-selected="true"/);
  assert.match(admin, /data-ocs-pane="model" hidden/); assert.doesNotMatch(admin, /data-ocs-pane="worker" hidden/);
  const src = fs.readFileSync(new URL('../js/features/claims/inspection-register.js', import.meta.url), 'utf8');
  assert.match(src, /inspection-settings[^]*accidentNoticeOcrSettings/);
});

test('cài đặt OCR: nhãn mô hình hiện ở màn kiểm tra và nút ⚙ ở thanh đầu trang', () => {
  const api = load(true);
  assert.doesNotMatch(api.renderActions(), /anSetBtn/);
  assert.match(api.renderCheck({}, ['u'], 0, -1, null, 'gemini-3-flash'), /data-an-ocr-settings[^]*Mô hình OCR: <b>gemini-3-flash<\/b>/);
  assert.match(api.renderCheck({}, ['u'], 0, -1), /Mô hình OCR: <b>Tự động<\/b>/);
  assert.match(api.renderCheck({thongTinGiayTo: {at: 1, model: 'Google Gemini · x<y'}}, ['u'], 0, -1), /bằng Google Gemini · x&lt;y/);
  assert.equal(api.prefLabel({mode: 'auto'}, []), 'Tự động'); assert.equal(api.prefLabel({mode: 'model', id: 'groq:llama-4-scout'}, []), 'llama-4-scout');
});

test('baseFromNode tách hãng xe và tên xe từ mẫu "HÃNG / Hiệu xe: TÊN"', () => {
  const base = load().baseFromNode({thongTinVuTonThat: {hangXe: 'VINFAST / Hiệu xe: LIMO GREEN N7TP01'}});
  assert.equal(base.hieuLoai, 'VINFAST'); assert.equal(base.tenXe, 'LIMO GREEN N7TP01');
});

test('OCR cà vẹt: Hiệu/loại xe chỉ là hãng, Tên xe ghép tên thương mại + số loại', () => {
  const api = load(), f = api.mapDocs([{anh: 1, loai: 'ca_vet', nhan_hieu: 'VINFAST', ten_xe: 'LIMO GREEN', so_loai: 'LIMO GREEN N7TP01'}]);
  assert.equal(f.hieuLoai, 'VINFAST'); assert.equal(f.tenXe, 'LIMO GREEN N7TP01');
});

test('dữ liệu OCR cũ "HÃNG / MODEL" được tách lại, ưu tiên tên xe đầy đủ của vụ tổn thất', () => {
  const api = load(), node = {thongTinVuTonThat: {hangXe: 'VINFAST / Hiệu xe: LIMO GREEN N7TP01'}, thongTinGiayTo: {truong: {hieuLoai: 'VINFAST / LIMO GREEN', tenXe: 'VINFAST LIMO GREEN'}}};
  const d = api.buildData(node); assert.equal(d.hieuLoai, 'VINFAST'); assert.equal(d.tenXe, 'LIMO GREEN N7TP01');
  const own = api.buildData({thongTinTaiNan: {hieuLoai: 'A / B', tenXe: 'Xe riêng'}}); assert.equal(own.hieuLoai, 'A / B'); assert.equal(own.tenXe, 'Xe riêng');
});

// ---- Đọc gia tăng: thêm/đổi một giấy tờ không được đọc lại toàn bộ ----
test('OCR gia tăng: thêm 1 ảnh mới chỉ đọc ảnh đó, giữ kết quả cũ', () => {
  const an = load();
  const urls = ['u/cavet.jpg', 'u/gplx.jpg'];
  const k = urls.map(an.urlKey);
  const read = {sig: 'x', srcs: k, docs: [{anh: 1, loai: 'cavet', ho_ten: 'A', src: k[0]}, {anh: 2, loai: 'gplx', ho_ten: 'B', src: k[1]}]};
  const next = [...urls, 'u/dangkiem.jpg'];
  const plan = an.planOcr(read, next);
  assert.equal(plan.mode, 'partial');
  assert.deepEqual([...plan.fresh], ['u/dangkiem.jpg']);
  assert.equal(plan.kept.length, 2);
  const merged = an.mergeOcrDocs(plan.kept, [{anh: 1, loai: 'dangkiem', so_giay: 'XA1'}], plan.fresh, next);
  assert.deepEqual(JSON.parse(JSON.stringify(merged.map(d => [d.loai, d.anh]))), [['cavet', 1], ['gplx', 2], ['dangkiem', 3]]);
  assert.equal(merged[2].src, an.urlKey('u/dangkiem.jpg'));
});

test('OCR gia tăng: xóa ảnh thì bỏ kết quả của ảnh đó, không đọc lại; đổi thứ tự thì đánh lại số ảnh', () => {
  const an = load(), urls = ['a', 'b', 'c'], k = urls.map(an.urlKey);
  const read = {sig: 'x', srcs: k, docs: urls.map((u, i) => ({anh: i + 1, loai: 'khac', ho_ten: u, src: k[i]}))};
  const removed = an.planOcr(read, ['a', 'c']);
  assert.equal(removed.mode, 'none');
  assert.deepEqual(removed.kept.map(d => d.ho_ten), ['a', 'c']);
  const reordered = an.mergeOcrDocs(an.planOcr(read, ['c', 'a', 'b']).kept, [], [], ['c', 'a', 'b']);
  assert.deepEqual(JSON.parse(JSON.stringify(reordered.map(d => [d.ho_ten, d.anh]))), [['c', 1], ['a', 2], ['b', 3]]);
});

test('OCR gia tăng: dữ liệu cũ chưa có khóa ảnh được suy ra khi tập ảnh không đổi, đổi thì đọc lại một lần', () => {
  const an = load(), urls = ['a', 'b'];
  const legacy = {sig: 'S', docs: [{anh: 1, loai: 'cavet'}, {anh: 2, loai: 'gplx'}]};
  assert.equal(an.planOcr(legacy, urls).mode, 'full', 'sig không khớp tập ảnh hiện tại → đọc lại một lần');
  assert.equal(an.planOcr(null, urls).mode, 'full');
  assert.equal(an.planOcr({srcs: urls.map(an.urlKey), docs: []}, urls).mode, 'none');
});

test('OCR gia tăng: ảnh lỗi không được đánh dấu đã đọc (chỉ chứa trong srcs khi đọc thành công)', () => {
  const src = fs.readFileSync('js/features/documents/accident-notice.js', 'utf8');
  assert.match(src, /filter\(key => !failed\.has\(key\)\)/);
  assert.match(src, /sig: failed\.size \? '' : sig/);
});

test('staleKeys: trường của giấy tờ mới đọc hoặc đã bị xóa phải bỏ giá trị đã lưu; giấy tờ giữ nguyên thì không', () => {
  const api = load(), j = v => JSON.parse(JSON.stringify(v));
  const prev = [{loai: 'ca_vet', ho_ten: 'A', bien_so: '77A', src: 'k1'}, {loai: 'gplx', ho_ten: 'B', so_giay: '1', src: 'k2'}, {loai: 'dang_kiem', so_giay: 'DK1', src: 'k3'}];
  // Thay GPLX (k2 → k4), giữ cà vẹt và đăng kiểm
  const keys = j(api.staleKeys(prev, [prev[0], prev[2]], [{loai: 'gplx', ho_ten: 'C', so_giay: '2'}]));
  assert.deepEqual(keys.sort(), ['driver', 'gplxSo']);
  // Xóa đăng kiểm, không có ảnh mới
  assert.deepEqual(j(api.staleKeys(prev, [prev[0], prev[1]], [])).sort(), ['dkSo']);
  // Không đổi gì
  assert.deepEqual(j(api.staleKeys(prev, prev, [])), []);
  // Dữ liệu cũ chưa có khóa ảnh coi như bị thay (sẽ được đọc lại đầy đủ)
  assert.ok(api.staleKeys([{loai: 'gplx', ho_ten: 'B'}], [], []).includes('driver'));
});

test('manualLayer: chỉ lưu phần khác giá trị tự động; xóa trắng ô có giá trị tự động thì ghi cờ _xoa; buildData bỏ qua ô rỗng cũ', () => {
  const api = load(), j = v => JSON.parse(JSON.stringify(v));
  const node = {thongTinGiayTo: {truong: {driver: 'A', gplxSo: '1', dkSo: 'DK'}}};
  const form = {...api.buildData(node), driver: '', gplxSo: '1', dkSo: 'DK2', deXuat: 'x'};
  const layer = j(api.manualLayer(node, form));
  assert.equal(layer.driver, ''); assert.deepEqual(layer._xoa, {driver: true}); assert.equal(layer.dkSo, 'DK2'); assert.equal(layer.gplxSo, undefined);
  assert.equal(api.buildData({...node, thongTinTaiNan: layer}).driver, ''); assert.equal(api.buildData({...node, thongTinTaiNan: layer}).gplxSo, '1');
  assert.equal(api.buildData({...node, thongTinTaiNan: {driver: '', gplxSo: ''}}).driver, 'A', 'bản lưu cũ có ô rỗng không che OCR');
  assert.deepEqual(j(api.manualKeys({thongTinTaiNan: layer})).sort(), ['deXuat', 'dkSo', 'driver']);
});
