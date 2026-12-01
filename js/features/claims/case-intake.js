// Gán thông tin ban đầu của vụ tổn thất khi khởi tạo hồ sơ giám định: dán mẫu tin nhắn → tự tách trường.
// Dùng lại parseDamageReportText (pending-editor.js); bổ sung các trường mẫu GĐHT/GĐCT, Hiệu lực, Chủ xe.
(function () {
  const FIELDS = [
    ['maVuTonThat', 'Mã số vụ tổn thất'], ['bienSo', 'Biển số xe'], ['hienTruong', 'Hiện trường'],
    ['diaDiemVTT', 'Địa điểm VTT'], ['nguyenNhan', 'Nguyên nhân'], ['moTaTonThat', 'Mô tả tổn thất'],
    ['ngayThongBao', 'Ngày thông báo'], ['ngayVTT', 'Ngày tổn thất'], ['laiXe', 'Lái xe'], ['nguoiLienHe', 'Người liên hệ'],
    ['chuXe', 'Chủ xe'], ['hangXe', 'Hãng / hiệu xe'], ['vcx', 'VCX'], ['hieuLuc', 'Hiệu lực'],
    ['donViCapDon', 'Đơn vị cấp đơn'], ['canBoXuLy', 'Cán bộ xử lý'], ['gdht', 'GĐHT'], ['gdct', 'GĐCT']
  ];
  const escapeText = value => (typeof escapeHtmlOutput === 'function' ? escapeHtmlOutput(value) : String(value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch])));

  function lineValue(text, labels) {
    for (const label of labels) {
      const match = text.match(new RegExp('(?:^|\\n)[\\s\\-•*]*' + label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[ \\t]*[:=][ \\t]*([^\\n]*)', 'i'));
      if (match) { const value = match[1].trim(); if (value && value !== '-') return value; }
    }
    return '';
  }

  // Tách mẫu thành object; trường không có thì bỏ. "Hiện trường: Không / BSX: 47H…" nằm cùng một dòng nên tách dòng trước.
  function parseCaseIntake(rawText) {
    const text = String(rawText || '').replace(/\r/g, '').replace(/\s+\/\s*(BSX|Biển số)\s*[:=]/gi, '\n- $1:');
    const base = typeof parseDamageReportText === 'function' ? parseDamageReportText(text) : {};
    const data = {};
    FIELDS.forEach(([key]) => { if (base[key]) data[key] = String(base[key]).trim(); });
    const extras = {
      chuXe: ['Chủ xe', 'Chủ phương tiện'], hieuLuc: ['Hiệu lực', 'Thời hạn bảo hiểm'],
      gdht: ['GĐHT'], gdct: ['GĐCT']
    };
    Object.entries(extras).forEach(([key, labels]) => { const v = lineValue(text, labels); if (v) data[key] = v; });
    const hang = lineValue(text, ['Hãng xe']), hieu = lineValue(text, ['Hiệu xe']);
    if (hang || hieu) data.hangXe = [hang, hieu ? '/ Hiệu xe: ' + hieu : ''].filter(Boolean).join(' ');
    if (data.bienSo) data.bienSo = data.bienSo.replace(/[^\w.\- ]/g, '').trim();
    return data;
  }

  function renderCaseIntakePreview(data) {
    const rows = FIELDS.filter(([key]) => data[key]).map(([key, label]) => `<div class="intake-row"><dt>${label}</dt><dd>${escapeText(data[key])}</dd></div>`).join('');
    const count = FIELDS.filter(([key]) => data[key]).length;
    return rows ? `<div class="intake-preview-head"><span class="intake-preview-mark" aria-hidden="true">✓</span><strong>Đã nhận diện ${count} thông tin</strong><span>Kiểm tra lại trước khi tạo hồ sơ</span></div><dl class="intake-list">${rows}</dl>` : '<p class="intake-empty">Chưa nhận diện được trường nào. Kiểm tra lại mẫu (mỗi dòng dạng “Tên trường: giá trị”).</p>';
  }

  function applyCaseIntake() {
    const area = document.getElementById('txtCaseIntake');
    const preview = document.getElementById('caseIntakePreview');
    if (!area) return;
    const raw = area.value.trim();
    if (!raw) { window.caseIntakeDraft = null; if (preview) preview.innerHTML = ''; return; }
    const data = parseCaseIntake(raw);
    window.caseIntakeDraft = Object.keys(data).length ? Object.assign(data, { rawText: raw.slice(0, 4000) }) : null;
    if (preview) preview.innerHTML = renderCaseIntakePreview(data);
    const plate = document.getElementById('txtPlateNumber');
    if (plate && data.bienSo && !plate.value.trim()) plate.value = data.bienSo;
  }

  function clearCaseIntake() {
    window.caseIntakeDraft = null;
    const area = document.getElementById('txtCaseIntake'), preview = document.getElementById('caseIntakePreview');
    if (area) area.value = '';
    if (preview) preview.innerHTML = '';
  }

  function renderCaseIntakeBlock() {
    const draft = window.caseIntakeDraft;
    return `<section class="case-intake" aria-labelledby="caseIntakeTitle">
      <div class="case-intake-head">
        <span class="case-intake-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/></svg></span>
        <div class="case-intake-heading"><div class="case-intake-title-line"><h3 id="caseIntakeTitle">Thông tin vụ tổn thất ban đầu</h3><span class="case-intake-optional">Không bắt buộc</span></div><p id="caseIntakeHelp">Dán nội dung vụ tổn thất để tự nhận diện các thông tin trong hồ sơ.</p></div>
        <button type="button" class="case-intake-clear" onclick="clearCaseIntake()" title="Xóa nội dung vụ tổn thất"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg><span>Xóa nội dung</span></button>
      </div>
      <label class="case-intake-label" for="txtCaseIntake">Nội dung vụ tổn thất</label>
      <textarea id="txtCaseIntake" class="input-premium case-intake-area" rows="5" aria-describedby="caseIntakeHelp" placeholder="Ví dụ:
GĐHT: Nguyễn Văn A
- Hiện trường: Không / BSX: 47H16260
- Địa điểm VTT: …
- Nguyên nhân: …
- Mô tả tổn thất: …" oninput="applyCaseIntake()">${draft && draft.rawText ? escapeText(draft.rawText) : ''}</textarea>
      <div id="caseIntakePreview" class="case-intake-preview" aria-live="polite">${draft ? renderCaseIntakePreview(draft) : ''}</div>
    </section>`;
  }

  window.parseCaseIntake = parseCaseIntake;
  window.applyCaseIntake = applyCaseIntake;
  window.clearCaseIntake = clearCaseIntake;
  window.renderCaseIntakeBlock = renderCaseIntakeBlock;
  window.CASE_INTAKE_FIELDS = FIELDS;
})();
