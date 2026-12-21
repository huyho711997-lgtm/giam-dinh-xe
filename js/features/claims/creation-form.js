

    function switchCreateFlow(mode) {
      activeCreateFlowMode = mode;
      
      if (mode === 'template') {
        caseRequestedItemsDraft = [];
      } else if (mode === 'excel') {
        if (caseRequestedItemsDraft.length === 0) {
          caseRequestedItemsDraft = [
            { id: generateUniqueReqId(), tenHangMuc: '' },
            { id: generateUniqueReqId(), tenHangMuc: '' },
            { id: generateUniqueReqId(), tenHangMuc: '' }
          ];
        }
      } else if (mode === 'combined') {
        if (caseRequestedItemsDraft.length === 0) {
          caseRequestedItemsDraft = [
            { id: generateUniqueReqId(), tenHangMuc: '' },
            { id: generateUniqueReqId(), tenHangMuc: '' },
            { id: generateUniqueReqId(), tenHangMuc: '' }
          ];
        }
      } else if (mode === 'image') {
        caseRequestedItemsDraft = [];
      }
      
      renderActiveTabContent();
    }


    function resetCaseCreationForm() {
      const plateInput = document.getElementById('txtPlateNumber');
      const garageInput = document.getElementById('txtGaragePartner');
      if (plateInput) plateInput.value = '';
      if (garageInput) garageInput.value = '';
      if (typeof clearCaseIntake === 'function') clearCaseIntake();

      caseRequestedItemsDraft = [
        { id: generateUniqueReqId(), tenHangMuc: '' },
        { id: generateUniqueReqId(), tenHangMuc: '' },
        { id: generateUniqueReqId(), tenHangMuc: '' }
      ];

      const fileInput = document.getElementById('fileImageUploader');
      if (fileInput) fileInput.value = '';

      const gridHolder = document.getElementById('boxPreviewsHolder');
      if (gridHolder) gridHolder.innerHTML = '';

      const labelSummary = document.getElementById('lblDropzoneSummary');
      if (labelSummary) labelSummary.textContent = 'Chưa có ảnh nào được chọn.';

      // Clear OCR extraction panels and items
      try {
        resetOcrScanPanel();
      } catch (e) {}

      activeCreateFlowMode = 'select';
      editingCaseId = null;
    }


    function applyTemplateToDraft(templateName) {
      const templates = {
        'giam-dinh-xe': [
          // TASK-052: tên theo mục "Hồ sơ giấy tờ" trên TPAX; giữ ghi chú chụp trong ngoặc. GPLX giữ tên VNeID (hướng dẫn chụp có điểm, TASK-050);
          // CCCD và ảnh tổng thể 4 góc không có mục trên TPAX nên giữ tên. Hồ sơ cũ không đổi.
          'Đăng ký xe (2 mặt)',
          'Giấy phép lái xe trên VNeID/VNeTraffic (có điểm)',   // TASK-050: quy định mới cần GPLX tích hợp thể hiện điểm; hồ sơ cũ giữ nguyên
          'Căn cước công dân (2 mặt)',
          'Đăng kiểm xe',
          'Hình ảnh tổng thể xe (4 góc chéo)',
          'Tem đăng kiểm',
          'Số khung',
          'Thông số lốp'
        ],
        // TASK-051: tên hạng mục theo danh mục TPAX (đồng bộ app mobile b113)
        'dau-xe': ['Cản trước', 'Ca lăng', 'Capo', 'Đèn pha trái', 'Đèn pha phải', 'Kính chắn gió trước', 'Tai xe trái', 'Tai xe phải'],
        'duoi-xe': ['Cản sau Badosox sau', 'Cốp sau', 'Đèn hậu trái', 'Đèn hậu phải', 'Ốp đen cản sau', 'Xương cản sau'],
        'than-xe': ['Cụm gương chiếu hậu trái', 'Cụm gương chiếu hậu phải', 'Cửa trước trái', 'Cửa trước phải', 'Cửa sau trái', 'Cửa sau phải', 'Hông xe trái', 'Hông xe phải']
      };
      
      const items = templates[templateName] || [];
      caseRequestedItemsDraft = items.map(name => ({
        id: generateUniqueReqId(),
        tenHangMuc: name
      }));
      
      switchCreateFlow('standard');
    }


    function updateStatsCounters(val) {
      const allEntries = Object.entries(val || cachedCasesPayload || {});
      const metricTotal = allEntries.length;
      const metricCompleted = allEntries.filter(([,item]) => item.trangThai === STATUS_COMPLETED).length;
      const metricPending = metricTotal - metricCompleted;

      const totalLbl = document.getElementById('lblTotalCases');
      const pendingLbl = document.getElementById('lblPendingCases');
      const completedLbl = document.getElementById('lblCompletedCases');
      
      if (totalLbl) totalLbl.textContent = metricTotal;
      if (pendingLbl) pendingLbl.textContent = metricPending;
      if (completedLbl) completedLbl.textContent = metricCompleted;
      updateInspectionSummary(metricTotal,metricPending,metricCompleted);
    }
