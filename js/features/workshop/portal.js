

    function bindAndFetchCaseRealtimeSync(caseId, currentViewFlag) {
      // Nếu cổng gara của đúng hồ sơ này đang hiển thị thì giữ nguyên, tránh nháy "đang tải" rồi vẽ lại toàn bộ (gây giật).
      const portalAlreadyShown = currentViewFlag !== 'result' && garagePortalMounted
        && localActiveCaseNode && localActiveCaseNode.idCa === caseId
        && !!document.querySelector('[data-garage-portal="active"]');
      if (!portalAlreadyShown) renderLoadingLayoutIndicator('Đang khởi chạy luồng liên kết bảo mật dữ liệu...');

      dbNodeInstance.ref(`cases/${caseId}`).on('value', (dataSnapshot) => {
        const databaseValueObject = dataSnapshot.val();
        
        if (!databaseValueObject) {
          renderErrorLayoutState('Mã định danh ca xe không hợp lệ hoặc tài nguyên đã bị xóa trên cơ sở dữ liệu Cloud.');
          return;
        }

        const currentUser = firebase.auth().currentUser;
        const isAdmin = activeUserProfile && String(activeUserProfile.role || '').trim().toLowerCase() === 'admin';
        if (currentUser && currentViewFlag === 'result') {
          if (!isAdmin && databaseValueObject.nguoiTao && databaseValueObject.nguoiTao.uid !== currentUser.uid) {
            renderErrorLayoutState('Bạn không có quyền truy cập hồ sơ này (Access Denied).');
            return;
          }
        }

        localActiveCaseNode = databaseValueObject;
        localActiveImageStack = Array.isArray(databaseValueObject.hinhAnh) ? databaseValueObject.hinhAnh : Object.values(databaseValueObject.hinhAnh || {});
        localActiveRequestedItems = Array.isArray(databaseValueObject.hangMucYeuCauAnh) ? databaseValueObject.hangMucYeuCauAnh : Object.values(databaseValueObject.hangMucYeuCauAnh || {});

        const shouldForceReadOnlyResultView = currentViewFlag === 'result';
        const isCaseLockedByGarageSubmission = localActiveCaseNode.trangThai === STATUS_COMPLETED;

        if (shouldForceReadOnlyResultView) {
          garagePortalMounted = false;
          renderPortalResultReadOnlyView('result');
        } else if (isCaseLockedByGarageSubmission) {
          garagePortalMounted = false;
          renderErrorLayoutState('Hồ sơ đã hoàn thành. Liên kết chụp ảnh đã bị khóa; vui lòng liên hệ giám định viên nếu cần hỗ trợ.');
        } else if (garagePortalMounted && document.querySelector('[data-garage-portal="active"]')) {
          refreshGarageProgressUI();
          refreshAllEvidenceCardsFromState();
          if (typeof gaSyncOcrCards === 'function') gaSyncOcrCards();   // AI vừa đọc xong giấy tờ → cập nhật thẻ đăng kiểm / GPLX
        } else {
          renderPortalGarageInteractiveInputView();
        }
      }, (networkException) => {
        // Luật bảo mật: link garage (chưa đăng nhập) chỉ đọc được hồ sơ khi còn mở. Garage vừa bấm Gửi hoặc mở lại link
        // của hồ sơ đã hoàn thành thì Firebase từ chối đọc → báo đúng tình trạng khoá thay vì "lỗi kết nối".
        const denied = /permission|PERMISSION_DENIED/i.test(String((networkException && networkException.code) || '') + ' ' + String((networkException && networkException.message) || ''));
        if (denied && !firebase.auth().currentUser && currentViewFlag !== 'result') {
          garagePortalMounted = false;
          renderErrorLayoutState('Hồ sơ đã hoàn thành. Liên kết chụp ảnh đã bị khóa; vui lòng liên hệ giám định viên nếu cần hỗ trợ.');
          return;
        }
        if (denied) {
          renderErrorLayoutState('Tài khoản này chưa được cấp quyền xem hồ sơ giám định. Vui lòng liên hệ quản trị viên.');
          return;
        }
        renderErrorLayoutState('Lỗi cổng kết nối truyền tải: ' + networkException.message);
      });
    }


    function toggleSidebarCollapse() {
      if (typeof window.sidebarCollapseState === 'undefined') {
        window.sidebarCollapseState = (window.innerWidth <= 1050);
      }
      window.sidebarCollapseState = !window.sidebarCollapseState;
      const bodyEl = document.getElementById('sidebarBodyContent');
      const chevronEl = document.getElementById('sidebarChevronIcon');
      if (bodyEl) {
        bodyEl.classList.toggle('is-hidden', window.sidebarCollapseState);
        bodyEl.style.display = window.sidebarCollapseState ? 'none' : 'block';
      }
      if (chevronEl) {
        chevronEl.style.transform = window.sidebarCollapseState ? 'rotate(-90deg)' : 'rotate(0deg)';
      }
    }


    function buildHtmlComponentSidebarCaseMetadata(viewContextMode) {
      const isReadOnlyMode = (viewContextMode === 'result' || viewContextMode === 'garage-locked');
      const showBackButton = (viewContextMode === 'result');
      const isAdjusterView = (viewContextMode === 'result');
      const node = localActiveCaseNode || {};
      const creatorName = node.nguoiTao?.tenHienThi || node.nguoiTao?.email || 'Hồ sơ trước phiên bản mới';
      const creatorMeta = [node.nguoiTao?.chucDanh, node.nguoiTao?.donVi].filter(Boolean).join(' · ');
      const createdDate = formatCaseTimestamp(node.createdAt);

      if (typeof window.sidebarCollapseState === 'undefined') {
        window.sidebarCollapseState = (window.innerWidth <= 1050);
      }
      const isCollapsed = !!window.sidebarCollapseState;

      return `
        <aside id="caseSidebarCard" class="p-card sticky-sidebar">
          <div class="p-card-head" onclick="toggleSidebarCollapse()" style="cursor: pointer; user-select: none; display: flex; align-items: center; justify-content: space-between;">
            <div>
              <h2 style="margin: 0; font-size: 15px; font-weight: 800;">${isReadOnlyMode ? 'Thông tin đối chiếu' : 'Thông tin hồ sơ'}</h2>
              <p style="margin-top: 2px; font-size: 10px; color: var(--text-muted);">${isReadOnlyMode ? 'Dữ liệu đã được Garage xác nhận.' : 'Cổng khai báo dành cho Garage.'}</p>
            </div>
            <div style="display: flex; align-items: center; gap: 8px; flex-shrink: 0;">
              <div class="section-number">${isReadOnlyMode ? 'R' : 'G'}</div>
              <div id="sidebarChevronIcon" style="width: 26px; height: 26px; border-radius: 50%; background: var(--surface); border: 1px solid var(--border); display: grid; place-items: center; color: var(--text-muted); transition: transform 0.2s ease; transform: ${isCollapsed ? 'rotate(-90deg)' : 'rotate(0deg)'};">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"></polyline></svg>
              </div>
            </div>
          </div>
          
          <div class="collapsible-summary-tag" onclick="toggleSidebarCollapse()" style="cursor: pointer; margin-top: 8px; padding: 6px 10px; background: var(--bg-soft); border-radius: 8px; font-size: 11px; color: var(--text-soft); display: flex; align-items: center; justify-content: space-between;">
            <span>BKS: <strong style="color: var(--primary); ">${escapeHtmlOutput(node.bienSo || 'N/A')}</strong></span>
            <span>Gara: <strong style="color: var(--text-main);">${escapeHtmlOutput(node.tenGara || 'N/A')}</strong></span>
          </div>

          <div id="sidebarBodyContent" class="sidebar-body-content ${isCollapsed ? 'is-hidden' : ''}" style="display: ${isCollapsed ? 'none' : 'block'}; margin-top: 14px;">
            
            <div class="case-id-chip"><span>Mã hồ sơ</span><strong>${escapeHtmlOutput(node.idCa)}</strong></div>
            <div class="metadata-list">
              <div class="metadata-row"><span>Biển kiểm soát</span><strong>${escapeHtmlOutput(node.bienSo)}</strong></div>
              <div class="metadata-row"><span>Garage phụ trách</span><strong>${escapeHtmlOutput(node.tenGara)}</strong></div>
              <div class="metadata-row"><span>Người tạo hồ sơ</span><strong>${escapeHtmlOutput(creatorName)}${creatorMeta ? `<small style="display:block;margin-top:3px;color:var(--text-muted);font-size:8px;font-weight:700">${escapeHtmlOutput(creatorMeta)}</small>` : ``}</strong></div>
              <div class="metadata-row"><span>Thời gian khởi tạo</span><strong>${escapeHtmlOutput(createdDate.date)} · ${escapeHtmlOutput(createdDate.time)}</strong></div>
              <div class="metadata-row"><span>Ảnh cần Garage định danh</span><strong>${Number(node.soLuongAnh || localActiveImageStack.length)} ảnh</strong></div>
              <div class="metadata-row"><span>Hạng mục cần Garage cung cấp ảnh</span><strong>${Number(node.soLuongHangMucYeuCauAnh || localActiveRequestedItems.length)} hạng mục</strong></div>
              <div class="metadata-row"><span>Trạng thái</span><strong><span class="badge-status ${node.trangThai === STATUS_COMPLETED ? 'completed' : 'pending'}">${escapeHtmlOutput(node.trangThai)}</span></strong></div>
            </div>
            <div class="sidebar-tip">Hoàn thành cả hai nhóm: ghi rõ hạng mục theo ảnh hiện trạng và tải ảnh minh chứng cho từng hạng mục được yêu cầu.</div>
            ${isReadOnlyMode && !isAdjusterView ? `<div class="badge-status completed" style="width:100%;justify-content:center;padding:12px">Hồ sơ đã khóa</div>` : (!isReadOnlyMode ? `
              <button id="btnDraftGarageResponse" class="btn-premium btn-secondary" style="width:100%; margin-bottom:8px; border:1px solid rgba(46,64,146,0.3) !important;">Lưu nháp hồ sơ</button>
              <button id="btnSubmitGarageFinalResponse" class="btn-premium" style="width:100%;">${SVGS.CHECK_CIRCLE} Hoàn tất & gửi kết quả</button>
            ` : '')}
          </div>
        </aside>`;
    }


    function renderEvidenceGalleryMarkup(item, requestIndex) {
      const urls = normalizeEvidenceImageUrls(item);
      if (!urls.length) return `<div class="evidence-empty-gallery" style="color: var(--text-muted); font-size:11px; font-style:italic;">Chưa có ảnh nào được lưu cho hạng mục này.</div>`;
      return urls.map((url,imageIndex) => `<div class="evidence-preview-item">
        <img src="${escapeAttributeData(url)}" alt="Ảnh minh chứng ${imageIndex+1}" loading="lazy" onclick="openLightbox(normalizeEvidenceImageUrls(localActiveRequestedItems[${requestIndex}]), ${imageIndex}, ${requestIndex})">
        <span class="evidence-order">${String(imageIndex+1).padStart(2,'0')}</span>
        <button type="button" class="evidence-remove-btn" title="Xóa ảnh" onclick="event.stopPropagation();removeGarageEvidenceImage(${requestIndex},${imageIndex})">${SVGS.TRASH}</button>
      </div>`).join('');
    }


    // TASK-053: app mobile (b127) cho đổi tên thẻ Giấy tờ / Ảnh tổng thể theo đúng mục TPAX; trang chụp ảnh garage xếp nhóm theo tên.
    const DOCUMENT_WORDS = ['ca vet', 'giay phep', 'gplx', 'cccd', 'can cuoc', 'so dang kiem', 'dang ky xe', 'bang lai', 'dang kiem xe',
      'giay chung nhan bao hiem', 'thong bao tai nan', 'tuong trinh', 'bien ban giam dinh', 'bao gia', 'du toan sua chua'];
    // TASK-052: tên mục giấy tờ theo TPAX (Đăng ký xe, Bằng lái xe, Đăng kiểm xe) + tên cũ (Cà vẹt, GPLX, Sổ đăng kiểm...).
    // "Tem đăng kiểm xe" chứa "dang kiem xe" nhưng là ảnh tổng thể nên loại trước. Giữ khớp DOC_WORDS trong scripts/ocr-worker.mjs.
    function isDocumentName(lower) {
      if (lower.includes('tem dang kiem')) return false;
      return DOCUMENT_WORDS.some(word => lower.includes(word));
    }

    function isOverallName(lower) {
      return ['tong the', 'tem dang kiem', 'so khung', 'so may', 'thong so lop', 'vin', '4 goc cheo', '4 goc xe', 'toan canh', 'hien truong'].some(word => lower.includes(word));
    }

    function getCategoryBadgeMarkup(itemName, isGarageCustom = false) {
      if (isGarageCustom) {
        return `<span class="category-badge" style="background: rgba(239,68,68,0.12); color: #ef4444; border: 1px solid rgba(239,68,68,0.25); font-size: 10.5px; font-weight: 800; padding: 3px 9px; border-radius: 6px; display: inline-flex; align-items: center; gap: 5px; line-height: 1;"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path><circle cx="12" cy="13" r="4"></circle></svg><span>Bắt buộc chụp từ Camera</span></span>`;
      }
      const lower = normalizeVietnameseText(itemName || '');
      if (isDocumentName(lower)) {
        return `<span class="category-badge" style="background: rgba(59,130,246,0.12); color: #3b82f6; border: 1px solid rgba(59,130,246,0.25); font-size: 10.5px; font-weight: 800; padding: 3px 9px; border-radius: 6px; display: inline-flex; align-items: center; gap: 5px; line-height: 1;"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg><span>Giấy tờ xe</span></span>`;
      }
      if (isOverallName(lower)) {
        return `<span class="category-badge" style="background: rgba(16,185,129,0.12); color: #10b981; border: 1px solid rgba(16,185,129,0.25); font-size: 10.5px; font-weight: 800; padding: 3px 9px; border-radius: 6px; display: inline-flex; align-items: center; gap: 5px; line-height: 1;"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path><circle cx="12" cy="13" r="4"></circle></svg><span>Ảnh tiêu chuẩn</span></span>`;
      }
      return `<span class="category-badge" style="background: rgba(116,209,207,0.12); color: var(--primary); border: 1px solid rgba(116,209,207,0.25); font-size: 10.5px; font-weight: 800; padding: 3px 9px; border-radius: 6px; display: inline-flex; align-items: center; gap: 5px; line-height: 1;"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"></path></svg><span>Hạng mục tổn thất</span></span>`;
    }


    function getCategoryGroupInfo(itemName, isGarageCustom = false, itemObj = null) {
      const explicitCat = (itemObj && itemObj.phanLoai) || (typeof itemName === 'object' && itemName ? itemName.phanLoai : null);
      if (explicitCat && ['documents', 'overall', 'damages'].includes(explicitCat)) {
        if (explicitCat === 'documents') {
          return {
            key: 'documents',
            title: 'GIẤY TỜ XE & HỒ SƠ PHÁP LÝ',
            subtitle: 'Cà vẹt xe, Giấy phép lái xe, CCCD và Sổ đăng kiểm xe',
            color: '#3b82f6',
            badgeBg: 'rgba(59,130,246,0.12)',
            iconSvg: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>`
          };
        }
        if (explicitCat === 'overall') {
          return {
            key: 'overall',
            title: 'HÌNH ẢNH TỔNG THỂ XE',
            subtitle: 'Ảnh tổng thể 4 góc chéo của xe, Tem đăng kiểm, Số khung (VIN) và thông số lốp',
            color: '#10b981',
            badgeBg: 'rgba(16,185,129,0.12)',
            iconSvg: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path><circle cx="12" cy="13" r="4"></circle></svg>`
          };
        }
        return {
          key: 'damages',
          title: 'HÌNH ẢNH GIÁM ĐỊNH TỔN THẤT',
          subtitle: 'Chi tiết vị trí va chạm, linh kiện và phụ tùng hư hỏng',
          color: 'var(--primary)',
          badgeBg: 'rgba(116,209,207,0.12)',
          iconSvg: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"></path></svg>`
        };
      }
      if (isGarageCustom) {
        return {
          key: 'damages',
          title: 'HÌNH ẢNH GIÁM ĐỊNH TỔN THẤT',
          subtitle: 'Các hạng mục tổn thất do Gara khởi tạo bổ sung tại xưởng',
          color: 'var(--primary)',
          badgeBg: 'rgba(116,209,207,0.12)',
          iconSvg: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"></path></svg>`
        };
      }
      const lower = normalizeVietnameseText(itemName || '');
      if (isDocumentName(lower)) {
        return {
          key: 'documents',
          title: 'GIẤY TỜ XE & HỒ SƠ PHÁP LÝ',
          subtitle: 'Cà vẹt xe, Giấy phép lái xe, CCCD và Sổ đăng kiểm xe',
          color: '#3b82f6',
          badgeBg: 'rgba(59,130,246,0.12)',
          iconSvg: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>`
        };
      }
      if (isOverallName(lower)) {
        return {
          key: 'overall',
          title: 'HÌNH ẢNH TỔNG THỂ XE',
          subtitle: 'Ảnh tổng thể 4 góc chéo của xe, Tem đăng kiểm và Số khung (VIN)',
          color: '#10b981',
          badgeBg: 'rgba(16,185,129,0.12)',
          iconSvg: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path><circle cx="12" cy="13" r="4"></circle></svg>`
        };
      }
      return {
        key: 'damages',
        title: 'HÌNH ẢNH GIÁM ĐỊNH TỔN THẤT',
        subtitle: 'Chi tiết vị trí va chạm, linh kiện và phụ tùng hư hỏng',
        color: 'var(--primary)',
        badgeBg: 'rgba(116,209,207,0.12)',
        iconSvg: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"></path></svg>`
      };
    }


    async function triggerAddNewGarageItemFromPortal() {
      const inputEl = document.getElementById('txtGarageNewItemName');
      if (!inputEl) return;
      const itemName = inputEl.value.trim();
      if (!itemName) {
        return triggerToast('Vui lòng nhập tên hạng mục cần chụp ảnh.', 'error');
      }

      if (!Array.isArray(localActiveRequestedItems)) {
        localActiveRequestedItems = [];
      }

      const newItem = {
        id: generateUniqueReqId(),
        tenHangMuc: itemName,
        thuTu: localActiveRequestedItems.length + 1,
        hinhAnhGarage: [],
        ghiChuGarage: '',
        taoBoiGara: true
      };

      localActiveRequestedItems.push(newItem);

      try {
        toggleUploadOverlay(true, 'Đang tạo hạng mục mới...', 'Đồng bộ dữ liệu sang máy chủ Cloud...', 40);
        await dbNodeInstance.ref(`cases/${localActiveCaseNode.idCa}/hangMucYeuCauAnh`).set(localActiveRequestedItems);
        await dbNodeInstance.ref(`cases/${localActiveCaseNode.idCa}/soLuongHangMucYeuCauAnh`).set(localActiveRequestedItems.length);
        
        inputEl.value = '';
        triggerToast(`Đã tạo hạng mục "${itemName}". Bạn có thể chụp/tải ảnh ngay!`, 'success');
        
        if (!window.sectionCollapseState) window.sectionCollapseState = {};
        window.sectionCollapseState['damages'] = false;
        renderPortalGarageInteractiveInputView();
        
        setTimeout(() => {
          const newCardIndex = localActiveRequestedItems.length - 1;
          const newCard = document.getElementById(`evidenceRequestCard_${newCardIndex}`);
          if (newCard) {
            newCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
            newCard.style.boxShadow = '0 0 0 2px var(--primary)';
            setTimeout(() => newCard.style.boxShadow = '', 2200);
          }
        }, 120);
      } catch (err) {
        console.error(err);
        triggerToast('Lỗi tạo hạng mục: ' + err.message, 'error');
      } finally {
        toggleUploadOverlay(false);
      }
    }


    async function triggerRemoveGarageCustomItem(itemIndex) {
      if (!localActiveRequestedItems || !localActiveRequestedItems[itemIndex]) return;
      const item = localActiveRequestedItems[itemIndex];
      const confirmAction = await showConfirmModal('Xóa hạng mục', `Bạn có chắc muốn xóa hạng mục "${item.tenHangMuc}" khỏi danh sách?`);
      if (!confirmAction) return;

      try {
        if (localActiveCaseNode?.trangThai === 'Đã điền') throw new Error('Hồ sơ đã hoàn thành và bị khóa chỉnh sửa.');
        if (!localActiveCaseNode?.idCa || !dbNodeInstance) throw new Error('Thiếu thông tin hồ sơ hoặc kết nối dữ liệu.');
        // Firebase không chấp nhận undefined; giữ local nguyên vẹn nếu chuẩn bị hoặc ghi thất bại.
        const nextItems = JSON.parse(JSON.stringify(localActiveRequestedItems.filter((_, idx) => idx !== itemIndex)));
        nextItems.forEach((it, idx) => { it.thuTu = idx + 1; });
        toggleUploadOverlay(true, 'Đang xóa hạng mục...', 'Đồng bộ dữ liệu...', 40);
        await dbNodeInstance.ref(`cases/${localActiveCaseNode.idCa}/hangMucYeuCauAnh`).set(nextItems);
        localActiveRequestedItems = nextItems;
        if (window.gaDamageOpen) window.gaDamageOpen = {};
        if (window.gaGalleryOpen) window.gaGalleryOpen = {};
        try { await dbNodeInstance.ref(`cases/${localActiveCaseNode.idCa}/soLuongHangMucYeuCauAnh`).set(nextItems.length); } catch (countErr) { console.warn(countErr); }
        try { renderPortalGarageInteractiveInputView(); }
        catch (renderErr) { console.error(renderErr); triggerToast('Đã xóa hạng mục nhưng chưa cập nhật được giao diện. Hãy tải lại trang.', 'warning'); return; }
        triggerToast('Đã xóa hạng mục thành công.', 'success');
      } catch (err) {
        console.error(err);
        const reason = /permission|PERMISSION_DENIED/i.test(String((err && err.code) || '') + ' ' + String((err && err.message) || '')) ? 'Không có quyền ghi; hồ sơ có thể đã khóa hoặc quyền truy cập đã thay đổi. Hãy tải lại trang và thử lại.' : (err && err.message) || 'Không rõ nguyên nhân.';
        triggerToast('Chưa xóa được hạng mục: ' + reason, 'error');
      } finally {
        toggleUploadOverlay(false);
      }
    }


    function filterPortalHangMucCards(searchTerm) {
      portalSearchTerm = searchTerm;
      const term = (searchTerm || '').trim().toLowerCase();
      const statusFilter = window.workshopStatusFilter || 'all';
      const filtering = !!term || statusFilter !== 'all';
      const sections = document.querySelectorAll('.evidence-group-section');
      
      sections.forEach(section => {
        const cards = section.querySelectorAll('.evidence-request-card');
        let visibleCardsInGroup = 0;
        
        cards.forEach(card => {
          const titleEl = card.querySelector('h3');
          if (!titleEl) return;
          const text = (titleEl.textContent || '').toLowerCase();
          
          const isDone = card.classList.contains('is-complete');
          const statusOk = statusFilter === 'all' || (statusFilter === 'done' ? isDone : !isDone);
          if ((!term || text.includes(term)) && statusOk) {
            card.style.display = '';
            visibleCardsInGroup++;
          } else {
            card.style.display = 'none';
          }
        });
        
        if (filtering && visibleCardsInGroup === 0) {
          section.style.display = 'none';
        } else {
          section.style.display = '';
          const body = section.querySelector('.evidence-cards-list');
          const chevron = section.querySelector('.evidence-group-header [id^="evidenceGroupChevron_"]');
          const header = section.querySelector('.evidence-group-header');
          if (filtering) {
            if (body) {
              body.style.display = 'flex';
              body.classList.remove('is-hidden');
            }
            if (chevron) {
              chevron.style.transform = 'rotate(0deg)';
            }
            if (header) {
              header.style.marginBottom = '8px';
            }
          } else {
            const key = header?.id?.replace('evidenceGroupHeader_', '');
            const isCollapsed = key ? !!(window.sectionCollapseState && window.sectionCollapseState[key]) : true;
            if (body) {
              body.style.display = isCollapsed ? 'none' : 'flex';
              if (isCollapsed) body.classList.add('is-hidden');
              else body.classList.remove('is-hidden');
            }
            if (chevron) {
              chevron.style.transform = isCollapsed ? 'rotate(-90deg)' : 'rotate(0deg)';
            }
            if (header) {
              header.style.marginBottom = isCollapsed ? '0' : '8px';
            }
          }
        }
      });
      
      const existingNoResult = document.getElementById('noPortalHangMucResult');
      if (existingNoResult) existingNoResult.remove();
      
      const allCards = document.querySelectorAll('.evidence-request-card');
      let totalVisible = 0;
      allCards.forEach(c => {
        if (c.style.display !== 'none') totalVisible++;
      });
      
      if (filtering && totalVisible === 0) {
        const noResultDiv = document.createElement('div');
        noResultDiv.id = 'noPortalHangMucResult';
        noResultDiv.style.cssText = 'padding: 24px; text-align: center; color: var(--text-soft); font-size: 13px; font-style: italic; background: var(--surface); border: 1px solid var(--border); border-radius: 14px; margin-top: 8px;';
        noResultDiv.innerHTML = term ? 'Không tìm thấy hạng mục nào khớp với "<strong style="color: var(--primary);">' + escapeHtmlOutput(searchTerm) + '</strong>"' : (statusFilter === 'pending' ? 'Tuyệt vời! Tất cả hạng mục đã có ảnh.' : 'Chưa có hạng mục nào được chụp ảnh.');
        const searchInput = document.getElementById('searchPortalHangMucInput');
        if (searchInput && searchInput.parentNode) {
          searchInput.parentNode.parentNode.insertBefore(noResultDiv, searchInput.parentNode.nextSibling);
        }
      }
      syncWorkshopDisclosures();
    }


    function toggleEvidenceGroupSection(groupKey) {
      if (!window.sectionCollapseState) window.sectionCollapseState = {};
      const currentState = !!window.sectionCollapseState[groupKey];
      const newState = !currentState;
      window.sectionCollapseState[groupKey] = newState;

      const bodyEl = document.getElementById(`evidenceGroupBody_${groupKey}`);
      const chevronEl = document.getElementById(`evidenceGroupChevron_${groupKey}`);
      const headerEl = document.getElementById(`evidenceGroupHeader_${groupKey}`);

      if (bodyEl) {
        bodyEl.classList.toggle('is-hidden', newState);
        bodyEl.style.display = newState ? 'none' : 'flex';
      }
      if (chevronEl) {
        chevronEl.style.transform = newState ? 'rotate(-90deg)' : 'rotate(0deg)';
      }
      if (headerEl) {
        headerEl.style.marginBottom = newState ? '0' : '8px';
      }
      syncWorkshopDisclosures();
    }


    function toggleAllSections(expand) {
      if (!window.sectionCollapseState) window.sectionCollapseState = {};
      if (!window.cardCollapseState) window.cardCollapseState = {};

      ['documents', 'overall', 'damages'].forEach(key => {
        window.sectionCollapseState[key] = !expand;
        const bodyEl = document.getElementById(`evidenceGroupBody_${key}`);
        const chevronEl = document.getElementById(`evidenceGroupChevron_${key}`);
        const headerEl = document.getElementById(`evidenceGroupHeader_${key}`);
        if (bodyEl) {
          bodyEl.classList.toggle('is-hidden', !expand);
          bodyEl.style.display = expand ? 'flex' : 'none';
        }
        if (chevronEl) {
          chevronEl.style.transform = expand ? 'rotate(0deg)' : 'rotate(-90deg)';
        }
        if (headerEl) {
          headerEl.style.marginBottom = expand ? '8px' : '0';
        }
      });

      if (typeof localActiveRequestedItems !== 'undefined' && localActiveRequestedItems) {
        localActiveRequestedItems.forEach((_, idx) => {
          window.cardCollapseState[idx] = !expand;
          const bodyEl = document.getElementById(`evidenceCardBody_${idx}`);
          const chevronEl = document.getElementById(`evidenceCardChevron_${idx}`);
          if (bodyEl) bodyEl.style.display = expand ? 'block' : 'none';
          if (chevronEl) chevronEl.style.transform = expand ? 'rotate(0deg)' : 'rotate(-90deg)';
        });
      }
      syncWorkshopDisclosures();
    }


    function toggleSingleCardCollapse(index) {
      if (!window.cardCollapseState) window.cardCollapseState = {};
      const currentIsCollapsed = (index in window.cardCollapseState) ? window.cardCollapseState[index] : true;
      const newState = !currentIsCollapsed;
      window.cardCollapseState[index] = newState;

      const bodyEl = document.getElementById(`evidenceCardBody_${index}`);
      const chevronEl = document.getElementById(`evidenceCardChevron_${index}`);
      
      if (bodyEl) {
        bodyEl.style.display = newState ? 'none' : 'block';
      }
      if (chevronEl) {
        chevronEl.style.transform = newState ? 'rotate(-90deg)' : 'rotate(0deg)';
      }
      syncWorkshopDisclosures();
    }


    function triggerUploadFromGallery(index) {
      const inputEl = document.getElementById(`garageEvidenceInput_${index}`);
      if (inputEl) {
        inputEl.removeAttribute('capture');
        inputEl.dataset.sourceType = 'gallery';
        inputEl.click();
      }
    }


    function openMobileCameraForEvidence(index) {
      prefetchGpsCoordinates();
      // Use the custom camera modal to allow continuous capturing on all devices
      openCustomCameraModal(index);
    }


    function closeCameraViewfinderWithGuideModal() {
      const modalEl = document.getElementById('cameraGuideModal');
      if (modalEl) modalEl.style.display = 'none';
    }


    async function toggleDamageSeverityTag(itemIndex, tag) {
      if (!localActiveRequestedItems || !localActiveRequestedItems[itemIndex]) return;
      const item = localActiveRequestedItems[itemIndex];
      // Chỉ chọn 1 loại tổn thất: bấm loại khác thì thay thế, bấm lại loại đang chọn thì bỏ chọn.
      const currentTags = (item.mucDoHuHong || '').split(',').map(s => s.trim()).filter(Boolean);
      if (currentTags.includes(tag) && currentTags.length === 1) currentTags.length = 0;
      else { currentTags.length = 0; currentTags.push(tag); }
      item.mucDoHuHong = currentTags.join(', ');
      
      try {
        await dbNodeInstance.ref(`cases/${localActiveCaseNode.idCa}/hangMucYeuCauAnh/${itemIndex}/mucDoHuHong`).set(item.mucDoHuHong);
      } catch (e) {
        console.error(e);
      }
      if (typeof gaRefreshDamageControls === 'function') gaRefreshDamageControls(itemIndex); else renderPortalGarageInteractiveInputView();
    }


    async function setProposedAction(itemIndex, action) {
      if (!localActiveRequestedItems || !localActiveRequestedItems[itemIndex]) return;
      const item = localActiveRequestedItems[itemIndex];
      item.phuongAnDeXuat = item.phuongAnDeXuat === action ? '' : action;
      
      try {
        await dbNodeInstance.ref(`cases/${localActiveCaseNode.idCa}/hangMucYeuCauAnh/${itemIndex}/phuongAnDeXuat`).set(item.phuongAnDeXuat);
      } catch (e) {
        console.error(e);
      }
      if (typeof gaRefreshDamageControls === 'function') gaRefreshDamageControls(itemIndex); else renderPortalGarageInteractiveInputView();
    }


    async function saveDamageSeverityCustom(itemIndex, val) {
      if (!localActiveRequestedItems || !localActiveRequestedItems[itemIndex]) return;
      localActiveRequestedItems[itemIndex].mucDoHuHong = val.trim();
      try {
        await dbNodeInstance.ref(`cases/${localActiveCaseNode.idCa}/hangMucYeuCauAnh/${itemIndex}/mucDoHuHong`).set(val.trim());
      } catch (e) {
        console.error(e);
      }
    }


    function toggleCustomDamageDropdown(itemIndex, event) {
      if (event) event.stopPropagation();
      
      let menu = document.getElementById('globalDamagePopoverMenu');
      if (!menu) {
        menu = document.createElement('div');
        menu.id = 'globalDamagePopoverMenu';
        menu.className = 'custom-damage-popover-menu';
        document.body.appendChild(menu);
      }

      const isCurrentOpen = (menu.style.display === 'block' && menu.dataset.activeCardIndex == itemIndex);

      if (isCurrentOpen) {
        menu.style.display = 'none';
        delete menu.dataset.activeCardIndex;
        document.querySelectorAll('[id^="customDropdownArrow_"]').forEach(el => el.style.transform = 'rotate(0deg)');
        return;
      }

      const comboboxWrap = document.getElementById(`damageCombobox_${itemIndex}`);
      const arrow = document.getElementById(`customDropdownArrow_${itemIndex}`);
      if (!comboboxWrap) return;

      const rect = comboboxWrap.getBoundingClientRect();

      const options = [
        { text: 'Trầy xước', svg: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0; color:var(--primary);"><line x1="4" y1="16" x2="16" y2="4"></line><line x1="8" y1="20" x2="20" y2="8"></line></svg>` },
        { text: 'Móp méo', svg: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0; color:var(--primary);"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"></path></svg>` },
        { text: 'Bể / Vỡ', svg: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0; color:var(--primary);"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>` },
        { text: 'Cong vênh', svg: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0; color:var(--primary);"><path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"></path></svg>` },
        { text: 'Rách', svg: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0; color:var(--primary);"><circle cx="6" cy="6" r="3"></circle><circle cx="6" cy="18" r="3"></circle><line x1="20" y1="4" x2="8.12" y2="15.88"></line><line x1="14.47" y1="14.47" x2="20" y2="20"></line><line x1="8.12" y1="8.12" x2="12" y2="12"></line></svg>` },
        { text: 'Trầy xước & Móp méo', svg: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0; color:var(--primary);"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"></path></svg>` },
        { text: 'Sơn trầy / Bong tróc', svg: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0; color:var(--primary);"><path d="M12 19l7-7 3 3-7 7-3-3z"></path><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"></path></svg>` },
        { text: 'Biến dạng gãy vỡ', svg: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0; color:var(--primary);"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>` }
      ];

      menu.innerHTML = `
        <div style="padding: 6px 10px 6px; font-size: 10px; font-weight: 850; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.06em; border-bottom: 1px solid var(--border); margin-bottom: 6px; display: flex; align-items: center; justify-content: space-between;">
          <span>GỢI Ý MÔ TẢ TỔN THẤT MẪU</span>
          <span style="font-weight: 750; color: var(--primary); font-size: 9.5px;">CHỌN NHANH</span>
        </div>
        <div class="custom-popover-options-list" style="display: flex; flex-direction: column; gap: 4px; max-height: 260px; overflow-y: auto;">
          ${options.map(opt => `
            <button type="button" class="popover-option-item" onclick="applyCustomPresetNote(${itemIndex}, '${opt.text}')" style="display: flex; align-items: center; gap: 10px; width: 100%; padding: 8px 12px; font-size: 12.5px; font-weight: 700; color: var(--text-main); background: var(--bg-soft); border: 1px solid var(--border); border-radius: 8px; cursor: pointer; text-align: left; transition: all 0.2s ease;">
              <span style="width: 26px; height: 26px; border-radius: 6px; background: rgba(116,209,207,0.15); display: grid; place-items: center; flex-shrink: 0;">${opt.svg}</span>
              <span style="flex: 1; min-width: 0;">${opt.text}</span>
              <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5" style="opacity:0.4; flex-shrink:0;"><polyline points="9 18 15 12 9 6"></polyline></svg>
            </button>
          `).join('')}
        </div>
      `;

      menu.style.position = 'fixed';
      menu.style.top = `${rect.bottom + 6}px`;
      menu.style.left = `${rect.left}px`;
      menu.style.width = `${rect.width}px`;
      menu.style.zIndex = '999999';
      menu.style.background = 'var(--surface)';
      menu.style.border = '1.5px solid var(--border)';
      menu.style.borderRadius = '12px';
      menu.style.padding = '8px';
      menu.style.boxShadow = '0 16px 40px rgba(0,0,0,0.25)';
      menu.style.backdropFilter = 'blur(16px)';
      menu.style.webkitBackdropFilter = 'blur(16px)';
      menu.style.boxSizing = 'border-box';
      menu.style.display = 'block';
      menu.dataset.activeCardIndex = itemIndex;

      document.querySelectorAll('[id^="customDropdownArrow_"]').forEach(el => el.style.transform = 'rotate(0deg)');
      if (arrow) arrow.style.transform = 'rotate(180deg)';
    }


    async function applyCustomPresetNote(itemIndex, val) {
      const menu = document.getElementById('globalDamagePopoverMenu');
      if (menu) {
        menu.style.display = 'none';
        delete menu.dataset.activeCardIndex;
      }
      document.querySelectorAll('[id^="customDropdownArrow_"]').forEach(el => el.style.transform = 'rotate(0deg)');

      const inputEl = document.getElementById(`garageEvidenceNote_${itemIndex}`);
      if (inputEl) inputEl.value = val;

      if (!localActiveRequestedItems || !localActiveRequestedItems[itemIndex]) return;
      localActiveRequestedItems[itemIndex].ghiChuGarage = val;
      localActiveRequestedItems[itemIndex].mucDoHuHong = val;

      try {
        await dbNodeInstance.ref(`cases/${localActiveCaseNode.idCa}/hangMucYeuCauAnh/${itemIndex}/ghiChuGarage`).set(val);
        await dbNodeInstance.ref(`cases/${localActiveCaseNode.idCa}/hangMucYeuCauAnh/${itemIndex}/mucDoHuHong`).set(val);
        triggerToast(`Đã ghi nhận: "${val}"`, 'info');
      } catch (e) {
        console.error(e);
      }
    }


    async function saveGarageEvidenceNoteDirect(itemIndex, val) {
      if (!localActiveRequestedItems || !localActiveRequestedItems[itemIndex]) return;
      const cleanVal = val.trim();
      localActiveRequestedItems[itemIndex].ghiChuGarage = cleanVal;
      try {
        await dbNodeInstance.ref(`cases/${localActiveCaseNode.idCa}/hangMucYeuCauAnh/${itemIndex}/ghiChuGarage`).set(cleanVal);
      } catch (e) {
        console.error(e);
      }
    }


    function renderPortalGarageInteractiveInputView() {
      if (!localActiveImageStack.length && !localActiveRequestedItems.length && !localActiveCaseNode) return renderErrorLayoutState('Hồ sơ hiện tại chưa có nội dung yêu cầu Garage xử lý.');
      garagePortalMounted = true;
      try { prefetchGpsCoordinates(); } catch (_) {}

      // Giao diện app nhiều màn hình nằm ở js/features/workshop/app-flow.js (renderGarageApp).
      const { isFirstPaint } = renderGarageApp();

      document.querySelectorAll('.garage-quote-textarea-node').forEach(textarea => {
        textarea.addEventListener('input', () => { scheduleGarageImageNoteAutosave(Number(textarea.dataset.indexToken), textarea.value); refreshGarageProgressUI(); });
      });
      document.querySelectorAll('.garage-evidence-input').forEach(input => input.addEventListener('change', () => handleGarageEvidenceFiles(Number(input.dataset.requestIndex), Array.from(input.files || []))));
      document.querySelectorAll('.evidence-note').forEach(textarea => {
        const index = Number(textarea.id.split('_').pop());
        textarea.addEventListener('input', () => scheduleGarageEvidenceNoteAutosave(index, textarea.value));
      });

      const mobileSubmitBtn = document.getElementById('btnMobileSubmitGarageResponse');
      if (mobileSubmitBtn) mobileSubmitBtn.addEventListener('click', pipelineTriggerGarageDataLockSubmission);

      refreshGarageProgressUI();
      // Lần đầu vào hồ sơ: hỏi quyền vị trí trước khi gara bắt đầu chụp ảnh (location-consent.js).
      if (isFirstPaint && typeof window.promptWorkshopLocationConsent === 'function') window.promptWorkshopLocationConsent();
    }


function cameraLocationError(status) {
  return {address:null,coords:null,status,timestamp:Date.now()};
}
