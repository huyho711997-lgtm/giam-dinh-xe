// ==========================================================================
// ĐỒNG BỘ TRANG ĐANG XEM ↔ ĐƯỜNG DẪN (hash routing)
// Ví dụ: …/giam-dinh-xe/#/ho-so-boi-thuong, #/quan-tri/nhat-ky,
//        #/ho-so-boi-thuong/<mã hồ sơ>  (đang mở form chỉnh sửa một hồ sơ bồi thường)
//        #/bao-cao-gdv?bao-cao=monthly_opened_claims (loại báo cáo đang xem)
//        #/ho-so-giam-dinh/<mã ca xe>?tab=notice  (đang mở trang chi tiết hồ sơ giám định + tab đang xem)
// - Tải lại trang / mở link chia sẻ → mở đúng trang (kiểm tra quyền, không có quyền → Trang chủ).
// - Mỗi lần chuyển trang → ghi vào lịch sử trình duyệt, nút Back/Forward hoạt động.
// - Mở một hồ sơ bồi thường → đường dẫn mang theo mã hồ sơ; F5 / Back / Forward / chia sẻ link mở lại đúng hồ sơ.
// - Không đụng đường dẫn ca xe ?idCa=… (Garage / kết quả giám định).
// Cơ chế: bọc các hàm sẵn có (evaluateViewRoutingState, switchWorkspaceTab,
// renderManagerDashboardWorkspace, switchSystemAdminSubTab) – không sửa logic bên trong.
// File này phải nạp SAU các file định nghĩa những hàm đó.
// ==========================================================================
(function () {
  const TAB_SLUGS = {
    home: 'trang-chu',
    list: 'ho-so-giam-dinh',
    create: 'tao-ca-giam-dinh',
    pending: 'ho-so-boi-thuong',
    pending_notes_tracker: 'tien-do-ho-so-ton',
    claim_cancellation: 'de-xuat-huy-ho-so',
    gdv_report: 'bao-cao-gdv',
    accounting_claims: 'ho-so-thanh-toan',
    accounting_transfer: 'chuyen-ho-so',
    field_reimbursements: 'hien-truong',
    shared_forms: 'bieu-mau',
    official_letters: 'cong-van-ai',
    contacts: 'danh-ba',
    rescue_cost: 'chi-phi-cuu-ho',
    drive_manager: 'google-drive',
    users: 'quan-tri'
  };
  const ADMIN_SUB_SLUGS = { users: 'tai-khoan', 'api-keys': 'gemini-api', cloudinary: 'cloudinary', 'audit-logs': 'nhat-ky', 'kpi-config': 'he-so-kpi', seasonal: 'hieu-ung-mua-le' };
  const ADMIN_ONLY_SUBS = ['api-keys', 'cloudinary', 'kpi-config', 'seasonal'];
  const REPORT_VIEWS = new Set(['weekly_zone', 'kpi_zone', 'backlog_watch', 'monthly_opened_claims', 'annual_claims_gdv', 'tnds_ton', 'table', 'chart', 'garage', 'daklak_reserve', 'ton_chua_hoa_don', 'car_brand_loss']);
  const SLUG_TABS = Object.fromEntries(Object.entries(TAB_SLUGS).map(([tab, slug]) => [slug, tab]));
  const SLUG_SUBS = Object.fromEntries(Object.entries(ADMIN_SUB_SLUGS).map(([sub, slug]) => [slug, sub]));

  // Quyền xem từng trang – giống các điều kiện trong switchWorkspaceTab.
  function canAccessTab(tab) {
    const can = (m, a) => typeof hasUserPermission === 'function' && hasUserPermission(m, a);
    switch (tab) {
      case 'home': return true;
      case 'shared_forms': case 'official_letters': return can('shared_forms', 'view');
      case 'rescue_cost': return can('rescue_cost', 'view');
      case 'contacts': return can('contacts', 'view');
      case 'drive_manager': return can('users', 'admin');
      case 'list': return can('list', 'view');
      case 'create': return can('list', 'add');
      case 'pending': case 'pending_notes_tracker': return can('pending', 'view');
      case 'claim_cancellation': return can('pending', 'view') || can('list', 'view');
      case 'gdv_report': return can('report', 'view');
      case 'accounting_claims': return can('accounting', 'review');
      case 'accounting_transfer': return can('accounting', 'view');
      case 'field_reimbursements': return can('field_reimb', 'view');
      case 'users': return can('users', 'view');
      default: return false;
    }
  }

  // Mã hồ sơ đọc từ đường dẫn, đang chờ dữ liệu Firebase về để mở lại (sau F5 / mở link).
  let pendingResumeId = null;
  let pendingDataReady = false;
  let openingClaim = false;   // openEditPendingClaimModal đang chạy
  let syncingCase = false;    // đang mở/đóng chi tiết hồ sơ giám định theo đường dẫn → không ghi ngược lại URL
  let detailKey = null;       // mã ca xe của trang chi tiết hồ sơ giám định đang mở
  let syncingClaim = false;   // đang mở/đóng hồ sơ theo đường dẫn (Back/Forward/F5) → không ghi ngược lại URL

  const isCaseUrl = () => new URLSearchParams(location.search).has('idCa');

  // Đọc trang từ hash; null nếu đường dẫn không mang thông tin trang.
  function readRoute() {
    // Đoạn thứ 2 giữ nguyên chữ hoa/thường (mã hồ sơ Firebase phân biệt hoa thường).
    const match = String(location.hash || '').match(/^#\/([a-z0-9-]+)(?:\/([^/?#]+))?\/?(?:\?([^#]*))?$/i);
    if (!match) return null;
    const tab = SLUG_TABS[match[1].toLowerCase()];
    if (!tab) return { tab: 'home', sub: null, claimId: null, unknown: true };
    if (match[3] && tab !== 'gdv_report' && !(tab === 'list' && match[2])) return null;
    const sub = tab === 'users' && match[2] ? (SLUG_SUBS[match[2].toLowerCase()] || null) : null;
    let claimId = null;
    if (tab === 'pending' && match[2]) {
      try { claimId = decodeURIComponent(match[2]); } catch (_) { claimId = null; }
    }
    if (tab === 'list' && match[2]) {
      let caseKey = null;
      try { caseKey = decodeURIComponent(match[2]); } catch (_) { caseKey = null; }
      const resultsTab = new URLSearchParams(match[3] || '').get('tab');
      return { tab, sub, claimId, caseKey, resultsTab: resultsTab && /^[a-z0-9_-]+$/i.test(resultsTab) ? resultsTab : null };
    }
    if (tab === 'gdv_report') {
      const requested = new URLSearchParams(match[3] || '').get('bao-cao');
      return { tab, sub, claimId, report: REPORT_VIEWS.has(requested) ? requested : 'weekly_zone' };
    }
    return { tab, sub, claimId };
  }

  function currentHash() {
    const tab = typeof activeDashboardTab !== 'undefined' ? activeDashboardTab : 'home';
    // 'system' là trang con cũ của Quản trị → cùng đường dẫn.
    const normalized = tab === 'system' ? 'users' : tab;
    const slug = TAB_SLUGS[normalized];
    if (!slug) return null;
    if (normalized === 'gdv_report') {
      const report = typeof activeGdvReportView !== 'undefined' && REPORT_VIEWS.has(activeGdvReportView) ? activeGdvReportView : 'weekly_zone';
      return `#/${slug}?bao-cao=${encodeURIComponent(report)}`;
    }
    if (normalized === 'pending') {
      const id = (typeof editingPendingClaimId !== 'undefined' && editingPendingClaimId) || pendingResumeId;
      if (id) return `#/${slug}/${encodeURIComponent(id)}`;
    }
    if (normalized === 'list' && detailKey) {
      const tabKey = document.querySelector('#inspectionDetailOverlay .rs-tab.is-active')?.dataset?.tab;
      return `#/${slug}/${encodeURIComponent(detailKey)}${tabKey && tabKey !== 'info' ? `?tab=${encodeURIComponent(tabKey)}` : ''}`;
    }
    if (normalized === 'users' && typeof activeSystemAdminSubTab !== 'undefined') {
      const sub = ADMIN_SUB_SLUGS[activeSystemAdminSubTab || 'users'];
      if (sub) return `#/${slug}/${sub}`;
    }
    return `#/${slug}`;
  }

  // Ghi trang hiện tại lên đường dẫn. mode: 'push' (tạo mục lịch sử) | 'replace'.
  function writeRoute(mode) {
    if (isCaseUrl()) return;
    const hash = currentHash();
    if (!hash || location.hash === hash) return;
    const url = getCleanOriginBaseUrl() + hash;
    try { window.history[mode === 'push' ? 'pushState' : 'replaceState'](null, '', url); } catch (_) { /* file:// … */ }
  }

  // Áp trang từ đường dẫn vào trạng thái ứng dụng (trước khi vẽ).
  function applyRoute(route) {
    let tab = route.tab;
    if (!canAccessTab(tab)) tab = 'home';
    activeDashboardTab = tab;
    if (tab === 'gdv_report') activeGdvReportView = route.report || 'weekly_zone';
    if (tab === 'create' && typeof editingCaseId !== 'undefined' && !editingCaseId) activeCreateFlowMode = 'select';
    if (tab === 'users' && typeof activeSystemAdminSubTab !== 'undefined') {
      let sub = route.sub || 'users';
      if (ADMIN_ONLY_SUBS.includes(sub) && !(typeof hasUserPermission === 'function' && hasUserPermission('users', 'admin'))) sub = 'users';
      activeSystemAdminSubTab = sub;
    }
  }

  // Ghi mã hồ sơ đang mở lên đường dẫn: lần đầu mở → mục lịch sử mới (Back quay về danh sách);
  // đã có mã hồ sơ trên URL (F5, tạo mới → chuyển sang sửa) → thay thế, không chồng thêm mục.
  function writeClaimRoute() {
    if (isCaseUrl()) return;
    const hash = currentHash();
    if (!hash || location.hash === hash) return;
    const hadClaim = !!(readRoute() || {}).claimId;
    const url = getCleanOriginBaseUrl() + hash;
    try {
      if (hadClaim) window.history.replaceState(window.history.state, '', url);
      else window.history.pushState({ appClaim: true }, '', url);
    } catch (_) { /* file:// … */ }
  }

  function claimExists(id) {
    const payload = typeof cachedPendingClaimsPayload !== 'undefined' ? cachedPendingClaimsPayload : null;
    if (!payload) return false;
    return !!payload[id] || Object.values(payload).some(c => c && (c.id === id || c.idCa === id || c.maVuTonThat === id));
  }

  function openClaimFromRoute(id) {
    if (openingClaim || syncingClaim) return;
    pendingResumeId = null;
    if (!claimExists(id)) {
      if (typeof triggerToast === 'function') triggerToast('Không tìm thấy hồ sơ trong đường dẫn (hồ sơ đã bị xóa hoặc bạn không có quyền xem).', 'error');
      writeRoute('replace'); // bỏ mã hồ sơ khỏi URL
      return;
    }
    syncingClaim = true;
    Promise.resolve(window.openEditPendingClaimModal(id)).catch(() => {}).finally(() => { syncingClaim = false; });
  }

  // Đồng bộ form hồ sơ ↔ đường dẫn, gọi quanh mỗi lần ứng dụng đánh giá lại màn hình (gồm Back/Forward).
  //  'before' – trước khi vẽ: đóng form nếu URL không còn mã hồ sơ; giữ mã hồ sơ của URL để lần vẽ
  //             không ghi đè mất nó. 'after' – sau khi vẽ: mở hồ sơ mà URL yêu cầu (nếu dữ liệu đã về).
  function syncClaimFromRoute(phase) {
    if (isCaseUrl() || openingClaim || syncingClaim) return;
    const route = readRoute();
    const wanted = route && route.tab === 'pending' && canAccessTab('pending') ? route.claimId : null;
    const open = typeof editingPendingClaimId !== 'undefined' ? editingPendingClaimId : null;
    if (wanted) {
      if (wanted === open) return;
      pendingResumeId = wanted;
      if (phase === 'after' && pendingDataReady && activeDashboardTab === 'pending') openClaimFromRoute(wanted);
    } else {
      pendingResumeId = null;
      if (phase === 'before' && open && typeof window.closeAddPendingClaimModal === 'function') {
        syncingClaim = true;
        try { window.closeAddPendingClaimModal(); } finally { syncingClaim = false; }
      }
    }
  }

  // Dựng sẵn "khung đang tải" của trang chi tiết ngay khi script nạp (trước khi Firebase Auth / dữ liệu về),
  // để F5 trên đường dẫn hồ sơ đi thẳng vào đúng phần, không nháy qua Trang chủ / danh sách.
  function removeRoutePlaceholder() {
    const el = document.getElementById('inspectionDetailOverlay');
    if (!el || !el.dataset || !el.dataset.routePlaceholder) return;
    el.remove();
    document.body?.classList?.remove('inspection-detail-open');
  }
  function showRoutePlaceholder(route) {
    if (!route || route.tab !== 'list' || !route.caseKey || isCaseUrl() || !document.body) return;
    const el = document.createElement('div');
    el.id = 'inspectionDetailOverlay';
    el.dataset.routePlaceholder = '1';
    el.innerHTML = '<div class="portal-shell results-page" role="status" aria-live="polite"><header class="rs-topbar"><div class="rs-topbar-copy"><span class="rs-eyebrow">Hồ sơ giám định · Xe cơ giới</span><h1>Đang tải hồ sơ…</h1></div></header></div>';
    document.body.appendChild(el);
    document.body.classList.add('inspection-detail-open');
  }
  // Vào thẳng đúng trang từ đường dẫn: đặt trang đang xem TRƯỚC lần vẽ đầu tiên (quyền kiểm lại sau khi đăng nhập).
  function primeFromLocation() {
    if (isCaseUrl()) return;
    const route = readRoute();
    if (!route || route.unknown) return;
    activeDashboardTab = route.tab;
    if (route.tab === 'gdv_report') activeGdvReportView = route.report || 'weekly_zone';
    if (route.tab === 'users' && typeof activeSystemAdminSubTab !== 'undefined' && route.sub) activeSystemAdminSubTab = route.sub;
    showRoutePlaceholder(route);
  }

  const detailOverlayOpen = () => !!document.getElementById('inspectionDetailOverlay');

  // Đồng bộ trang chi tiết hồ sơ giám định ↔ đường dẫn (F5, Back/Forward, mở link chia sẻ).
  function syncCaseFromRoute() {
    if (isCaseUrl() || syncingCase) return;
    const route = readRoute();
    const wanted = route && route.tab === 'list' && canAccessTab('list') ? route.caseKey : null;
    if (wanted && (wanted !== detailKey || !detailOverlayOpen())) {
      if (typeof window.openInspectionDetail !== 'function') return;
      syncingCase = true;
      try { window.openInspectionDetail(wanted, route.resultsTab); detailKey = detailOverlayOpen() ? wanted : null; } finally { syncingCase = false; }
      document.getElementById('inspectionDetailOverlay')?.removeAttribute?.('data-route-placeholder');
    } else if (!wanted && (detailKey || detailOverlayOpen())) {
      syncingCase = true;
      try { if (typeof window.closeInspectionDetail === 'function') window.closeInspectionDetail(); detailKey = null; } finally { syncingCase = false; }
    }
  }

  // Firebase trả dữ liệu hồ sơ → nếu URL đang chờ mở một hồ sơ thì mở ngay.
  function onPendingClaimsLoaded() {
    pendingDataReady = true;
    if (!pendingResumeId) return;
    if (activeDashboardTab !== 'pending') { pendingResumeId = null; return; }
    if (typeof editingPendingClaimId !== 'undefined' && editingPendingClaimId) { pendingResumeId = null; return; }
    openClaimFromRoute(pendingResumeId);
  }

  function wrap(name, make) {
    const original = window[name];
    if (typeof original !== 'function' || original.__routeSync) return;
    const wrapped = make(original);
    wrapped.__routeSync = true;
    window[name] = wrapped;
  }

  // 1) Mỗi lần ứng dụng quyết định hiển thị gì (tải trang, đăng nhập, Back/Forward):
  //    nếu đường dẫn có trang (#/…) và đã đăng nhập → mở đúng trang đó.
  wrap('evaluateViewRoutingState', original => function (userInstance, ...rest) {
    if (!userInstance) removeRoutePlaceholder();   // chưa đăng nhập → nhường chỗ cho màn hình đăng nhập
    if (userInstance && !isCaseUrl()) {
      const route = readRoute();
      if (route) applyRoute(route);
      syncClaimFromRoute('before');
    }
    const result = original.call(this, userInstance, ...rest);
    if (userInstance && !isCaseUrl()) { syncClaimFromRoute('after'); syncCaseFromRoute(); }
    return result;
  });

  // 2) Vẽ bảng điều khiển xong → chuẩn hoá đường dẫn (không tạo mục lịch sử mới),
  //    vd. lần đầu vào chưa có #, hoặc bị chuyển về Trang chủ vì không có quyền.
  wrap('renderManagerDashboardWorkspace', original => function (...args) {
    const result = original.apply(this, args);
    writeRoute('replace');
    return result;
  });

  // 3) Người dùng chuyển trang → thêm mục lịch sử để Back/Forward quay lại được.
  wrap('switchWorkspaceTab', original => function (...args) {
    const before = activeDashboardTab;
    const result = original.apply(this, args);
    writeRoute(activeDashboardTab !== before ? 'push' : 'replace');
    return result;
  });

  // 4) Tab con của Quản trị hệ thống.
  wrap('switchSystemAdminSubTab', original => function (...args) {
    const result = original.apply(this, args);
    writeRoute('push');
    return result;
  });

  // Chuyển loại báo cáo hoặc chọn bộ lọc yêu thích cũng cập nhật lịch sử trình duyệt.
  for (const name of ['switchGdvReportView', 'applyFavoriteFilterSettings']) {
    wrap(name, original => function (...args) {
      const before = activeGdvReportView;
      const result = original.apply(this, args);
      if (activeDashboardTab === 'gdv_report') writeRoute(activeGdvReportView !== before ? 'push' : 'replace');
      return result;
    });
  }

  // 5) Mở form hồ sơ bồi thường → ghi mã hồ sơ lên đường dẫn.
  wrap('openEditPendingClaimModal', original => async function (claimId, ...rest) {
    openingClaim = true;
    try {
      return await original.call(this, claimId, ...rest);
    } finally {
      openingClaim = false;
      const open = typeof editingPendingClaimId !== 'undefined' ? editingPendingClaimId : null;
      if (open && open === claimId && activeDashboardTab === 'pending') { pendingResumeId = null; writeClaimRoute(); }
    }
  });

  // 6) Đóng form hồ sơ → bỏ mã hồ sơ khỏi đường dẫn (quay về danh sách).
  wrap('closeAddPendingClaimModal', original => function (...args) {
    const result = original.apply(this, args);
    pendingResumeId = null;
    if (!syncingClaim && !isCaseUrl() && (readRoute() || {}).claimId) {
      if (window.history.state && window.history.state.appClaim) {
        try { window.history.back(); } catch (_) { writeRoute('replace'); }
      } else {
        writeRoute('replace');
      }
    }
    return result;
  });

  // 7) Mở trang chi tiết hồ sơ giám định → ghi mã ca xe lên đường dẫn (mục lịch sử mới, Back quay về danh sách).
  wrap('openInspectionDetail', original => function (caseKey, ...rest) {
    const result = original.call(this, caseKey, ...rest);
    if (syncingCase || isCaseUrl() || !detailOverlayOpen()) return result;
    const hadCase = !!(readRoute() || {}).caseKey;
    detailKey = caseKey;
    const hash = currentHash();
    if (hash && location.hash !== hash) {
      try {
        if (hadCase) window.history.replaceState(window.history.state, '', getCleanOriginBaseUrl() + hash);
        else window.history.pushState({ appCase: true }, '', getCleanOriginBaseUrl() + hash);
      } catch (_) { /* file:// … */ }
    }
    return result;
  });

  // 8) Đóng trang chi tiết → bỏ mã ca xe khỏi đường dẫn.
  wrap('closeInspectionDetail', original => function (...args) {
    const result = original.apply(this, args);
    const had = detailKey;
    detailKey = null;
    if (!syncingCase && had && !isCaseUrl() && (readRoute() || {}).caseKey) {
      if (window.history.state && window.history.state.appCase) {
        try { window.history.back(); } catch (_) { writeRoute('replace'); }
      } else {
        writeRoute('replace');
      }
    }
    return result;
  });

  // 9) Chuyển tab trong trang chi tiết → cập nhật ?tab= (không tạo mục lịch sử).
  wrap('switchResultsTab', original => function (...args) {
    const result = original.apply(this, args);
    if (detailKey && !syncingCase && !isCaseUrl()) writeRoute('replace');
    return result;
  });

  try { primeFromLocation(); } catch (_) { /* không chặn khởi động */ }

  // Cho phần khác dùng (vd. sao chép đường dẫn trang hiện tại).
  window.AppRoute = { read: readRoute, hashFor: currentHash, slugs: { ...TAB_SLUGS }, onPendingClaimsLoaded };
})();
