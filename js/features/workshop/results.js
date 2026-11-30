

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


    // Thu gọn / mở rộng thẻ tổng (hero) và từng nhóm hạng mục trên trang kết quả.
    function toggleResultsCollapse(trigger) {
      const target = trigger && trigger.closest('.rs-hero, .rs-group');
      if (!target) return;
      const collapsed = target.classList.toggle('is-collapsed');
      target.querySelectorAll(':scope .rs-collapse-btn, :scope > .rs-group-head').forEach(el => el.setAttribute('aria-expanded', String(!collapsed)));
      const label = target.querySelector('.rs-collapse-btn span');
      if (label) label.textContent = collapsed ? 'Mở rộng' : 'Thu gọn';
      const btn = target.querySelector('.rs-collapse-btn');
      if (btn) btn.setAttribute('aria-label', collapsed ? 'Mở rộng thẻ tổng' : 'Thu gọn thẻ tổng');
    }
    window.toggleResultsCollapse = toggleResultsCollapse;

    function renderPortalResultReadOnlyView(renderMode) {
      if (!localActiveImageStack.length && !localActiveRequestedItems.length) return renderErrorLayoutState('Không thể cấu trúc dữ liệu kết quả của hồ sơ.');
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

      const renderThumbs = (urls, index) => {
        const MAX_VISIBLE = 3;
        const overflow = urls.length > MAX_VISIBLE;
        const shown = overflow ? urls.slice(0, MAX_VISIBLE) : urls;
        const remaining = urls.length - (MAX_VISIBLE - 1);
        return `<div class="rs-thumbs">${shown.map((url, imageIndex) => {
          const isLast = overflow && imageIndex === MAX_VISIBLE - 1;
          return `
            <button type="button" class="evidence-result-image rs-thumb" aria-label="Xem ảnh minh chứng ${imageIndex + 1}" onclick="openLightbox(normalizeEvidenceImageUrls(localActiveRequestedItems[${index}]), ${imageIndex})">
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
              <strong class="rs-item-name">${escapeHtmlOutput(item.tenHangMuc || `Hạng mục ${index+1}`)}</strong>
              ${item.mucDoHuHong ? `<div class="rs-meta is-level">${ICON_WARN}<span>Mức độ: ${escapeHtmlOutput(item.mucDoHuHong)}</span></div>` : ''}
              ${proposal}
            </td>
            <td data-label="Hình ảnh minh chứng">${urls.length ? renderThumbs(urls, index) : '<span class="rs-empty">Garage chưa cung cấp ảnh</span>'}</td>
            <td data-label="Ghi chú" class="rs-col-note"><div class="rs-note">${item.ghiChuGarage ? escapeHtmlOutput(item.ghiChuGarage) : '<span class="rs-empty">Không có ghi chú</span>'}</div></td>
            <td data-label="Thao tác" class="rs-col-act">${urls.length ? `<button type="button" class="rs-btn" onclick="downloadCategoryImages(${index})">${ICON_DOWNLOAD}<span>Tải về (${urls.length})</span></button>` : '<span class="rs-empty">—</span>'}</td>
          </tr>`;
      };

      const GROUP_ORDER = ['overall', 'documents', 'damages'];
      const GROUP_LABEL = { overall: 'Ảnh tổng thể', documents: 'Giấy tờ', damages: 'Ảnh tổn thất' };
      const groupBuckets = {};
      localActiveRequestedItems.forEach((item, index) => {
        const info = getCategoryGroupInfo(item.tenHangMuc, !!item.taoBoiGara, item);
        if (!groupBuckets[info.key]) groupBuckets[info.key] = { info, rows: [] };
        groupBuckets[info.key].rows.push({ item, index });
      });
      const groupsMarkup = GROUP_ORDER.filter(key => groupBuckets[key]).map(key => {
        const { info, rows } = groupBuckets[key];
        const done = rows.filter(({ item }) => normalizeEvidenceImageUrls(item).length).length;
        return `
          <div class="rs-group rs-group--${key}">
            <div class="rs-group-head" role="button" tabindex="0" aria-expanded="true" onclick="toggleResultsCollapse(this)" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleResultsCollapse(this);}">
              <span class="rs-group-icon" style="color:${info.color};background:${info.badgeBg}">${info.iconSvg}</span>
              <div class="rs-group-title"><h3>${GROUP_LABEL[key]}</h3><p>${escapeHtmlOutput(info.subtitle)}</p></div>
              <span class="rs-count-pill">${pad2(done)}/${pad2(rows.length)}</span>
              <span class="rs-chevron" aria-hidden="true"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg></span>
            </div>
            <div class="rs-table-shell">
              <table class="p-table rs-table">
                <thead>
                  <tr>
                    <th class="rs-col-num">#</th>
                    <th class="rs-col-item">Hạng mục yêu cầu</th>
                    <th>Hình ảnh minh chứng từ Garage</th>
                    <th class="rs-col-note">Ghi chú của Gara</th>
                    <th class="rs-col-act">Thao tác</th>
                  </tr>
                </thead>
                <tbody>${rows.map(({ item, index }) => renderEvidenceRow(item, index)).join('')}</tbody>
              </table>
            </div>
          </div>`;
      }).join('');

      const evidenceResultsSection = localActiveRequestedItems.length ? `
        <section class="rs-section">
          <div class="rs-section-head">
            <div>
              <h2>Danh sách hình ảnh minh chứng theo hạng mục</h2>
              <p>Bảng tổng hợp hồ sơ giám định và hình ảnh minh chứng tương ứng do Garage cung cấp.</p>
            </div>
            <div class="rs-section-actions">
              <span class="rs-count-pill">${String(completedEvidenceItems).padStart(2,'0')}/${String(localActiveRequestedItems.length).padStart(2,'0')}</span>
              ${completedEvidenceItems > 0 ? `<button type="button" class="rs-btn rs-btn-primary" onclick="downloadAllCategoriesZip()">${ICON_DOWNLOAD}<span>Tải toàn bộ ảnh (.ZIP)</span></button>` : ''}
            </div>
          </div>
          <div class="rs-search">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
            <input type="text" id="searchHangMucInput" placeholder="Tìm kiếm hạng mục... (VD: cản trước, kính, vè...)" oninput="filterHangMucRows(this.value)" autocomplete="off" />
          </div>
          <div class="rs-groups" id="hangMucEvidenceGroups">${groupsMarkup}</div>
        </section>` : '';

      const totalItems = localActiveRequestedItems.length;
      const pendingItems = totalItems - completedEvidenceItems;

      rootContainer.innerHTML = `
        <div class="portal-shell results-page">
          <header class="rs-hero">
            <div class="rs-hero-copy">
              <div class="rs-hero-top">
                <button type="button" class="rs-back" onclick="navigateHeaderTab('list')">
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>
                  Quay lại
                </button>
                <span class="rs-eyebrow">Verified comparison result</span>
                <button type="button" class="rs-collapse-btn" aria-expanded="true" aria-label="Thu gọn thẻ tổng" onclick="toggleResultsCollapse(this)"><span>Thu gọn</span><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"></polyline></svg></button>
              </div>
              <h1>Kết quả đối chiếu Garage</h1>
              <p>Xem lại đầy đủ người tạo hồ sơ, nội dung Garage khai báo và ảnh minh chứng theo từng hạng mục.</p>
            </div>
            <div class="rs-metrics">
              <div class="rs-metric is-green"><span>Đã bổ sung ảnh</span><strong>${pad2(completedEvidenceItems)}</strong></div>
              <div class="rs-metric is-red"><span>Chưa có ảnh</span><strong>${pad2(pendingItems)}</strong></div>
              <div class="rs-metric is-gold"><span>Tổng hạng mục</span><strong>${pad2(totalItems)}</strong></div>
            </div>
          </header>
          <div class="focus-portal-layout rs-layout">${buildHtmlComponentSidebarCaseMetadata(renderMode)}<div class="image-workspace-list rs-main">${imageResultsSection}${evidenceResultsSection}</div></div>
        </div>`;
      if (renderMode === 'result') updateAdjusterSummaryStats();
      initializeSidebarCollapse();
    }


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
