import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = rel => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');

function renderHeader() {
  const ctx = vm.createContext({
    window:{matchMedia:() => ({matches:true})},
    document:{addEventListener(){}, body:{classList:{contains:() => false}}},
    localStorage:{getItem:() => null, setItem(){}},
    hasUserPermission:() => true, activeDashboardTab:'home', setTimeout, clearTimeout,
    currentTheme:'dark', SVGS:{MOON:'', SUN:'', LOGOUT:''},
    escapeHtmlOutput:v => String(v),
    getAuthenticatedUserPresentation:() => ({initials:'H', displayName:'Huy', role:'GĐV'})
  });
  vm.runInContext(read('../js/core/navigation.js'), ctx);
  const node = {innerHTML:''};
  ctx.renderNavigationUserProfile({}, node);
  return node.innerHTML;
}

function headerActions(html) {
  const start = html.indexOf('class="notif-toolbar"');
  assert.ok(start > 0, 'thiếu thanh công cụ thông báo');
  return html.slice(start, html.indexOf('id="notificationItemsHolder"'));
}

test('khung thông báo dùng thanh biểu tượng, giữ nguyên chức năng ba nút', () => {
  const bar = headerActions(renderHeader());
  assert.match(bar, /id="btnNotifSoundToggle" class="notif-tool notif-tool--sound" onclick="toggleNotificationSound\(event\)"/);
  assert.match(bar, /class="notif-tool notif-tool--read" onclick="markAllNotificationsAsRead\(\)"/);
  assert.match(bar, /class="notif-tool notif-tool--clear" onclick="dismissAllNotifications\(\)"/);
  // Bỏ kiểu chữ gạch chân cũ
  assert.doesNotMatch(bar, /text-decoration:\s*underline/);
  assert.doesNotMatch(bar, /Đã đọc tất cả<\/button>|Xóa tất cả<\/button>/);
});

test('nút biểu tượng có nhãn cho trình đọc màn hình và nhãn nổi khi chạm/rê chuột', () => {
  const bar = headerActions(renderHeader());
  assert.match(bar, /role="toolbar"/);
  assert.match(bar, /aria-label="Đọc tất cả" data-tip="Đọc tất cả"/);
  assert.match(bar, /aria-label="Xoá tất cả" data-tip="Xoá tất cả"/);
  // Không để title trùng với nhãn nổi (tránh hai tooltip chồng nhau)
  assert.doesNotMatch(bar, /notif-tool--read"[^>]*title=/);
  assert.doesNotMatch(bar, /notif-tool--clear"[^>]*title=/);
});

test('stylesheet thanh công cụ được nạp và hiệu ứng rê chuột chỉ cho thiết bị có chuột', () => {
  const index = read('../index.html');
  assert.match(index, /<link rel="stylesheet" href="css\/notification-center\.css\?v=[^"]+">/);
  const css = read('../css/notification-center.css');
  assert.match(css, /@media \(hover: hover\)/);
  assert.match(css, /\.notif-tool\[data-tip\]:active::after/);
  assert.match(css, /\.notif-tool\[data-tip\]:focus-visible::after/);
  assert.match(css, /\.notif-tool svg \{ width: 15px; height: 15px;/);
  // Chỉ dùng biến màu của theme (đồng bộ sáng/tối)
  assert.match(css, /var\(--surface-soft\)/);
  assert.match(css, /var\(--primary\)/);
});
