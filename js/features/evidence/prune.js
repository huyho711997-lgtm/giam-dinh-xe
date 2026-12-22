/* Xoá ảnh không cần thiết ngay trên trang kết quả giám định (chỉ người tạo hồ sơ hoặc Admin).
 * Xoá theo đường dẫn ảnh bằng transaction, nên ảnh Garage vừa tải thêm không bị ghi đè. */

// Trả về bản sao hạng mục đã bỏ các ảnh trong `removeUrls`.
function pruneEvidenceItem(item, removeUrls) {
  if (!item) return item;
  const drop = new Set(removeUrls);
  const next = { ...item, hinhAnhGarage: normalizeEvidenceImageUrls(item).filter(url => !drop.has(url)) };
  delete next.linkAnhGarage;   // trường cũ: nếu giữ lại, ảnh đã xoá sẽ hiện lại khi danh sách mới rỗng
  return next;
}

async function deleteEvidenceImages(requestIndex, removeUrls) {
  const node = localActiveCaseNode;
  if (!node?.idCa || !removeUrls.length) return false;
  if (!canManageCaseNode(node)) {
    triggerToast('Chỉ người tạo hồ sơ hoặc Admin mới được xoá ảnh.', 'error');
    return false;
  }
  try {
    const ref = dbNodeInstance.ref(`cases/${node.idCa}/hangMucYeuCauAnh/${requestIndex}`);
    // Lần gọi đầu của transaction có thể nhận null (chưa có cache) → trả nguyên để Firebase gửi lại dữ liệu thật.
    const result = await ref.transaction(current => (current ? pruneEvidenceItem(current, removeUrls) : current));
    if (!result.committed || !result.snapshot.val()) throw new Error('Hạng mục không còn tồn tại.');
    localActiveRequestedItems[requestIndex] = result.snapshot.val();
    logUserActivity('CASE_IMAGE_DELETE', `Xoá ${removeUrls.length} ảnh của xe BKS: ${node.bienSo || 'N/A'}`, { idCa: node.idCa, bienSo: node.bienSo });
    triggerToast(`Đã xoá ${removeUrls.length} ảnh khỏi hồ sơ.`, 'warning');
    refreshResultsAfterImageDelete();
    return true;
  } catch (error) {
    console.error(error);
    triggerToast('Không thể xoá ảnh: ' + error.message, 'error');
    return false;
  }
}

// Form chi tiết (overlay) tự vẽ lại nhờ listener realtime; trang kết quả dạng route thì vẽ lại tại chỗ.
function refreshResultsAfterImageDelete() {
  if (window.InspectionDetailIsOpen?.()) return;
  if (typeof rootContainer !== 'undefined' && rootContainer?.querySelector('.results-page')) renderPortalResultReadOnlyView('result');
}

// Hộp chọn nhiều ảnh để xoá một lượt.
function openEvidencePruner(requestIndex) {
  const item = localActiveRequestedItems[requestIndex];
  const urls = normalizeEvidenceImageUrls(item);
  if (!urls.length || !canManageCaseNode(localActiveCaseNode)) return;
  closeEvidencePruner();
  const picked = new Set();
  let armed = false, busy = false;
  const box = document.createElement('div');
  box.id = 'evidencePruner';
  box.className = 'ev-prune';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', 'Chọn ảnh cần xoá');
  box.innerHTML = `
    <div class="ev-prune-card">
      <header><div><b>Xoá ảnh không cần thiết</b><small>${escapeHtmlOutput(item.tenHangMuc || `Hạng mục ${requestIndex + 1}`)} · ${urls.length} ảnh</small></div>
        <button type="button" class="ev-prune-x" data-act="close" aria-label="Đóng">×</button></header>
      <div class="ev-prune-grid">${urls.map((url, i) => `
        <label class="ev-prune-tile"><input type="checkbox" data-i="${i}"><img src="${escapeAttributeData(url)}" alt="Ảnh ${i + 1}" loading="lazy"><span>${i + 1}</span></label>`).join('')}
      </div>
      <footer><button type="button" class="ev-prune-btn" data-act="all">Chọn tất cả</button>
        <button type="button" class="ev-prune-btn" data-act="close">Đóng</button>
        <button type="button" class="ev-prune-btn is-danger" data-act="delete" disabled>Xoá ảnh đã chọn</button></footer>
    </div>`;

  const paint = () => {
    armed = false;
    const del = box.querySelector('[data-act="delete"]');
    del.disabled = !picked.size;
    del.textContent = picked.size ? `Xoá ${picked.size} ảnh đã chọn` : 'Xoá ảnh đã chọn';
    box.querySelector('[data-act="all"]').textContent = picked.size === urls.length ? 'Bỏ chọn' : 'Chọn tất cả';
  };
  box.addEventListener('change', event => {
    const i = Number(event.target.dataset.i);
    if (event.target.checked) picked.add(i); else picked.delete(i);
    paint();
  });
  box.addEventListener('click', async event => {
    const act = event.target === box ? 'close' : event.target.closest('[data-act]')?.dataset.act;
    if (!act || busy) return;
    if (act === 'close') return closeEvidencePruner();
    if (act === 'all') {
      const selectAll = picked.size !== urls.length;
      box.querySelectorAll('input[data-i]').forEach(input => { input.checked = selectAll; if (selectAll) picked.add(Number(input.dataset.i)); else picked.delete(Number(input.dataset.i)); });
      return paint();
    }
    if (!picked.size) return;
    const button = box.querySelector('[data-act="delete"]');
    if (!armed) { armed = true; button.textContent = `Bấm lần nữa để xoá ${picked.size} ảnh`; return; }   // xác nhận 2 bước, không hoàn tác được
    busy = true; button.disabled = true; button.textContent = 'Đang xoá…';
    const ok = await deleteEvidenceImages(requestIndex, [...picked].map(i => urls[i]));
    busy = false;
    if (ok) closeEvidencePruner(); else paint();
  });
  // Esc chỉ đóng hộp này, không đóng luôn form hồ sơ phía sau.
  box.addEventListener('keydown', event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); if (!busy) closeEvidencePruner(); } });
  document.body.appendChild(box);
  box.querySelector('.ev-prune-x').focus();
}

function closeEvidencePruner() { document.getElementById('evidencePruner')?.remove(); }
