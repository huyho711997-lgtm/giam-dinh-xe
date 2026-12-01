// Biên bản xác định thiệt hại (biên bản giám định): tab riêng ở trang kết quả hồ sơ.
// Tự điền từ vụ tổn thất, OCR giấy tờ (cà vẹt) và các hạng mục tổn thất Garage đề xuất; cho sửa tay rồi xuất .docx theo mẫu.
(function () {
  const TEMPLATE_URL = 'assets/templates/bien-ban-giam-dinh.docx';
  const MAX_TEXT = 600;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[ch]));
  const clean = value => String(value ?? '').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim().slice(0, MAX_TEXT);
  const oneLine = value => clean(value).replace(/\n+/g, ' ');
  const toast = (message, type) => { if (typeof triggerToast === 'function') triggerToast(message, type || 'success'); };
  const caseNode = () => (typeof localActiveCaseNode !== 'undefined' ? localActiveCaseNode : null) || {};
  const caseRef = () => window.activeResultsCaseKey && typeof dbNodeInstance !== 'undefined' && dbNodeInstance ? dbNodeInstance.ref('cases/' + window.activeResultsCaseKey) : null;
  const pad = n => String(n).padStart(2, '0');
  const todayText = () => { const d = new Date(); return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear(); };

  // Các ô thông tin (nhóm hiển thị trên tab). [khóa, nhãn, kiểu: 'area' = nhiều dòng, 'wide' = chiếm cả hàng]
  const SECTIONS = [
    ['Thời gian & địa điểm', [['ngay', 'Ngày lập biên bản (dd/mm/yyyy)'], ['place', 'Địa điểm giám định', 'wide']]],
    ['Các bên tham gia', [['gdvName', 'Giám định viên BH Tasco'], ['gdvPhone', 'SĐT giám định viên'], ['ownerName', 'Chủ xe / lái xe'], ['ownerPhone', 'SĐT chủ xe / lái xe']]],
    ['Phương tiện bị thiệt hại', [['plate', 'Biển kiểm soát'], ['soKhungMay', 'Số khung / số máy', 'wide'], ['nhanHieu', 'Nhãn hiệu'], ['loaiXe', 'Loại xe'], ['trongTai', 'Trọng tải / Số chỗ'], ['namSx', 'Năm SX'], ['ngayTaiNan', 'Ngày tai nạn'], ['noiTaiNan', 'Nơi tai nạn', 'wide']]],
    ['Nhận xét & ý kiến', [['nguyenNhan', 'Nguyên nhân thiệt hại', 'area'], ['yKien', 'Ý kiến giải quyết', 'area']]],
    ['Đơn vị sửa chữa', [['donViSc', 'Đơn vị sửa chữa'], ['sdtSc', 'SĐT liên hệ'], ['diaChiSc', 'Địa chỉ', 'wide']]]
  ];
  const KEYS = [...SECTIONS.flatMap(section => section[1].map(field => field[0])), 'yKienKhac', 'soPhuLuc'];
  const LOAI_TT = [['vcx', 'Xe tham gia VCX tại BH Tasco'], ['tpb', 'Xe là tài sản bên thứ ba bị thiệt hại']];
  const Y_KIEN = [['dongY', 'Đồng ý'], ['khongDongY', 'Không đồng ý'], ['khac', 'Ý kiến khác']];
  const XU_LY = [['sua', 'Sửa chữa'], ['thay', 'Thay thế']], THU_HOI = [['co', 'Có'], ['khong', 'Không']];

  const normPlan = value => /thay/.test(String(value || '')) ? 'thay' : /sua/.test(String(value || '')) ? 'sua' : '';
  // Hạng mục tổn thất Garage đề xuất -> dòng biên bản. Thay thế mặc định thu hồi vật tư; sửa chữa thì không.
  function itemsFromCase(list) {
    return (Array.isArray(list) ? list : []).map(item => {
      const xuLy = normPlan(item?.phuongAnDeXuat) || 'sua';
      return {ten: oneLine(item?.tenHangMuc), moTa: oneLine(item?.mucDoHuHong || item?.ghiChuGarage), xuLy, thuHoi: xuLy === 'thay' ? 'co' : 'khong', vu: 'Vụ 1'};
    }).filter(item => item.ten);
  }
  const normItem = item => ({ten: oneLine(item?.ten), moTa: oneLine(item?.moTa), xuLy: normPlan(item?.xuLy) || 'sua', thuHoi: item?.thuHoi === 'co' ? 'co' : 'khong', vu: oneLine(item?.vu) || 'Vụ 1'});

  // "VINFAST / Hiệu xe: LIMO GREEN N7TP01" -> hãng xe và tên xe (mẫu tin nhắn tiếp nhận vụ tổn thất).
  function splitMake(text) {
    const m = String(text || '').match(/^\s*(.*?)\s*(?:\/\s*)?(?:Hiệu\s*xe\s*:\s*(.*))?$/i);
    return {brand: oneLine(m ? m[1] : text), model: oneLine(m && m[2])};
  }
  function baseFromNode(node) {
    const v = node?.thongTinVuTonThat || {}, read = node?.thongTinGiayTo?.truong || {}, notice = node?.thongTinTaiNan || {}, out = {};
    const set = (key, value) => { const t = oneLine(value); if (t) out[key] = t; };
    set('ngay', todayText()); set('place', node?.tenGara); set('donViSc', node?.tenGara);
    set('gdvName', v.gdht || v.canBoXuLy || node?.nguoiTao?.tenHienThi);
    // Ưu tiên lái xe đã khai báo; mẫu biên bản vẫn dùng ô Chủ xe / lái xe.
    const driver = String(v.laiXe || ''), driverPhone = driver.match(/(?<!\d)0\d{9,10}(?!\d)/);
    const driverName = driver.replace(driverPhone ? driverPhone[0] : '', '').replace(/[\s\-–:,]+$/, '').replace(/^[\s\-–:,]+/, '');
    const selectedDriver = notice.driver || read.driver || driverName;
    set('ownerName', selectedDriver || notice.owner || read.owner || v.chuXe);
    set('ownerPhone', notice.driverPhone || read.driverPhone || driverPhone?.[0] || (!selectedDriver ? notice.ownerPhone || read.ownerPhone : ''));
    set('plate', notice.plate || read.plate || v.bienSo || node?.bienSo);
    set('soKhungMay', [notice.vin || read.vin, read.soMay].filter(Boolean).join('/ ')); set('nhanHieu', read.nhanHieu || splitMake(v.hangXe).brand); set('loaiXe', read.loaiXe);
    set('trongTai', read.soCho ? (read.trongTai || '0') + '/ ' + read.soCho : read.trongTai); set('namSx', read.namSx);
    const when = String(v.ngayVTT || '').match(/\d{1,2}\/\d{1,2}\/\d{4}/); set('ngayTaiNan', when ? when[0] : ''); set('noiTaiNan', notice.diaDiem || v.diaDiemVTT);
    set('nguyenNhan', notice.dienBien || v.nguyenNhan);
    const vcx = String(v.vcx || '').toLowerCase();
    out.loaiTt = vcx && !/^(khong|không|no|-)/.test(vcx) || notice.loaiHinh?.vcx ? 'vcx' : '';
    return out;
  }
  // Gộp: dữ liệu hồ sơ < chỉnh sửa tay đã lưu (thongTinBienBan). items: lấy từ danh sách hạng mục tổn thất nếu chưa lưu.
  const normalizeInspector = item => ({name: oneLine(item?.name), phone: oneLine(item?.phone)});
  function buildData(node, damageItems) {
    const saved = node?.thongTinBienBan || {}, base = baseFromNode(node), data = {};
    KEYS.forEach(key => { data[key] = saved[key] !== undefined ? clean(saved[key]) : base[key] || ''; });
    // Bản đã lưu trước đây chép nguyên chuỗi "HÃNG / Hiệu xe: TÊN" vào ô Nhãn hiệu: dùng lại giá trị đã tách.
    if (saved.nhanHieu !== undefined && oneLine(saved.nhanHieu) === oneLine(node?.thongTinVuTonThat?.hangXe) && base.nhanHieu) data.nhanHieu = base.nhanHieu;
    data.loaiTt = saved.loaiTt !== undefined ? saved.loaiTt : base.loaiTt || '';
    data.yKienKh = saved.yKienKh || '';
    const inspectors = saved.extraInspectors;
    data.extraInspectors = (Array.isArray(inspectors) ? inspectors : Object.values(inspectors || {})).map(normalizeInspector);
    const savedItems = saved.itemsSaved ? (Array.isArray(saved.items) ? saved.items : Object.values(saved.items || {})) : null;
    data.items = (savedItems || itemsFromCase(damageItems)).map(normItem);
    return data;
  }

  // ---- Điền vào document.xml bằng ô đánh dấu {{khóa}} ----
  const textRun = text => esc(text).replace(/\r?\n/g, '</w:t><w:br/><w:t xml:space="preserve">');
  const mark = on => on ? '[ x ]' : '[   ]';
  function fillReportXml(xml, data) {
    data = data || {};
    const extras = (Array.isArray(data.extraInspectors) ? data.extraInspectors : Object.values(data.extraInspectors || {})).map(normalizeInspector).filter(item => item.name || item.phone);
    if (extras.length) {
      data = {...data, gdvName: [data.gdvName || '—', ...extras.map(item => item.name || '—')].join('\n'), gdvPhone: [data.gdvPhone || '—', ...extras.map(item => item.phone || '—')].join('\n')};
    }
    const date = String(data.ngay || '').match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/) || [];
    const fields = {
      day: date[1] ? pad(Number(date[1])) : '...', month: date[2] ? pad(Number(date[2])) : '...', year: date[3] || '...',
      ...Object.fromEntries(KEYS.map(key => [key, data[key]])),
      'box:loaiVcx': mark(data.loaiTt === 'vcx'), 'box:loaiTpb': mark(data.loaiTt === 'tpb'),
      'box:dongY': mark(data.yKienKh === 'dongY'), 'box:khongDongY': mark(data.yKienKh === 'khongDongY'), 'box:khac': mark(data.yKienKh === 'khac')
    };
    const fill = (text, extra) => text.replace(/\{\{([A-Za-z:.]+)\}\}/g, (all, key) => {
      const value = key in (extra || {}) ? extra[key] : fields[key];
      return value === undefined ? '' : textRun(String(value ?? ''));
    });
    const items = (data.items || []).map(normItem);
    // Dòng mẫu của bảng hạng mục được nhân bản cho từng hạng mục; không có hạng mục thì để lại một dòng trống.
    const rowPattern = /<w:tr[ >](?:(?!<\/w:tr>)[\s\S])*?\{\{it\.stt\}\}[\s\S]*?<\/w:tr>/;
    const rowXml = (String(xml).match(rowPattern) || [''])[0];
    const rows = (items.length ? items : [null]).map((item, index) => fill(rowXml, item ? {
      'it.stt': String(index + 1), 'it.ten': item.ten, 'it.moTa': item.moTa, 'it.sua': item.xuLy === 'sua' ? 'x' : '', 'it.thay': item.xuLy === 'thay' ? 'x' : '',
      'it.co': item.thuHoi === 'co' ? 'x' : '', 'it.khong': item.thuHoi === 'khong' ? 'x' : '', 'it.vu': item.vu
    } : {'it.stt': '', 'it.ten': '', 'it.moTa': '', 'it.sua': '', 'it.thay': '', 'it.co': '', 'it.khong': '', 'it.vu': ''})).join('');
    return fill(String(xml).replace(rowPattern, () => rows));
  }
  async function buildReportBlob(data) {
    if (typeof JSZip === 'undefined') throw new Error('Thiếu thư viện JSZip.');
    const response = await fetch(TEMPLATE_URL + '?v=1');
    if (!response.ok) throw new Error('Không tải được mẫu biên bản giám định.');
    const zip = await JSZip.loadAsync(await response.arrayBuffer()), file = zip.file('word/document.xml');
    if (!file) throw new Error('Mẫu biên bản giám định không hợp lệ.');
    zip.file('word/document.xml', fillReportXml(await file.async('string'), data));
    return zip.generateAsync({type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
  }

  // ---- Giao diện tab ----
  let lastItems = [];
  const CHEVRON = '<svg class="bb-dd-chev" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>';
  const CHECK = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
  // Mô tả thiệt hại có sẵn: dùng cùng danh sách với Garage khi khai báo tổn thất.
  const damagePresets = () => (typeof GA_DAMAGE_TYPES !== 'undefined' && Array.isArray(GA_DAMAGE_TYPES) ? GA_DAMAGE_TYPES : ['Trầy xước', 'Móp méo', 'Bể / Vỡ', 'Cong vênh', 'Rách', 'Bong tróc']);
  const DD_LISTS = {xuLy: XU_LY, thuHoi: THU_HOI};
  // Ô chọn tùy biến (đồng bộ kiểu menu của các bộ lọc khác): giá trị nằm ở input ẩn, danh sách mở bằng menu nổi.
  function dropdown(key, current) {
    const list = DD_LISTS[key], label = (list.find(([value]) => value === current) || list[0])[1];
    return '<div class="bb-dd"><input type="hidden" data-k="' + key + '" value="' + esc(current) + '"><button type="button" class="bb-dd-trigger" data-dd-open="' + key + '" data-v="' + esc(current) + '" aria-haspopup="listbox" aria-expanded="false"><span class="bb-dd-label">' + label + '</span>' + CHEVRON + '</button></div>';
  }
  function itemRow(item, index) {
    return '<tr data-bb-item><td class="bb-no"><span>' + (index + 1) + '</span></td>'
      + '<td><input type="text" data-k="ten" value="' + esc(item.ten) + '" placeholder="Chi tiết thiệt hại" autocomplete="off"></td>'
      + '<td><div class="bb-combo"><input type="text" data-k="moTa" data-combo="moTa" value="' + esc(item.moTa) + '" placeholder="Chọn hoặc nhập mô tả" autocomplete="off" aria-haspopup="listbox">' + CHEVRON + '</div></td>'
      + '<td>' + dropdown('xuLy', item.xuLy) + '</td><td>' + dropdown('thuHoi', item.thuHoi) + '</td>'
      + '<td><input type="text" data-k="vu" value="' + esc(item.vu) + '" autocomplete="off"></td>'
      + '<td><button type="button" class="bb-del" onclick="damageReportRemoveItem(this)" aria-label="Xóa hạng mục" title="Xóa hạng mục">×</button></td></tr>';
  }
  const radios = (name, list, current) => '<div class="an-chips">' + list.map(([value, label]) => '<label class="an-chip"><input type="radio" name="' + name + '" data-bb-radio="' + name + '" value="' + value + '"' + (value === current ? ' checked' : '') + '><b>' + label + '</b></label>').join('') + '</div>';
  function inspectorRow(item, index) {
    const n = index + 1;
    return '<div class="bb-inspector-row" data-bb-inspector>'
      + '<label class="an-field"><span>Giám định viên bổ sung ' + n + '</span><input type="text" data-inspector="name" value="' + esc(item.name) + '" placeholder="Nhập họ tên" autocomplete="name"></label>'
      + '<label class="an-field"><span>SĐT giám định viên bổ sung ' + n + '</span><input type="tel" data-inspector="phone" value="' + esc(item.phone) + '" placeholder="Nhập số điện thoại" autocomplete="tel"></label>'
      + '<button type="button" class="bb-inspector-remove" onclick="damageReportRemoveInspector(this)" aria-label="Xóa giám định viên bổ sung ' + n + '" title="Xóa giám định viên">×</button></div>';
  }
  function renderPane(node, damageItems) {
    lastItems = Array.isArray(damageItems) ? damageItems : lastItems;
    const data = buildData(node, lastItems), saved = node?.thongTinBienBan;
    const hint = saved ? 'Đã lưu chỉnh sửa biên bản' + (saved.at ? ' lúc ' + new Date(saved.at).toLocaleString('vi-VN') : '') + '. Có thể sửa tiếp trước khi tải.'
      : 'Biên bản được điền sẵn từ vụ tổn thất, giấy tờ xe và các hạng mục Garage đề xuất. Hãy kiểm tra, bổ sung ô còn trống rồi tải.';
    const field = ([key, label, kind]) => '<label class="an-field' + (kind === 'wide' || kind === 'area' ? ' is-wide' : '') + (data[key] ? ' is-filled' : '') + '"><span>' + label + '</span>'
      + (kind === 'area' ? '<textarea data-bb="' + key + '" rows="3" placeholder="Chưa có">' + esc(data[key]) + '</textarea>' : '<input type="text" data-bb="' + key + '" value="' + esc(data[key]) + '" placeholder="Chưa có" autocomplete="off">') + '</label>';
    const sections = SECTIONS.map(([title, fields], index) => {
      const extra = title === 'Phương tiện bị thiệt hại' ? '<div class="an-field is-wide"><span>Đối tượng giám định</span>' + radios('loaiTt', LOAI_TT, data.loaiTt) + '</div>' : '';
      const participantFields = title === 'Các bên tham gia'
        ? fields.slice(0, 2).map(field).join('') + '<div class="bb-inspectors"><div id="bbInspectors">' + data.extraInspectors.map(inspectorRow).join('') + '</div><button type="button" class="rs-btn bb-inspector-add" onclick="damageReportAddInspector()">+ Thêm giám định viên</button></div>' + fields.slice(2).map(field).join('')
        : fields.map(field).join('');
      return '<section class="an-card"><header><span class="an-ico bb-ico">' + String(index + 1) + '</span><h4>' + title + '</h4><em>0' + (index + 1) + '</em></header><div class="an-grid">' + extra + participantFields + '</div></section>';
    });
    const itemsCard = '<section class="an-card"><header><span class="an-ico bb-ico">3</span><h4>Hạng mục giám định</h4><em>' + pad(data.items.length) + '</em></header><div class="bb-items">'
      + '<table class="bb-table"><thead><tr><th>STT</th><th>Chi tiết thiệt hại</th><th>Mô tả thiệt hại</th><th>Giải quyết</th><th>Thu hồi vật tư</th><th>Vụ tổn thất</th><th></th></tr></thead><tbody id="bbItems">'
      + data.items.map(itemRow).join('') + '</tbody></table><div class="bb-add"><button type="button" class="rs-btn" onclick="damageReportAddItem()">+ Thêm hạng mục</button></div></div></section>';
    const opinion = '<section class="an-card"><header><span class="an-ico bb-ico">4</span><h4>Ý kiến khách hàng</h4><em>05</em></header><div class="an-grid"><div class="an-field is-wide"><span>Khách hàng</span>' + radios('yKienKh', Y_KIEN, data.yKienKh) + '</div>'
      + field(['yKienKhac', 'Nội dung ý kiến khác', 'wide']) + '</div></section>';
    // Thứ tự theo biên bản: thời gian, các bên, phương tiện, hạng mục, nhận xét, ý kiến KH, đơn vị sửa chữa
    const ordered = [sections[0], sections[1], sections[2], itemsCard, sections[3], opinion, sections[4]].join('');
    return '<div class="bb-bar"><p id="bbStatus" class="an-status" role="status" aria-live="polite">' + esc(hint) + '</p>'
      + '</div>'
      + '<div class="an-form bb-form" oninput="damageReportTouch()">' + ordered + '</div>';
  }
  // Nút trên thanh trên của trang (giống tab Thông báo tai nạn); chỉ hiện khi đang ở tab BB giám định (CSS).
  function renderActions() {
    return '<div class="an-top-actions bb-top-actions" role="group" aria-label="Biên bản giám định"><div class="an-action-group an-document-actions" role="group">'
      + '<button type="button" class="rs-btn an-action-btn an-save-btn" onclick="damageReportSave()"><span>Lưu</span></button>'
      + '<button type="button" class="rs-btn rs-btn-primary an-download-btn" aria-label="Tải biên bản giám định (.docx)" onclick="damageReportDownload()"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m-4-4 4 4 4-4M4 17v3h16v-3"/></svg><span>Tải biên bản</span><small>DOCX</small></button></div></div>';
  }
  function readFormRaw() { return readForm(true); }
  function readForm(keepEmpty) {
    const data = {soPhuLuc: clean(caseNode()?.thongTinBienBan?.soPhuLuc)};
    document.querySelectorAll('[data-bb]').forEach(el => { data[el.dataset.bb] = clean(el.value); });
    ['loaiTt', 'yKienKh'].forEach(name => { const on = document.querySelector('[data-bb-radio="' + name + '"]:checked'); data[name] = on ? on.value : ''; });
    data.extraInspectors = [...document.querySelectorAll('#bbInspectors [data-bb-inspector]')].map(row => normalizeInspector({name: row.querySelector('[data-inspector="name"]')?.value, phone: row.querySelector('[data-inspector="phone"]')?.value})).filter(item => keepEmpty || item.name || item.phone);
    data.items = [...document.querySelectorAll('#bbItems [data-bb-item]')].map(tr => {
      const get = key => tr.querySelector('[data-k="' + key + '"]')?.value;
      return normItem({ten: get('ten'), moTa: get('moTa'), xuLy: get('xuLy'), thuHoi: get('thuHoi'), vu: get('vu')});
    }).filter(item => keepEmpty || item.ten);
    return data;
  }
  function addInspector() {
    const list = document.getElementById('bbInspectors'); if (!list) return;
    list.insertAdjacentHTML('beforeend', inspectorRow({name: '', phone: ''}, list.children.length));
    touch(); list.lastElementChild?.querySelector('input')?.focus();
  }
  function removeInspector(button) {
    button.closest('[data-bb-inspector]')?.remove();
    const list = document.getElementById('bbInspectors');
    if (list) [...list.children].forEach((row, index) => {
      row.querySelectorAll('label > span').forEach((label, i) => { label.textContent = (i ? 'SĐT giám định viên bổ sung ' : 'Giám định viên bổ sung ') + (index + 1); });
      row.querySelector('button')?.setAttribute('aria-label', 'Xóa giám định viên bổ sung ' + (index + 1));
    });
    touch();
  }
  function renumber() {
    document.querySelectorAll('#bbItems .bb-no').forEach((cell, index) => { cell.firstElementChild.textContent = String(index + 1); });
  }
  function addItem() {
    const body = document.getElementById('bbItems'); if (!body) return;
    body.insertAdjacentHTML('beforeend', itemRow({ten: '', moTa: '', xuLy: 'sua', thuHoi: 'khong', vu: 'Vụ 1'}, body.children.length));
    body.lastElementChild.querySelector('input')?.focus();
  }
  function removeItem(button) { button.closest('[data-bb-item]')?.remove(); renumber(); }
  let dirty = false;
  function touch() { dirty = true; document.querySelectorAll('[data-bb]').forEach(el => el.closest('.an-field')?.classList.toggle('is-filled', !!el.value.trim())); }
  // Giữ chỉnh sửa dở (chưa lưu) khi trang kết quả vẽ lại theo dữ liệu realtime.
  const snapshot = () => dirty && document.getElementById('bbItems') ? readFormRaw() : null;
  function restore(root, snap) {
    if (!snap || !root) return;
    root.querySelectorAll('[data-bb]').forEach(el => { if (el.dataset.bb in snap) el.value = snap[el.dataset.bb]; });
    ['loaiTt', 'yKienKh'].forEach(name => root.querySelectorAll('[data-bb-radio="' + name + '"]').forEach(el => { el.checked = el.value === snap[name]; }));
    const body = root.querySelector('#bbItems'); if (body) body.innerHTML = snap.items.map(itemRow).join('');
    const inspectors = root.querySelector('#bbInspectors'); if (inspectors) inspectors.innerHTML = (snap.extraInspectors || []).map(inspectorRow).join('');
    dirty = true; touch();
  }
  const setStatus = message => { const el = document.getElementById('bbStatus'); if (el) el.textContent = message; };

  // ---- Menu nổi dùng chung cho ô chọn và gợi ý mô tả ----
  let menuHost = null, menuAnchor = null;
  const plain = value => String(value ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
  function closeMenu() {
    if (!menuHost) return;
    menuHost.remove(); menuHost = menuAnchor = null;
    document.querySelectorAll('.bb-dd-trigger[aria-expanded="true"]').forEach(btn => btn.setAttribute('aria-expanded', 'false'));
  }
  function openMenu(anchor, title, entries, current, onPick, hint) {
    closeMenu();
    const root = anchor.closest('.results-page') || document.body, rect = anchor.getBoundingClientRect();
    const menu = document.createElement('div');
    menu.className = 'bb-menu'; menu.setAttribute('role', 'listbox');
    menu.innerHTML = '<div class="bb-menu-head"><span>' + esc(title) + '</span>' + (hint ? '<small>' + esc(hint) + '</small>' : '') + '</div>'
      + (entries.length ? entries.map(([value, label]) => '<button type="button" role="option" class="bb-menu-item' + (value === current ? ' is-selected' : '') + '" data-value="' + esc(value) + '"><span>' + esc(label) + '</span>' + (value === current ? CHECK : '') + '</button>').join('') : '<div class="bb-menu-empty">Không có gợi ý — cứ nhập mô tả của bạn.</div>');
    menu.addEventListener('mousedown', event => event.preventDefault());   // giữ focus ở ô nhập khi bấm gợi ý
    menu.addEventListener('click', event => { const item = event.target.closest('.bb-menu-item'); if (item) { onPick(item.dataset.value); closeMenu(); } });
    root.appendChild(menu); menuHost = menu;
    menuAnchor = anchor; place();
  }
  // Đặt (và đặt lại khi cuộn/đổi cỡ cửa sổ) vị trí menu theo ô neo; ô neo biến mất thì đóng menu.
  function place() {
    if (!menuHost || !menuAnchor) return;
    if (!menuAnchor.isConnected) { closeMenu(); return; }
    const rect = menuAnchor.getBoundingClientRect(), menu = menuHost;
    menu.style.minWidth = Math.max(rect.width, 190) + 'px'; menu.style.maxHeight = '';
    menu.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - menu.offsetWidth - 8)) + 'px';
    const below = window.innerHeight - rect.bottom - 12, above = rect.top - 12, height = Math.min(menu.scrollHeight, 320);
    const up = below < Math.min(height, 200) && above > below;
    menu.style.maxHeight = Math.max(140, Math.min(320, up ? above : below)) + 'px';
    menu.style.top = (up ? Math.max(8, rect.top - Math.min(height, above) - 6) : rect.bottom + 6) + 'px';
  }
  function openChoice(button) {
    const key = button.dataset.ddOpen, holder = button.closest('.bb-dd'), input = holder.querySelector('input[type="hidden"]');
    if (button.getAttribute('aria-expanded') === 'true') { closeMenu(); return; }
    openMenu(button, key === 'xuLy' ? 'Hướng giải quyết' : 'Thu hồi vật tư', DD_LISTS[key], input.value, value => {
      input.value = value; button.dataset.v = value; button.querySelector('.bb-dd-label').textContent = DD_LISTS[key].find(([v]) => v === value)[1]; touch();
    });
    button.setAttribute('aria-expanded', 'true');
  }
  function openCombo(input) {
    const query = plain(input.value), all = damagePresets(), shown = all.filter(label => !query || plain(label).includes(query));
    openMenu(input, 'Mô tả có sẵn', (shown.length || !query ? (shown.length ? shown : all) : []).map(label => [label, label]), input.value.trim(), value => { input.value = value; touch(); }, 'Bấm để chọn');
  }
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('click', event => {
      const trigger = event.target.closest?.('[data-dd-open]');
      if (trigger) { openChoice(trigger); return; }
      if (!event.target.closest?.('.bb-menu') && !event.target.closest?.('[data-combo]') && !event.target.closest?.('.bb-combo')) closeMenu();
    });
    document.addEventListener('focusin', event => { const input = event.target.closest?.('[data-combo]'); if (input) openCombo(input); else if (!event.target.closest?.('.bb-menu')) closeMenu(); });
    document.addEventListener('input', event => { const input = event.target.closest?.('[data-combo]'); if (input) openCombo(input); });
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && menuHost) { closeMenu(); } });
    window.addEventListener('resize', place); document.addEventListener('scroll', place, true);
  }
  async function save(silent) {
    const ref = caseRef(); if (!ref) return;
    const data = readForm(); data.itemsSaved = true; data.at = Date.now();
    await ref.child('thongTinBienBan').set(data); dirty = false;
    if (!silent) toast('Đã lưu biên bản giám định.');
  }
  async function download() {
    try {
      setStatus('Đang tạo file…');
      const data = readForm(), blob = await buildReportBlob(data);
      save(true).catch(() => {});
      const name = 'Bien-ban-giam-dinh-' + (String(data.plate || 'xe').replace(/[^\w\-]+/g, '') || 'xe') + '.docx', url = URL.createObjectURL(blob), link = document.createElement('a');
      link.href = url; link.download = name; document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
      setStatus('Đã tải ' + name);
    } catch (error) { setStatus(error.message); toast(error.message, 'warning'); }
  }
  Object.assign(window, {damageReportSave: () => save(false).catch(error => toast('Không lưu được biên bản: ' + (error.message || error), 'warning')), damageReportDownload: download, damageReportAddInspector: addInspector, damageReportRemoveInspector: removeInspector, damageReportAddItem: addItem, damageReportRemoveItem: removeItem, damageReportTouch: touch});
  window.DamageReport = {buildData, baseFromNode, itemsFromCase, fillReportXml, buildReportBlob, renderPane, renderActions, snapshot, restore, KEYS};
})();
