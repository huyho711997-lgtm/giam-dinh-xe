// Thao tác nhanh cho cổng giám định Workshop: lọc theo trạng thái ảnh.
window.workshopStatusFilter = window.workshopStatusFilter || 'all';

function syncWorkshopFilterChips() {
  const cards = document.querySelectorAll('[data-garage-portal="active"] .evidence-request-card');
  if (!cards.length && !document.getElementById('workshopSticky')) return;
  const total = cards.length;
  let done = 0;
  cards.forEach(card => { if (card.classList.contains('is-complete')) done++; });
  const counts = {wsCountAll: total, wsCountPending: total - done, wsCountDone: done};
  Object.keys(counts).forEach(id => { const node = document.getElementById(id); if (node) node.textContent = String(counts[id]); });
  const current = window.workshopStatusFilter || 'all';
  document.querySelectorAll('[data-ws-filter]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.wsFilter === current)));
  // Làm nổi bật duy nhất hạng mục tiếp theo cần chụp.
  let marked = false;
  cards.forEach(card => {
    const isNext = !marked && !card.classList.contains('is-complete');
    if (isNext) marked = true;
    card.classList.toggle('is-next', isNext);
  });
}

function setWorkshopStatusFilter(value) {
  window.workshopStatusFilter = ['pending', 'done'].includes(value) ? value : 'all';
  filterPortalHangMucCards(typeof portalSearchTerm === 'string' ? portalSearchTerm : '');
  syncWorkshopFilterChips();
}

// Rung nhẹ khi bấm nút chụp nhanh (thiết bị hỗ trợ).
document.addEventListener('click', event => {
  if (event.target.closest && event.target.closest('.workshop-quick-camera') && navigator.vibrate) { try { navigator.vibrate(8); } catch (_) {} }
}, true);
