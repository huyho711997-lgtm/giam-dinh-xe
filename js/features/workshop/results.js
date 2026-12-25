

    function updateAdjusterSummaryStats() {
      let totalMoney = 0;
      let approvedCount = 0;
      if (!localActiveRequestedItems) return;
      localActiveRequestedItems.forEach(item => {
        const decision = item.phuongAnDuyet || 'chua';
        if (decision === 'thay_moi' || decision === 'sua_chua') {
          totalMoney += Number(item.soTienDuyet || 0);
          approvedCount++;
        }
      });
      const summaryValNode = document.getElementById('adjusterSummaryTotalMoney');
      const summaryCountNode = document.getElementById('adjusterSummaryCount');
      if (summaryValNode) summaryValNode.textContent = totalMoney.toLocaleString('vi-VN') + ' đ';
      if (summaryCountNode) summaryCountNode.textContent = `${approvedCount} hạng mục`;
    }


    async function updateAdjusterDecision(requestIndex, phuongAn, soTien) {
      if (!localActiveRequestedItems[requestIndex]) return;
      if (typeof phuongAn !== 'undefined') {
        localActiveRequestedItems[requestIndex].phuongAnDuyet = phuongAn;
      }
      if (typeof soTien !== 'undefined') {
        localActiveRequestedItems[requestIndex].soTienDuyet = Number(soTien) || 0;
      }
      try {
        await dbNodeInstance.ref(`cases/${localActiveCaseNode.idCa}/hangMucYeuCauAnh`).set(localActiveRequestedItems);
        updateAdjusterSummaryStats();
      } catch (error) {
        console.error(error);
      }
    }


    // Chuyển tab nội dung ở trang chi tiết hồ sơ giám định.
    function switchResultsTab(trigger) {
      const key = trigger && trigger.dataset && trigger.dataset.tab;
      const root = trigger && trigger.closest('.rs-main-card');
      if (!key || !root) return;
      root.querySelectorAll('.rs-tab').forEach(tab => {
        const on = tab === trigger;
        tab.classList.toggle('is-active', on);
        tab.setAttribute('aria-selected', String(on));
        tab.tabIndex = on ? 0 : -1;
      });
      root.querySelectorAll('.rs-pane').forEach(pane => pane.classList.toggle('is-active', pane.dataset.pane === key));
      const search = root.querySelector('.rs-search');
      if (search) search.hidden = ['pool', 'info', 'notice', 'bb'].includes(key);
    }
    window.switchResultsTab = switchResultsTab;

    // Viết hoa chữ cái đầu của tên hạng mục (giữ nguyên phần còn lại; an toàn với tiếng Việt).
    function capitalizeFirstLetter(value) {
      const text = String(value == null ? '' : value).trim();
      return text ? text.charAt(0).toLocaleUpperCase('vi') + text.slice(1) : '';
    }
    window.capitalizeFirstLetter = capitalizeFirstLetter;

    // ── Liên kết Garage / kết quả & trả lại trạng thái ──────────────────────
    function caseShareLinks(caseId) {
      const base = `${getCleanOriginBaseUrl()}?idCa=${encodeURIComponent(caseId)}`;
      return { garage: base, result: `${base}&view=result` };
    }
    function canManageCaseNode(node) {
      const user = firebase.auth().currentUser;
      const isAdmin = String(activeUserProfile?.role || '').trim().toLowerCase() === 'admin';
      return !!user && (isAdmin || (node?.nguoiTao?.uid && node.nguoiTao.uid === user.uid));
    }
    function copyCaseShareLink(kind) {
      const id = localActiveCaseNode?.idCa;
      if (!id) return triggerToast('Không xác định được mã hồ sơ.', 'error');
      const links = caseShareLinks(id);
      executeTextCopyToClipboardRawString(window.TascoChrome.shareText(kind === 'result' ? 'result' : 'garage', localActiveCaseNode?.bienSo, links[kind] || links.garage), kind === 'result' ? 'Đã sao chép liên kết xem kết quả.' : 'Đã sao chép liên kết Garage.');
    }
    function openCaseShareLink(kind) {
      const id = localActiveCaseNode?.idCa;
      if (!id) return;
      window.open(caseShareLinks(id)[kind] || caseShareLinks(id).garage, '_blank', 'noopener');
    }
    // Trả hồ sơ về "Chờ điền": mở khóa để Garage nộp lại ảnh, giữ nguyên ảnh/ghi chú đã có.
    async function reopenCaseForGarage() {
      const node = localActiveCaseNode;
      if (!node?.idCa) return;
      if (node.trangThai !== STATUS_COMPLETED) return triggerToast('Hồ sơ đang ở trạng thái Chờ giám định.', 'error');
      if (!canManageCaseNode(node)) return triggerToast('Chỉ người tạo hồ sơ hoặc Admin mới được trả lại trạng thái.', 'error');
      const ok = await showConfirmModal('Trả lại trạng thái', 'Hồ sơ sẽ được mở khóa để Garage chỉnh sửa và gửi lại.', 'Trả lại', 'Hủy', {
        iconSvg: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7"/><polyline points="3 4 3 9 8 9"/></svg>',
        details: [['Biển số', node.bienSo || '—'], ['Garage', node.tenGara || '—'], ['Trạng thái', 'Đã giám định → Chờ giám định']],
        note: 'Ảnh và ghi chú đã có được giữ nguyên. Liên kết Garage sẽ mở lại.'
      });
      if (!ok) return;
      try {
        await dbNodeInstance.ref(`cases/${node.idCa}`).update({
          trangThai: STATUS_PENDING,
          garageSubmittedAt: null,
          reopenedAt: firebase.database.ServerValue.TIMESTAMP,
          reopenedBy: firebase.auth().currentUser?.email || ''
        });
        logUserActivity('CASE_REOPEN', `Trả lại trạng thái Chờ giám định cho xe BKS: ${node.bienSo || 'N/A'}`, { idCa: node.idCa, bienSo: node.bienSo });
        triggerToast('Đã trả hồ sơ về Chờ giám định. Gửi lại liên kết cho Garage.');
      } catch (err) {
        console.error(err);
        triggerToast('Không trả lại được trạng thái: ' + err.message, 'error');
      }
    }
    window.copyCaseShareLink = copyCaseShareLink;
    window.openCaseShareLink = openCaseShareLink;
    window.reopenCaseForGarage = reopenCaseForGarage;

    // Dựng HTML chi tiết hồ sơ giám định từ dữ liệu localActive*; dùng cho cả trang routed lẫn form (overlay).
    function buildResultDetailMarkup(backAction) {
      const completedItems = localActiveImageStack.filter(item => String(item.hangMucBaoGia || '').trim()).length;
      const completedEvidenceItems = localActiveRequestedItems.filter(item => normalizeEvidenceImageUrls(item).length).length;

      const ICON_DOWNLOAD = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>';
      const ICON_WARN = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>';
      const ICON_REPAIR = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"></path></svg>';
      const ICON_REPLACE = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"></polyline><polyline points="1 20 1 14 7 14"></polyline><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path></svg>';

      const imageResultsSection = (localActiveImageStack.length && localActiveRequestedItems.length) ? `
        <section class="rs-section">
          <div class="rs-section-head">
            <div>
              <h2>Bể ảnh giám định gốc</h2>
              <p>Kho ảnh chụp hiện trạng tổn thất do Giám định viên tải lên lúc lập hồ sơ.</p>
            </div>
            <span class="rs-count-pill">${String(localActiveImageStack.length).padStart(2,'0')} ảnh</span>
          </div>
          <div class="rs-pool">
            ${localActiveImageStack.map((item, index) => {
              const mappedItems = [];
              localActiveRequestedItems.forEach((reqItem, reqIdx) => {
                const urls = normalizeEvidenceImageUrls(reqItem);
                if (urls.includes(item.linkAnh)) {
                  mappedItems.push(reqItem.tenHangMuc || `Hạng mục ${reqIdx + 1}`);
                }
              });
              const mapLabel = mappedItems.length
                ? `<span class="rs-tag is-matched" title="${escapeAttributeData(mappedItems.join(', '))}">Đã khớp: ${escapeHtmlOutput(mappedItems.join(', '))}</span>`
                : `<span class="rs-tag">Chưa phân loại</span>`;
              return `
                <figure class="rs-pool-item">
                  <button type="button" class="rs-pool-thumb" aria-label="Xem ảnh ${index + 1}" onclick="openLightbox(localActiveImageStack.map(x => x.linkAnh), ${index})">
                    <img src="${escapeAttributeData(item.linkAnh)}" alt="Ảnh giám định ${index + 1}" loading="lazy" />
                  </button>
                  <figcaption><span class="rs-pool-name">Ảnh ${index + 1}</span>${mapLabel}</figcaption>
                </figure>
              `;
            }).join('')}
          </div>
        </section>
      ` : '';

      const canDelete = typeof firebase !== 'undefined' && canManageCaseNode(localActiveCaseNode);
      const ICON_TRASH = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6m5 0V4h4v2"></path></svg>';
      const renderThumbs = (urls, index) => {
        const MAX_VISIBLE = 3;
        const overflow = urls.length > MAX_VISIBLE;
        const shown = overflow ? urls.slice(0, MAX_VISIBLE) : urls;
        const remaining = urls.length - (MAX_VISIBLE - 1);
        return `<div class="rs-thumbs">${shown.map((url, imageIndex) => {
          const isLast = overflow && imageIndex === MAX_VISIBLE - 1;
          return `
            <button type="button" class="evidence-result-image rs-thumb" aria-label="Xem ảnh minh chứng ${imageIndex + 1}" onclick="openLightbox(normalizeEvidenceImageUrls(localActiveRequestedItems[${index}]), ${imageIndex}${canDelete ? `, ${index}` : ''})">
              <img src="${escapeAttributeData(url)}" alt="Ảnh minh chứng" loading="lazy">
              ${isLast ? `<span class="rs-thumb-more"><b>+${remaining}</b><i>ảnh</i></span>` : ''}
            </button>`;
        }).join('')}</div>`;
      };

      const pad2 = n => String(n).padStart(2, '0');
      const renderEvidenceRow = (item, index) => {
        const urls = normalizeEvidenceImageUrls(item);
        const proposal = item.phuongAnDeXuat
          ? `<div class="rs-meta ${item.phuongAnDeXuat === 'sua_chua' ? 'is-repair' : 'is-replace'}">${item.phuongAnDeXuat === 'sua_chua' ? ICON_REPAIR + '<span>Đề xuất: Sửa chữa</span>' : ICON_REPLACE + '<span>Đề xuất: Thay thế</span>'}</div>`
          : '';
        return `
          <tr>
            <td data-label="#" class="rs-col-num"><div class="evidence-request-number rs-num">${String(index+1).padStart(2,'0')}</div></td>
            <td data-label="Hạng mục" class="rs-col-item">
              ${getCategoryBadgeMarkup(item.tenHangMuc, item.taoBoiGara)}
              <strong class="rs-item-name">${escapeHtmlOutput(capitalizeFirstLetter(item.tenHangMuc) || `Hạng mục ${index+1}`)}</strong>
            </td>
            <td data-label="Hình ảnh minh chứng">${urls.length ? renderThumbs(urls, index) : '<span class="rs-empty">Garage chưa cung cấp ảnh</span>'}</td>
            <td data-label="Thông tin Garage" class="rs-col-note">
              ${item.mucDoHuHong ? `<div class="rs-meta is-level">${ICON_WARN}<span>Mô tả tổn thất: ${escapeHtmlOutput(item.mucDoHuHong)}</span></div>` : ''}
              ${proposal}
              ${item.ghiChuGarage && item.ghiChuGarage !== item.mucDoHuHong ? `<div class="rs-note">${escapeHtmlOutput(item.ghiChuGarage)}</div>` : ''}
              ${!item.mucDoHuHong && !item.phuongAnDeXuat && !item.ghiChuGarage ? '<span class="rs-empty">Chưa có thông tin</span>' : ''}
            </td>
            <td data-label="Thao tác" class="rs-col-act">${urls.length ? `<button type="button" class="rs-btn" onclick="downloadCategoryImages(${index})">${ICON_DOWNLOAD}<span>Tải về (${urls.length})</span></button>${canDelete ? `<button type="button" class="rs-btn rs-prune-btn" onclick="openEvidencePruner(${index})">${ICON_TRASH}<span>Xoá ảnh</span></button>` : ''}` : '<span class="rs-empty">—</span>'}</td>
          </tr>`;
      };

      const GROUP_ORDER = ['overall', 'documents', 'damages'];
      const GROUP_LABEL = { overall: 'Ảnh tổng thể', documents: 'Giấy tờ', damages: 'Ảnh tổn thất' };
      const groupBuckets = { overall: { rows: [] }, documents: { rows: [] }, damages: { rows: [] } };
      localActiveRequestedItems.forEach((item, index) => {
        const info = getCategoryGroupInfo(item.tenHangMuc, !!item.taoBoiGara, item);
        const bucket = groupBuckets[info.key] || groupBuckets.damages;
        bucket.info = bucket.info || info;
        bucket.rows.push({ item, index });
      });
      const defaultTab = 'info';

      const paneMarkup = key => {
        const { info, rows } = groupBuckets[key];
        const done = rows.filter(({ item }) => normalizeEvidenceImageUrls(item).length).length;
        const head = `
          <div class="rs-group-head">
            ${info ? `<span class="rs-group-icon" style="color:${info.color};background:${info.badgeBg}">${info.iconSvg}</span>` : ''}
            <div class="rs-group-title"><h3>${GROUP_LABEL[key]}</h3><p>${info ? escapeHtmlOutput(info.subtitle) : 'Chưa có hạng mục nào trong nhóm này.'}</p></div>
            <span class="rs-count-pill">${pad2(done)}/${pad2(rows.length)}</span>
          </div>`;
        if (!rows.length) return `<div class="rs-pane rs-group ${key === defaultTab ? 'is-active' : ''}" data-pane="${key}">${head}<div class="rs-empty-state">Chưa có hạng mục nào trong nhóm này.</div></div>`;
        return `
          <div class="rs-pane rs-group ${key === defaultTab ? 'is-active' : ''}" data-pane="${key}">
            ${head}
            <div class="rs-table-shell">
              <table class="p-table rs-table">
                <thead>
                  <tr>
                    <th class="rs-col-num">#</th>
                    <th class="rs-col-item">Hạng mục yêu cầu</th>
                    <th>Hình ảnh minh chứng từ Garage</th>
                    <th class="rs-col-note">Thông tin Garage</th>
                    <th class="rs-col-act">Thao tác</th>
                  </tr>
                </thead>
                <tbody>${rows.map(({ item, index }) => renderEvidenceRow(item, index)).join('')}</tbody>
              </table>
            </div>
            <div class="rs-group-empty" hidden>Không có hạng mục nào khớp với từ khóa trong nhóm này.</div>
          </div>`;
      };

      const tabsMarkup = [
        { key: 'info', label: 'Thông tin hồ sơ', count: null },
        { key: 'notice', label: 'Thông báo tai nạn', count: null },
        { key: 'bb', label: 'BB giám định', count: null },
        ...GROUP_ORDER.map(key => ({ key, label: GROUP_LABEL[key], count: groupBuckets[key].rows.length })),
        ...(imageResultsSection ? [{ key: 'pool', label: 'Bể ảnh gốc', count: localActiveImageStack.length }] : [])
      ].map(tab => `
        <button type="button" class="rs-tab ${tab.key === defaultTab ? 'is-active' : ''}" role="tab" id="rsTab_${tab.key}" data-tab="${tab.key}" aria-selected="${tab.key === defaultTab}" tabindex="${tab.key === defaultTab ? 0 : -1}" onclick="switchResultsTab(this)">
          <span>${tab.label}</span>${tab.count == null ? '' : `<b>${pad2(tab.count)}</b>`}
        </button>`).join('');

      const totalItems = localActiveRequestedItems.length;
      const pendingItems = totalItems - completedEvidenceItems;
      const percentDone = totalItems ? Math.round((completedEvidenceItems / totalItems) * 100) : 0;
      const node = localActiveCaseNode || {};
      const creatorName = node.nguoiTao?.tenHienThi || node.nguoiTao?.email || 'Hồ sơ trước phiên bản mới';
      const creatorMeta = [node.nguoiTao?.chucDanh, node.nguoiTao?.donVi].filter(Boolean).join(' · ');
      const createdAt = formatCaseTimestamp(node.createdAt);
      const statusText = node.trangThai === STATUS_COMPLETED ? 'Đã giám định' : 'Chờ giám định';
      const statusDone = node.trangThai === STATUS_COMPLETED;
      const fact = (label, value, extra = '') => `<div><dt>${label}</dt><dd>${value}${extra}</dd></div>`;
      const intake = node.thongTinVuTonThat || null;
      const linkPhones = text => escapeHtmlOutput(String(text)).replace(/(?<![\d])(0\d{9,10})(?![\d])/g, '<a class="rs-tel" href="tel:$1" onclick="event.stopPropagation()">$1</a>');
      const infoRow = (label, value, wide) => value ? `<div class="rs-info-item${wide ? ' is-wide' : ''}${wide === 2 ? ' is-full' : ''}"><dt>${label}</dt><dd>${linkPhones(value)}</dd></div>` : '';
      const infoIcons = {
        file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
        car: '<path d="M5 16l1.5-5.5A2 2 0 0 1 8.4 9h7.2a2 2 0 0 1 1.9 1.5L19 16"/><rect x="3" y="16" width="18" height="4" rx="1.5"/><circle cx="7.5" cy="18" r=".6"/><circle cx="16.5" cy="18" r=".6"/>',
        users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M16 5.2a3.2 3.2 0 0 1 0 5.6M18 14.5A6 6 0 0 1 21 20"/>'
      };
      // Mỗi nhóm là một hàng: tiêu đề bên trái, các ô thông tin dàn ngang bên phải (cùng kiểu tab Thông báo tai nạn).
      const infoCard = (title, rowsHtml, iconKey, index) => rowsHtml.trim() ? `<section class="rs-info-row"><header><span class="an-ico"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${infoIcons[iconKey]}</svg></span><h4>${title}</h4><em>0${index}</em></header><dl class="rs-info-fields">${rowsHtml}</dl></section>` : '';
      const infoPaneMarkup = (() => {
        const v = intake || {};
        const claim = ['maVuTonThat', 'hienTruong', 'diaDiemVTT', 'nguyenNhan', 'moTaTonThat', 'ngayThongBao', 'ngayVTT']
          .map(key => infoRow(({ maVuTonThat: 'Mã số vụ tổn thất', hienTruong: 'Hiện trường', diaDiemVTT: 'Địa điểm VTT', nguyenNhan: 'Nguyên nhân', moTaTonThat: 'Mô tả tổn thất', ngayThongBao: 'Ngày thông báo', ngayVTT: 'Ngày tổn thất' })[key], v[key], key === 'moTaTonThat' ? 2 : ['diaDiemVTT', 'nguyenNhan'].includes(key))).join('');
        const vehicle = [['Biển số xe', v.bienSo || node.bienSo], ['Chủ xe', v.chuXe], ['Hãng / hiệu xe', v.hangXe], ['VCX', v.vcx, 1], ['Hiệu lực', v.hieuLuc, 1], ['Đơn vị cấp đơn', v.donViCapDon]].map(([l, x, w]) => infoRow(l, x, w)).join('');
        const people = [['Lái xe', v.laiXe], ['Người liên hệ', v.nguoiLienHe], ['GĐHT', v.gdht], ['GĐCT', v.gdct], ['Cán bộ xử lý', v.canBoXuLy]].map(([l, x]) => infoRow(l, x)).join('');
        const empty = intake ? '' : `<div class="rs-empty-state rs-info-empty">Hồ sơ chưa có thông tin vụ tổn thất ban đầu.${typeof hasUserPermission === 'function' && hasUserPermission('list', 'edit') && node.idCa ? ` <button type="button" class="rs-btn" onclick="triggerEditCaseFlow(${escapeAttributeData(JSON.stringify(node.idCa))})">Bổ sung thông tin</button>` : ''}</div>`;
        return `<div class="rs-info-grid">${empty}${infoCard('Vụ tổn thất', claim, 'file', 1)}${infoCard('Phương tiện & bảo hiểm', vehicle, 'car', 2)}${infoCard('Liên hệ & xử lý', people, 'users', 3)}</div>`;
      })();

      return `
        <div class="portal-shell results-page" data-results-case="${escapeAttributeData(node.idCa || node.id || '')}" role="dialog" aria-modal="true" aria-label="Chi tiết hồ sơ giám định">
          <header class="rs-topbar">
            <button type="button" class="rs-back" aria-label="Quay lại danh sách hồ sơ" onclick="${backAction}">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>
            </button>
            <div class="rs-topbar-copy">
              <span class="rs-eyebrow">Hồ sơ giám định · Xe cơ giới</span>
              <h1>Hồ sơ giám định từ xa</h1>
            </div>
            ${window.AccidentNotice ? window.AccidentNotice.renderActions() : ''}
            ${window.DamageReport ? window.DamageReport.renderActions() : ''}
            ${statusDone && canManageCaseNode(node) ? `<button type="button" class="rs-btn rs-reopen-btn" title="Mở khóa để Garage bổ sung hoặc sửa ảnh rồi gửi lại. Dữ liệu cũ được giữ nguyên." onclick="reopenCaseForGarage()"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"/><polyline points="3 4 3 9 8 9"/></svg><span>Trả lại trạng thái</span></button>` : ''}
            ${completedEvidenceItems > 0 ? `<button type="button" class="rs-btn rs-zip-btn" aria-label="Tải toàn bộ ảnh (.ZIP)" onclick="downloadAllCategoriesZip()">${ICON_DOWNLOAD}<span>Tải toàn bộ ảnh (.ZIP)</span></button>` : ''}
          </header>
          <div class="rs-layout">
            <aside class="rs-side">
              <section class="rs-record">
                <div class="rs-record-head"><span>Hồ sơ đang mở</span><em class="${statusDone ? 'is-done' : ''}">${escapeHtmlOutput(statusText)}</em></div>
                <strong class="rs-plate">${escapeHtmlOutput(node.bienSo || 'Chưa có biển số')}</strong>
                <span class="rs-record-sub">${escapeHtmlOutput(node.tenGara || 'Chưa xác định garage')}</span>
              </section>
              <section class="rs-side-card">
                <h4>Thông tin đối chiếu</h4>
                <dl class="rs-facts">
                  ${fact('Mã hồ sơ', escapeHtmlOutput(node.idCa || node.id || '—'))}
                  ${fact('Garage phụ trách', escapeHtmlOutput(node.tenGara || '—'))}
                  ${fact('Người tạo hồ sơ', escapeHtmlOutput(creatorName), creatorMeta ? `<small>${escapeHtmlOutput(creatorMeta)}</small>` : '')}
                  ${fact('Thời gian tạo', `${escapeHtmlOutput(createdAt.date)} · ${escapeHtmlOutput(createdAt.time)}`)}
                  ${fact('Ảnh hiện trạng', `${Number(node.soLuongAnh || localActiveImageStack.length)} ảnh`)}
                  ${fact('Hạng mục cần ảnh', `${Number(node.soLuongHangMucYeuCauAnh || totalItems)} hạng mục`)}
                </dl>
              </section>
              ${node.idCa ? `<section class="rs-side-card rs-links-card">
                <h4>Link giám định từ xa</h4>
                <div class="rs-link-row"><div><b>Liên kết Garage</b><small>${statusDone ? 'Đang khóa vì Garage đã gửi hồ sơ' : 'Garage nhập hạng mục và tải ảnh'}</small></div><span><button type="button" class="rs-btn" onclick="copyCaseShareLink('garage')">Sao chép</button><button type="button" class="rs-btn rs-btn-icon" aria-label="Mở liên kết Garage" title="Mở liên kết Garage" onclick="openCaseShareLink('garage')">↗</button></span></div>
              </section>` : ''}
              <section class="rs-side-card">
                <h4>Tiến độ bổ sung ảnh</h4>
                <div class="rs-progress-stats">
                  <div class="is-green"><strong>${pad2(completedEvidenceItems)}</strong><span>Đã có ảnh</span></div>
                  <div class="is-red"><strong>${pad2(pendingItems)}</strong><span>Chưa có ảnh</span></div>
                  <div><strong>${pad2(totalItems)}</strong><span>Tổng</span></div>
                </div>
                <div class="rs-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percentDone}"><i style="width:${percentDone}%"></i></div>
                <p class="rs-hint">Hoàn thành ${percentDone}% hạng mục Garage được yêu cầu cung cấp ảnh.</p>
              </section>
            </aside>
            <section class="rs-main-card">
              <div class="rs-tabs" role="tablist" aria-label="Nhóm nội dung hồ sơ">${tabsMarkup}</div>
              <div class="rs-tab-content">
                <div class="rs-search" ${['pool', 'info', 'notice', 'bb'].includes(defaultTab) ? 'hidden' : ''}>
                  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
                  <input type="text" id="searchHangMucInput" placeholder="Tìm kiếm hạng mục... (VD: cản trước, kính, vè...)" oninput="filterHangMucRows(this.value)" autocomplete="off" />
                </div>
                <div id="hangMucEvidenceGroups">
                  <div class="rs-pane ${defaultTab === 'info' ? 'is-active' : ''}" data-pane="info">${infoPaneMarkup}</div>
                  <div class="rs-pane" data-pane="notice">${window.AccidentNotice ? window.AccidentNotice.renderPane(node) : ''}</div>
                  <div class="rs-pane" data-pane="bb">${window.DamageReport ? window.DamageReport.renderPane(node, groupBuckets.damages.rows.map(({ item }) => item)) : ''}</div>
                  ${GROUP_ORDER.map(paneMarkup).join('')}
                  ${imageResultsSection ? `<div class="rs-pane ${defaultTab === 'pool' ? 'is-active' : ''}" data-pane="pool">${imageResultsSection}</div>` : ''}
                </div>
              </div>
            </section>
          </div>
        </div>`;
    }

    function renderPortalResultReadOnlyView(renderMode) {
      if (!localActiveImageStack.length && !localActiveRequestedItems.length) return renderErrorLayoutState('Không thể cấu trúc dữ liệu kết quả của hồ sơ.');
      const previousPage = rootContainer.querySelector('.results-page');
      const currentCase = String(localActiveCaseNode?.idCa || localActiveCaseNode?.id || '');
      const previousTab = previousPage?.dataset.resultsCase === currentCase ? previousPage.querySelector('.rs-tab.is-active')?.dataset.tab : null;
      rootContainer.innerHTML = buildResultDetailMarkup("navigateHeaderTab('list')");
      if (previousTab) rootContainer.querySelector(`.rs-tab[data-tab="${previousTab}"]`)?.click();
      if (renderMode === 'result') updateAdjusterSummaryStats();
      initializeSidebarCollapse();
    }

    // ---- Form chi tiết (overlay) mở trực tiếp trên danh sách hồ sơ giám định, giống form hồ sơ bồi thường ----
    const InspectionDetailForm = (() => {
      const HOST_ID = 'inspectionDetailOverlay';
      let ref = null, handler = null, returnFocus = null, openKey = null, startTab = null;

      function host() { return document.getElementById(HOST_ID); }
      function detach() {
        if (ref && handler) ref.off('value', handler);
        ref = handler = null;
      }
      function paint(markup) {
        let el = host();
        if (!el) {
          el = document.createElement('div');
          el.id = HOST_ID;
          document.body.appendChild(el);
        }
        // Giữ nguyên tab đang xem và vị trí cuộn khi dữ liệu realtime cập nhật.
        const activeTab = el.querySelector('.rs-tab.is-active')?.dataset.tab || startTab;
        const search = el.querySelector('#searchHangMucInput')?.value || '';
        const content = el.querySelector('.rs-tab-content')?.scrollTop || 0;
        // Giữ các ô Thông báo tai nạn người dùng đang sửa dở (chưa lưu) khi dữ liệu realtime vẽ lại trang.
        const dirty = {}, dirtyBoxes = {};
        el.querySelectorAll('[data-an]').forEach(field => { if (field.value !== field.defaultValue) dirty[field.dataset.an] = field.value; });
        el.querySelectorAll('[data-an-box]').forEach(field => { if (field.checked !== field.defaultChecked) dirtyBoxes[field.dataset.anBox] = field.checked; });
        const bbSnap = window.DamageReport ? window.DamageReport.snapshot() : null;
        el.innerHTML = markup;
        if (bbSnap) window.DamageReport.restore(el, bbSnap);
        el.querySelectorAll('[data-an]').forEach(field => { if (field.dataset.an in dirty) field.value = dirty[field.dataset.an]; });
        el.querySelectorAll('[data-an-box]').forEach(field => { if (field.dataset.anBox in dirtyBoxes) field.checked = dirtyBoxes[field.dataset.anBox]; });
        if (typeof window.accidentNoticeTouch === 'function') window.accidentNoticeTouch();
        if (activeTab) el.querySelector(`.rs-tab[data-tab="${activeTab}"]`)?.click();
        const input = el.querySelector('#searchHangMucInput');
        if (input && search) { input.value = search; filterHangMucRows(search); }
        const area = el.querySelector('.rs-tab-content');
        if (area) area.scrollTop = content;
        return el;
      }
      function showMessage(text) {
        paint(`<div class="portal-shell results-page" role="dialog" aria-modal="true"><header class="rs-topbar"><button type="button" class="rs-back" aria-label="Đóng" onclick="closeInspectionDetail()"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg></button><div class="rs-topbar-copy"><span class="rs-eyebrow">Hồ sơ giám định · Xe cơ giới</span><h1>${escapeHtmlOutput(text)}</h1></div></header></div>`);
      }
      function open(caseKey, tab) {
        if (!caseKey || typeof dbNodeInstance === 'undefined' || !dbNodeInstance) return;
        startTab = typeof tab === 'string' && /^[a-z0-9_-]+$/i.test(tab) ? tab : null; // tab lấy từ đường dẫn (?tab=…)
        if (!host()) returnFocus = document.activeElement;
        detach();
        openKey = caseKey;
        document.body.classList.add('inspection-detail-open');
        showMessage('Đang tải hồ sơ…');
        ref = dbNodeInstance.ref(`cases/${caseKey}`);
        handler = snapshot => {
          const data = snapshot.val();
          if (!data) return showMessage('Hồ sơ không tồn tại hoặc đã bị xóa.');
          const user = firebase.auth().currentUser;
          const isAdmin = activeUserProfile && String(activeUserProfile.role || '').trim().toLowerCase() === 'admin';
          if (user && !isAdmin && data.nguoiTao && data.nguoiTao.uid !== user.uid) return showMessage('Bạn không có quyền truy cập hồ sơ này.');
          localActiveCaseNode = data;
          localActiveImageStack = Array.isArray(data.hinhAnh) ? data.hinhAnh : Object.values(data.hinhAnh || {});
          localActiveRequestedItems = Array.isArray(data.hangMucYeuCauAnh) ? data.hangMucYeuCauAnh : Object.values(data.hangMucYeuCauAnh || {});
          if (!localActiveImageStack.length && !localActiveRequestedItems.length) return showMessage('Không thể cấu trúc dữ liệu kết quả của hồ sơ.');
          window.activeResultsCaseKey = caseKey;
          paint(buildResultDetailMarkup('closeInspectionDetail()'));
          startTab = null;
          if (window.AccidentNotice) window.AccidentNotice.syncRemoved();   // không gọi AI khi mở hồ sơ
          if (!host().dataset.focused) { host().dataset.focused = '1'; host().querySelector('.rs-back')?.focus({ preventScroll: true }); }
        };
        ref.on('value', handler, error => showMessage('Lỗi kết nối: ' + error.message));
      }
      function close() {
        detach();
        openKey = null;
        host()?.remove();
        document.body.classList.remove('inspection-detail-open');
        if (returnFocus?.isConnected && returnFocus.getClientRects().length) returnFocus.focus({ preventScroll: true });
        returnFocus = null;
      }
      document.addEventListener('keydown', event => {
        if (!host() || event.defaultPrevented || event.key !== 'Escape') return;
        if (document.getElementById('evidencePruner')) return closeEvidencePruner();
        if (document.getElementById('lightbox')?.classList.contains('show')) return;
        event.preventDefault();
        close();
      });
      return { open, close, isOpen: () => !!host() };
    })();
    window.InspectionDetailIsOpen = () => InspectionDetailForm.isOpen();
    function openInspectionDetail(caseKey, tab) { InspectionDetailForm.open(caseKey, tab); }
    function closeInspectionDetail() { InspectionDetailForm.close(); }
    window.openInspectionDetail = openInspectionDetail;
    window.closeInspectionDetail = closeInspectionDetail;


    function compileRawTextSummaryReportBlock() {
      const node = localActiveCaseNode || {};
      const outputLinesBuffer = [];

      outputLinesBuffer.push('==================================================');
      outputLinesBuffer.push('   BIÊN BẢN TỔNG HỢP HẠNG MỤC PHƯƠNG TIỆN CƠ GIỚI   ');
      outputLinesBuffer.push('==================================================');
      outputLinesBuffer.push(`- Mã ca giám định:    ${node.idCa || ''}`);
      outputLinesBuffer.push(`- Biển kiểm soát xe:  ${node.bienSo || ''}`);
      outputLinesBuffer.push(`- Đơn vị sửa chữa:    ${node.tenGara || ''}`);
      outputLinesBuffer.push(`- Người tạo hồ sơ:    ${node.nguoiTao?.tenHienThi || node.nguoiTao?.email || 'Không ghi nhận'}`);
      outputLinesBuffer.push(`- Tình trạng dữ liệu: ${node.trangThai || ''}`);
      outputLinesBuffer.push('--------------------------------------------------\n');

      localActiveImageStack.forEach((item, index) => {
        outputLinesBuffer.push(`[VÙNG ẢNH KHAI BÁO SỐ ${index + 1}]`);
        outputLinesBuffer.push(`+ Chi tiết hạng mục bộ phận: \n${item.hangMucBaoGia || 'Không ghi nhận hạng mục.'}`);
        outputLinesBuffer.push(`+ URL ảnh chứng cứ gốc: ${item.linkAnh || ''}`);
        outputLinesBuffer.push('');
      });

      localActiveRequestedItems.forEach((item,index) => {
        outputLinesBuffer.push(`[HẠNG MỤC YÊU CẦU ẢNH SỐ ${index + 1}]`);
        outputLinesBuffer.push(`+ Tên hạng mục: ${item.tenHangMuc || ''}`);
        if (item.mucDoHuHong) outputLinesBuffer.push(`+ Mức độ hư hỏng: ${item.mucDoHuHong}`);
        if (item.phuongAnDeXuat) outputLinesBuffer.push(`+ Phương án Gara đề xuất: ${item.phuongAnDeXuat === 'sua_chua' ? 'Sửa chữa' : 'Thay thế'}`);
        if (item.ghiChuGarage) outputLinesBuffer.push(`+ Ghi chú Garage: ${item.ghiChuGarage}`);
        const decisionText = {
          'chua': 'Chưa phê duyệt',
          'thay_moi': 'Đồng ý thay mới',
          'sua_chua': 'Đồng ý sửa chữa',
          'tu_choi': 'Từ chối bồi thường'
        }[item.phuongAnDuyet || 'chua'];
        const amount = Number(item.soTienDuyet || 0).toLocaleString('vi-VN') + ' đ';
        outputLinesBuffer.push(`+ Phương án GĐV duyệt: ${decisionText}`);
        outputLinesBuffer.push(`+ Số tiền duyệt: ${amount}`);
        const urls = normalizeEvidenceImageUrls(item);
        if (urls.length) urls.forEach((url,imageIndex) => outputLinesBuffer.push(`+ Ảnh Garage ${imageIndex + 1}: ${url}`));
        else outputLinesBuffer.push('+ Ảnh Garage: Chưa cung cấp.');
        outputLinesBuffer.push('');
      });

      return outputLinesBuffer.join('\n');
    }


    function executeCopyAggregatedRawText() {
      executeTextCopyToClipboardRawString(compileRawTextSummaryReportBlock());
    }
