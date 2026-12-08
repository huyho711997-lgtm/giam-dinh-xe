/* Gộp tên GĐV viết lệch về một tên chuẩn ("Nguyễn Quang Huy" và "Nguyễn Quang Huy_DL" là một người).
 * Phần mềm mới ghi tên không có hậu tố _DL nên báo cáo từng bỏ sót hồ sơ của GĐV này.
 * Dùng cho: dữ liệu hồ sơ vừa tải (bộ nhớ trong, không ghi lại Firebase) và khi nhập Excel. */
window.GdvAlias = (() => {
  const CANON = ['Hồ Quang Huy', 'Huỳnh Văn Phúc', 'Nguyễn Quang Huy_DL'];
  const FIELDS = ['gdvTiepNhan', 'canBoXuLy', 'gdvHo', 'canBoBoiThuong'];
  const key = value => String(value || '').normalize('NFC').replace(/_(DL|HO|GDV)\s*$/i, '').replace(/\s+/g, ' ').trim().toLowerCase();
  const byKey = new Map(CANON.map(name => [key(name), name]));
  function canon(name) {
    if (typeof name !== 'string') return name;
    const trimmed = name.trim();
    return byKey.get(key(trimmed)) || name;
  }
  // Sửa tại chỗ: trả về số hồ sơ bị đổi tên.
  function normalizeClaims(claims) {
    let changed = 0;
    for (const claim of Object.values(claims || {})) {
      if (!claim || typeof claim !== 'object') continue;
      let touched = false;
      for (const field of FIELDS) {
        const value = claim[field];
        if (typeof value !== 'string') continue;
        const next = canon(value);
        if (next !== value) { claim[field] = next; touched = true; }
      }
      if (touched) changed++;
    }
    return changed;
  }
  return {canon, normalizeClaims, CANON};
})();
