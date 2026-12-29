

    function renderNavigationUserProfile(userInstance, targetNode) {
      if (!targetNode) return;
      const profile = getAuthenticatedUserPresentation(userInstance);
      const activeThemeIcon = currentTheme === 'light' ? SVGS.MOON : SVGS.SUN;
      targetNode.innerHTML = `
        <div class="nav-user-zone">
          <div style="width: 2px; height: 32px; background: linear-gradient(to bottom, transparent, rgba(216, 180, 109, 0.35), transparent); margin-right: 4px; margin-left: 8px;"></div>
          
          <!-- TOP NOTIFICATION BELL COMPONENT -->
          <div style="position: relative;" id="navNotificationWrapper">
            <button type="button" class="btn-premium btn-secondary nav-logout-icon" title="Thông báo hệ thống" onclick="toggleNotificationCenterDropdown(event)" style="position: relative; width: 42px; height: 42px; border-radius: 12px; display: grid; place-items: center; cursor: pointer;">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>
              <span id="navNotificationBadge" style="display: none; position: absolute; top: -3px; right: -3px; background: #ef4444; color: #ffffff; font-size: 10px; font-weight: 850; padding: 2px 6px; border-radius: 99px;  border: 2px solid var(--surface); box-shadow: 0 2px 6px rgba(239,68,68,0.4);">0</span>
            </button>

            <!-- FLOATING NOTIFICATION CENTER DROPDOWN PANEL -->
            <div id="notificationCenterDropdownMenu" style="display: none; position: absolute; top: calc(100% + 10px); right: 0; width: 420px; z-index: 99999; background: var(--surface-strong); border: 1px solid var(--border-strong); border-radius: 20px; box-shadow: 0 20px 50px rgba(0,0,0,0.35); padding: 0; overflow: hidden;">
              <div style="padding: 16px 20px; border-bottom: 1px solid var(--border); display: flex; justify-content: space-between; align-items: center; background: var(--surface);">
                <div style="display: flex; align-items: center; gap: 10px;">
                  <strong style="font-size: 14px; color: var(--text-main); font-weight: 850; display: flex; align-items: center; gap: 8px; white-space: nowrap;">
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" style="color: var(--primary);"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>
                    <span>Thông báo</span>
                  </strong>
                  <span id="lblNotifUnreadCount" style="font-size: 11px; background: rgba(216,180,109,0.15); color: var(--primary); font-weight: 850; padding: 3px 10px; border-radius: 99px; display: none;">0 mới</span>
                </div>
                <!-- Thanh công cụ biểu tượng (css/notification-center.css, TASK-064) -->
                <div class="notif-toolbar" role="toolbar" aria-label="Tác vụ thông báo">
                  <button type="button" id="btnNotifSoundToggle" class="notif-tool notif-tool--sound" onclick="toggleNotificationSound(event)" aria-label="Bật/tắt âm thanh thông báo"></button>
                  <span class="notif-tool-sep" aria-hidden="true"></span>
                  <button type="button" class="notif-tool notif-tool--read" onclick="markAllNotificationsAsRead()" aria-label="Đọc tất cả" data-tip="Đọc tất cả">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12.5l4.5 4.5L15 8.5"></path><path d="M10.5 16l1 1L22 6.5"></path></svg>
                  </button>
                  <button type="button" class="notif-tool notif-tool--clear" onclick="dismissAllNotifications()" aria-label="Xoá tất cả" data-tip="Xoá tất cả">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"></path><path d="M8 6V4.5A1.5 1.5 0 0 1 9.5 3h5A1.5 1.5 0 0 1 16 4.5V6"></path><path d="M5.5 6l1 13.2A2 2 0 0 0 8.5 21h7a2 2 0 0 0 2-1.8L18.5 6"></path><path d="M10 11v6M14 11v6"></path></svg>
                  </button>
                </div>
              </div>
              <div id="notificationItemsHolder" style="max-height: 360px; overflow-y: auto; padding: 10px; display: flex; flex-direction: column; gap: 8px;">
                <!-- Dynamic notification items -->
              </div>
            </div>
          </div>

          <button type="button" id="btnSeasonSnow" class="btn-premium btn-secondary nav-logout-icon season-snow-btn" onclick="HomeSeasonal.toggleMute()" hidden></button>
          <button class="btn-premium btn-secondary nav-logout-icon theme-btn theme-toggle-btn-node" title="Chuyển đổi giao diện Sáng/Tối" onclick="toggleTheme()">${activeThemeIcon}</button>
          <button type="button" class="nav-user-card" title="Mở hồ sơ người dùng" onclick="openUserProfileModal()">
            <div class="nav-user-avatar">${escapeHtmlOutput(profile.initials)}</div>
            <div class="nav-user-copy"><strong>${escapeHtmlOutput(profile.displayName)}</strong><em>${escapeHtmlOutput(profile.role)}</em></div>
          </button>
          <button class="btn-premium btn-secondary nav-logout-icon" title="Đăng xuất" aria-label="Đăng xuất" onclick="executeLogoutFlow()">${SVGS.LOGOUT}</button>
        </div>`;
    if (typeof HomeSeasonal !== 'undefined') HomeSeasonal.syncButton();
    }


    // ==========================================================================
    // SIDEBAR ĐIỀU HƯỚNG (thay cho các tab trên header) – css/app-sidebar.css
    // Giữ tên hàm cũ (renderHeaderNavigationLinks / removeHeaderNavigationLinks / navigateHeaderTab)
    // vì application.js, workspace.js, users.js, system.js đang gọi trực tiếp.
    // ==========================================================================
    const APP_SIDEBAR_COLLAPSE_KEY = 'app-sidebar-collapsed';
    const APP_SIDEBAR_GROUPS_KEY = 'app-sidebar-closed-groups-v1';
    const APP_SIDEBAR_ICONS = {
      home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1Z"/>',
      list:'<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
      pending:'<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M9 12h6M9 16h4"/>',
      contacts:'<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><circle cx="13" cy="9" r="2.4"/><path d="M8.6 15.2c.6-1.6 2.2-2.5 4.4-2.5s3.8.9 4.4 2.5"/>',
      tracker:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
      cancel:'<circle cx="12" cy="12" r="9"/><path d="m15 9-6 6m0-6 6 6"/>',
      report:'<path d="M4 20h16"/><path d="M7 16v-5M12 16V6M17 16v-8"/>',
      payment:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/>',
      transfer:'<path d="M4 7h13l-3-3M20 17H7l3 3"/>',
      field:'<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11Z"/><circle cx="12" cy="10" r="2.5"/>',
      letter:'<path d="M4 6h16v12H4z"/><path d="m4 7 8 6 8-6"/>',
      forms:'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
      scene:'<path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/><path d="M2 2l7.586 7.586"/><circle cx="11" cy="11" r="2"/>',
      rescue:'<path d="M3 16V8h11v8M14 11h4l3 3v2h-7M3 16h18"/><circle cx="7.5" cy="17.5" r="1.8"/><circle cx="17.5" cy="17.5" r="1.8"/>',
      drive:'<path d="M8.5 3h7l6 10.5-3.5 6H6L2.5 13.5Z"/><path d="m8.5 3 6 10.5H21M15.5 3l-9.5 16.5M2.5 13.5h12"/>',
      system:'<path d="M12 3 4 6v6c0 5 3.4 8.3 8 9 4.6-.7 8-4 8-9V6Z"/><path d="m9 12 2 2 4-4"/>',
      pin:'<path d="M9 4h6l-1 6 3 3v2H7v-2l3-3Z"/><path d="M12 15v6"/>',
      menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',
      chevron:'<path d="m7 10 5 5 5-5"/>',
      close:'<path d="m6 6 12 12M18 6 6 18"/>'
    };
    const appSidebarIcon = (name, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${APP_SIDEBAR_ICONS[name] || ''}</svg>`;

    // Cấu trúc menu theo nhóm; quyền hiển thị giữ đúng như các tab header trước đây.
    function getAppSidebarGroups() {
      const showList = hasUserPermission('list', 'view');
      const showPending = hasUserPermission('pending', 'view');
      const showReport = hasUserPermission('report', 'view');
      return [
        { id: 'overview', label: 'Tổng quan', items: [
          { tab: 'home', title: 'Trang chủ', icon: 'home', show: true }
        ]},
        { id: 'claims', label: 'Quản lý hồ sơ', items: [
          { tab: 'list', title: 'Hồ sơ giám định', icon: 'list', show: showList, also: ['create'] },
          { tab: 'pending', title: 'Hồ sơ bồi thường', icon: 'pending', show: showPending },
          { tab: 'pending_notes_tracker', title: 'Tiến độ hồ sơ tồn', icon: 'tracker', show: showPending },
          { tab: 'claim_cancellation', title: 'Đề xuất hủy hồ sơ', icon: 'cancel', show: showPending || showList },
          { tab: 'gdv_report', title: 'Báo cáo & thống kê GĐV', icon: 'report', show: showReport }
        ]},
        { id: 'accounting', label: 'Kế toán', items: [
          { tab: 'accounting_claims', title: 'Hồ sơ thanh toán', icon: 'payment', show: hasUserPermission('accounting', 'review') },
          { tab: 'accounting_transfer', title: 'Chuyển hồ sơ', icon: 'transfer', show: hasUserPermission('accounting', 'view') }
        ]},
        { id: 'operations', label: 'Nghiệp vụ', items: [
          { tab: 'field_reimbursements', title: 'Hiện trường', icon: 'field', show: hasUserPermission('field_reimb', 'view') },
          { tab: 'rescue_cost', title: 'Chi phí cứu hộ', icon: 'rescue', show: hasUserPermission('rescue_cost', 'view') },
          // Trang vẽ sơ đồ độc lập (không cần mở hồ sơ): mở ngay trong thẻ hiện tại (nút X trên trang đó quay về app).
          { tab: 'scene_standalone', title: 'Vẽ sơ đồ hiện trường', icon: 'scene', show: showList || showPending, href: 'so-do-hien-truong.html' },
          { tab: 'contacts', title: 'Danh bạ nội bộ', icon: 'contacts', show: hasUserPermission('contacts', 'view') },
          { tab: 'shared_forms', title: 'Biểu mẫu dùng chung', icon: 'forms', show: hasUserPermission('shared_forms', 'view') },
          // Soạn công văn & hỏi nghiệp vụ bằng AI; dùng chung quyền xem với Biểu mẫu dùng chung.
          { tab: 'official_letters', title: 'AI nghiệp vụ', icon: 'letter', show: hasUserPermission('shared_forms', 'view') }
        ]},
        { id: 'system', label: 'Hệ thống', items: [
          { tab: 'users', title: 'Quản trị hệ thống', icon: 'system', show: hasUserPermission('users', 'view'), also: ['system'] },
          // Quản lý toàn bộ Google Drive của chủ tài khoản: chỉ Admin hệ thống (máy chủ kiểm tra thêm DRIVE_MANAGER_UIDS).
          { tab: 'drive_manager', title: 'Google Drive', icon: 'drive', show: hasUserPermission('users', 'admin') }
        ]}
      ].map(group => ({ ...group, items: group.items.filter(item => item.show) })).filter(group => group.items.length);
    }

    function isAppSidebarItemActive(item) {
      return activeDashboardTab === item.tab || (item.also || []).includes(activeDashboardTab);
    }

    function readAppSidebarClosedGroups() {
      try { const value = JSON.parse(localStorage.getItem(APP_SIDEBAR_GROUPS_KEY) || '[]'); return new Set(Array.isArray(value) ? value : []); }
      catch (_) { return new Set(); }
    }
    function toggleAppSidebarGroup(button) {
      const group = button.closest('.app-sidebar-group');
      if (!group) return;
      const closed = group.classList.toggle('is-closed');
      button.setAttribute('aria-expanded', String(!closed));
      const saved = readAppSidebarClosedGroups();
      if (closed) saved.add(group.dataset.group); else saved.delete(group.dataset.group);
      try { localStorage.setItem(APP_SIDEBAR_GROUPS_KEY, JSON.stringify([...saved])); } catch (_) {}
    }

    // Mặc định: thu gọn + tự mở khi rê chuột. Chỉ khi người dùng bấm "Ghim" mới lưu '0' (luôn mở).
    function readAppSidebarCollapsed() {
      try { return localStorage.getItem(APP_SIDEBAR_COLLAPSE_KEY) !== '0'; } catch (_) { return true; }
    }

    const appSidebarPinLabel = pinned => pinned ? 'Bỏ ghim thanh bên (tự thu gọn)' : 'Ghim thanh bên luôn mở';

    function toggleAppSidebarCollapsed() {
      const collapsed = !document.body.classList.contains('app-sidebar-collapsed');
      document.body.classList.toggle('app-sidebar-collapsed', collapsed);
      document.getElementById('appSidebar')?.classList.toggle('is-peek', collapsed); // con trỏ đang ở trên sidebar
      try { localStorage.setItem(APP_SIDEBAR_COLLAPSE_KEY, collapsed ? '1' : '0'); } catch (_) {}
      const btn = document.getElementById('appSidebarCollapseBtn');
      if (btn) {
        btn.setAttribute('aria-pressed', String(!collapsed));
        btn.title = appSidebarPinLabel(!collapsed);
        btn.setAttribute('aria-label', btn.title);
        const label = btn.querySelector('.app-sidebar-link-text');
        if (label) label.textContent = collapsed ? 'Ghim thanh bên' : 'Thu gọn thanh bên';
      }
    }

    // Rê chuột vào → mở (trễ 120ms để lướt ngang qua không bật mở); rê ra → thu lại (trễ 180ms).
    // Bàn phím: Tab vào sidebar cũng mở, Tab ra thì thu. Chỉ áp dụng desktop, chưa ghim.
    const APP_SIDEBAR_DESKTOP_MQ = window.matchMedia ? window.matchMedia('(min-width: 1025px)') : { matches: true };
    function bindAppSidebarPeek(sidebar) {
      let timer = 0;
      const canPeek = () => document.body.classList.contains('app-sidebar-collapsed') && APP_SIDEBAR_DESKTOP_MQ.matches;
      const setPeek = (open, delay) => {
        clearTimeout(timer);
        timer = setTimeout(() => sidebar.classList.toggle('is-peek', open && canPeek()), delay);
      };
      sidebar.addEventListener('mouseenter', () => { if (canPeek()) setPeek(true, 120); });
      // Chỉ giữ mở khi đang điều hướng bằng bàn phím (focus-visible); bấm chuột xong rê ra vẫn thu lại.
      sidebar.addEventListener('mouseleave', () => { if (!sidebar.querySelector(':focus-visible')) setPeek(false, 180); });
      sidebar.addEventListener('focusin', () => { if (canPeek() && sidebar.querySelector(':focus-visible')) setPeek(true, 0); });
      sidebar.addEventListener('focusout', event => { if (!sidebar.contains(event.relatedTarget) && !sidebar.matches(':hover')) setPeek(false, 0); });
    }

    // Mobile: sidebar trượt ra trên lớp phủ.
    function setAppSidebarOpen(open) {
      document.body.classList.toggle('app-sidebar-open', !!open);
      document.getElementById('appSidebarMenuBtn')?.setAttribute('aria-expanded', String(!!open));
      if (open) document.querySelector('#appSidebar .app-sidebar-link.is-active, #appSidebar .app-sidebar-link')?.focus({ preventScroll: true });
    }

    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && document.body.classList.contains('app-sidebar-open')) {
        setAppSidebarOpen(false);
        document.getElementById('appSidebarMenuBtn')?.focus();
      }
    });

    function renderAppSidebarMarkup(groups) {
      const collapsed = document.body.classList.contains('app-sidebar-collapsed');
      const closedGroups = readAppSidebarClosedGroups();
      return `
        <div class="app-sidebar-brand">
          <button type="button" class="app-sidebar-logo" onclick="navigateHeaderTab('home')" title="Về trang chủ" aria-label="TASCO DLK – về trang chủ">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-5"/></svg>
          </button>
          <div class="app-sidebar-brand-copy"><strong>TASCO DLK</strong><span>Xe cơ giới</span></div>
          <button type="button" class="app-sidebar-close" onclick="setAppSidebarOpen(false)" aria-label="Đóng menu">${appSidebarIcon('close')}</button>
        </div>
        <nav class="app-sidebar-nav" aria-label="Điều hướng chính">
          ${groups.map(group => {
            const closed = closedGroups.has(group.id) && !group.items.some(isAppSidebarItemActive);
            return `
            <div class="app-sidebar-group${closed ? ' is-closed' : ''}" data-group="${group.id}" role="group" aria-label="${group.label}">
              <button type="button" class="app-sidebar-group-label" onclick="toggleAppSidebarGroup(this)" aria-expanded="${!closed}" aria-controls="app-sidebar-group-${group.id}"><span>${group.label}</span>${appSidebarIcon('chevron')}</button>
              <div class="app-sidebar-group-separator" aria-hidden="true"></div>
              <div class="app-sidebar-group-items" id="app-sidebar-group-${group.id}">
              ${group.items.map(item => {
                const active = isAppSidebarItemActive(item);
                const action = item.href ? `window.location.href='${item.href}'` : `navigateHeaderTab('${item.tab}')`;
                return `<button type="button" class="app-sidebar-link${active ? ' is-active' : ''}" data-tab="${item.tab}" onclick="${action}" title="${item.title}" ${active ? 'aria-current="page"' : ''}>
                  <span class="app-sidebar-ico">${appSidebarIcon(item.icon)}</span>
                  <span class="app-sidebar-link-text">${item.title}</span>
                  ${item.badge ? `<span class="app-sidebar-badge">${item.badge}</span>` : ''}
                </button>`;
              }).join('')}
              </div>
            </div>`;
          }).join('')}
        </nav>
        <div class="app-sidebar-foot">
          <button type="button" id="appSidebarCollapseBtn" class="app-sidebar-collapse" onclick="toggleAppSidebarCollapsed()" aria-pressed="${!collapsed}" title="${appSidebarPinLabel(!collapsed)}" aria-label="${appSidebarPinLabel(!collapsed)}">
            <span class="app-sidebar-ico">${appSidebarIcon('pin')}</span><span class="app-sidebar-link-text">${collapsed ? 'Ghim thanh bên' : 'Thu gọn thanh bên'}</span><span class="app-sidebar-switch" aria-hidden="true"></span>
          </button>
        </div>`;
    }

    function renderHeaderNavigationLinks() {
      const navContainer = document.getElementById('mainNavigationBar');
      if (!navContainer) return;
      document.getElementById('headerNavTabsContainer')?.remove(); // bỏ tab header kiểu cũ (nếu còn)

      const groups = getAppSidebarGroups();
      if (!document.body.classList.contains('has-app-sidebar') && readAppSidebarCollapsed()) document.body.classList.add('app-sidebar-collapsed');
      document.body.classList.add('has-app-sidebar');

      let sidebar = document.getElementById('appSidebar');
      if (!sidebar) {
        sidebar = document.createElement('aside');
        sidebar.id = 'appSidebar';
        sidebar.className = 'app-sidebar';
        sidebar.setAttribute('aria-label', 'Thanh điều hướng');
        document.body.prepend(sidebar);
        bindAppSidebarPeek(sidebar);
        const backdrop = document.createElement('div');
        backdrop.id = 'appSidebarBackdrop';
        backdrop.className = 'app-sidebar-backdrop';
        backdrop.addEventListener('click', () => setAppSidebarOpen(false));
        document.body.prepend(backdrop);
      }
      const navScroll = sidebar.querySelector('.app-sidebar-nav')?.scrollTop || 0;
      sidebar.innerHTML = renderAppSidebarMarkup(groups);
      sidebar.querySelector('.app-sidebar-nav').scrollTop = navScroll;

      // Thanh trên: nút menu (mobile) + tên trang hiện tại.
      let context = document.getElementById('appTopbarContext');
      if (!context) {
        context = document.createElement('div');
        context.id = 'appTopbarContext';
        context.className = 'app-topbar-context';
        navContainer.insertBefore(context, document.getElementById('navUserActionSpace'));
      }
      let current = null, currentGroup = null;
      for (const group of groups) for (const item of group.items) if (!current && isAppSidebarItemActive(item)) { current = item; currentGroup = group; }
      context.innerHTML = `
        <button type="button" id="appSidebarMenuBtn" class="app-topbar-menu" onclick="setAppSidebarOpen(true)" aria-controls="appSidebar" aria-expanded="${document.body.classList.contains('app-sidebar-open')}" aria-label="Mở menu điều hướng">${appSidebarIcon('menu')}</button>
        ${renderAppBreadcrumb(current, currentGroup)}`;
    }

    // ---- Đường dẫn trên thanh trên: Trang chủ › Nhóm › Trang [› Mục con] ----
    // "Trang chủ" và cấp trang (khi đang ở mục con) bấm được; cấp cuối là trang hiện tại.
    const APP_ADMIN_SUBTAB_LABELS = { users: 'Tài khoản', 'api-keys': 'Gemini API', cloudinary: 'Cloudinary', 'audit-logs': 'Nhật ký hoạt động', 'kpi-config': 'Hệ số KPI & lương', seasonal: 'Hiệu ứng mùa lễ' };
    function getAppBreadcrumbSubLevel() {
      if (activeDashboardTab === 'create') return 'Khởi tạo ca giám định';
      if (['users', 'system'].includes(activeDashboardTab) && typeof activeSystemAdminSubTab !== 'undefined') return APP_ADMIN_SUBTAB_LABELS[activeSystemAdminSubTab || 'users'] || '';
      return '';
    }
    function renderAppBreadcrumb(current, currentGroup) {
      const sep = '<svg class="app-topbar-sep" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
      const homeIcon = '<svg class="app-crumb-home-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1Z"/></svg>';
      const isHome = !current || current.tab === 'home';
      if (isHome) {
        return `<nav class="app-topbar-title" aria-label="Đường dẫn"><strong class="app-crumb-current" aria-current="page">${homeIcon}Trang chủ</strong></nav>`;
      }
      const sub = getAppBreadcrumbSubLevel();
      const crumbs = [`<button type="button" class="app-crumb-link app-crumb-home" onclick="navigateHeaderTab('home')" title="Về trang chủ">${homeIcon}<span>Trang chủ</span></button>`];
      if (currentGroup) crumbs.push(`<span class="app-crumb-group">${currentGroup.label}</span>`);
      if (sub) {
        crumbs.push(`<button type="button" class="app-crumb-link" onclick="${current.tab === 'users' ? "switchSystemAdminSubTab('users')" : `navigateHeaderTab('${current.tab}')`}">${current.title}</button>`);
        crumbs.push(`<strong class="app-crumb-current" aria-current="page">${sub}</strong>`);
      } else {
        crumbs.push(`<strong class="app-crumb-current" aria-current="page">${current.title}</strong>`);
      }
      return `<nav class="app-topbar-title" aria-label="Đường dẫn">${crumbs.join(sep)}</nav>`;
    }


    function removeHeaderNavigationLinks() {
      document.getElementById('headerNavTabsContainer')?.remove();
      document.getElementById('appSidebar')?.remove();
      document.getElementById('appSidebarBackdrop')?.remove();
      document.getElementById('appTopbarContext')?.remove();
      document.body.classList.remove('has-app-sidebar', 'app-sidebar-open');
    }

    // Tương thích ngược: runtime.js vẫn gọi để đóng menu header khi bấm ra ngoài.
    function setHeaderSubmenuOpen(sub, open) { sub?.classList.toggle('open', !!open); }
    function toggleHeaderSubmenu() {}


    function navigateHeaderTab(tabName) {
      setAppSidebarOpen(false); // mobile: đóng sidebar sau khi chọn

      if (tabName === 'gdv_report') {
        activeGdvReportView = 'weekly_zone';
      }

      const URLQueryStrings = new URLSearchParams(window.location.search);
      const caseIdToken = URLQueryStrings.get('idCa');
      
      if (caseIdToken) {
        activeDashboardTab = tabName;
        window.history.pushState({}, '', getCleanOriginBaseUrl());
        evaluateViewRoutingState(firebase.auth().currentUser);
      } else {
        switchWorkspaceTab(tabName);
      }
    }
