

    function removeVietnameseTones(str) {
      if (!str) return '';
      let result = str.toString().trim();
      result = result.toLowerCase();
      result = result.replace(/à|á|ạ|ả|ã|â|ầ|ấ|ậ|ẩ|ẫ|ă|ằ|ắ|ặ|ẳ|ẵ/g, 'a');
      result = result.replace(/è|é|ẹ|ẻ|ẽ|ê|ề|ế|ệ|ể|ễ/g, 'e');
      result = result.replace(/ì|í|ị|ỉ|ĩ/g, 'i');
      result = result.replace(/ò|ó|ọ|ỏ|õ|ô|ồ|ố|ộ|ổ|ỗ|ơ|ờ|ớ|ợ|ở|ỡ/g, 'o');
      result = result.replace(/ù|ú|ụ|ủ|ũ|ư|ừ|ứ|ự|ử|ữ/g, 'u');
      result = result.replace(/ỳ|ý|ỵ|ỷ|ỹ/g, 'y');
      result = result.replace(/đ/g, 'd');
      result = result.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      result = result.replace(/[^a-z0-9]/g, '_');
      result = result.replace(/_+/g, '_');
      result = result.replace(/^_+|_+$/g, '');
      return result || 'hang_muc';
    }


    function filterHangMucRows(searchTerm) {
      // Hỗ trợ cả bảng đơn (#hangMucEvidenceTable) lẫn nhiều nhóm (#hangMucEvidenceGroups).
      const host = document.getElementById('hangMucEvidenceGroups') || document.getElementById('hangMucEvidenceTable');
      if (!host) return;
      const term = (searchTerm || '').trim().toLowerCase();
      let visibleCount = 0;

      host.querySelectorAll('tbody tr').forEach(row => {
        if (row.id === 'noHangMucResultRow') { row.remove(); return; }
        const hangMucCell = row.querySelector('td[data-label="Hạng mục"]');
        if (!hangMucCell) return;
        const text = (hangMucCell.textContent || '').toLowerCase();
        const match = !term || text.includes(term);
        row.style.display = match ? '' : 'none';
        if (match) visibleCount++;
      });

      // Nhóm không còn dòng nào khớp: hiện thông báo ngay trong nhóm, đồng thời đánh dấu tab.
      const tabs = document.querySelectorAll('.rs-tab[data-tab]');
      host.querySelectorAll('.rs-group').forEach(group => {
        const rows = Array.from(group.querySelectorAll('tbody tr'));
        const hasVisible = rows.some(r => r.style.display !== 'none');
        const empty = group.querySelector('.rs-group-empty');
        if (empty) empty.hidden = !(term && rows.length && !hasVisible);
        const tab = Array.from(tabs).find(t => t.dataset.tab === group.dataset.pane);
        if (tab) tab.classList.toggle('is-muted', !!term && rows.length > 0 && !hasVisible);
      });
    }


    async function downloadCategoryImages(index) {
      const item = localActiveRequestedItems[index];
      if (!item) return;
      const urls = normalizeEvidenceImageUrls(item);
      if (!urls.length) {
        triggerToast('Hạng mục này chưa có ảnh để tải xuống!', 'warning');
        return;
      }
      
      const rawCategoryName = item.tenHangMuc || `hang_muc_${index+1}`;
      const safeCategoryName = removeVietnameseTones(rawCategoryName);
      const plateNo = removeVietnameseTones(localActiveCaseNode?.bienSo || 'ho_so');
      
      triggerToast(`Đang chuẩn bị tải xuống ${urls.length} ảnh...`, 'info');
      
      try {
        if (typeof JSZip !== 'undefined') {
          const zip = new JSZip();
          const promises = urls.map(async (url, i) => {
            const response = await fetch(url);
            const blob = await response.blob();
            let ext = 'jpg';
            const urlPath = url.split('?')[0];
            const match = urlPath.match(/\.(png|jpe?g|webp|heic|heif)$/i);
            if (match) {
              ext = match[1].toLowerCase();
            }
            const imageName = `${safeCategoryName}_${String(i+1).padStart(2, '0')}.${ext}`;
            zip.file(imageName, blob);
          });
          
          await Promise.all(promises);
          
          const content = await zip.generateAsync({ type: 'blob' });
          const blobUrl = URL.createObjectURL(content);
          
          const a = document.createElement('a');
          a.href = blobUrl;
          a.download = `${plateNo}_${safeCategoryName}.zip`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(blobUrl);
          triggerToast('Đã tải xuống file nén thành công!', 'success');
        } else {
          triggerToast('Không thể nén file, đang tải trực tiếp...', 'warning');
          for (let i = 0; i < urls.length; i++) {
            const url = urls[i];
            const response = await fetch(url);
            const blob = await response.blob();
            const blobUrl = URL.createObjectURL(blob);
            let ext = 'jpg';
            const urlPath = url.split('?')[0];
            const match = urlPath.match(/\.(png|jpe?g|webp|heic|heif)$/i);
            if (match) ext = match[1].toLowerCase();
            
            const a = document.createElement('a');
            a.href = blobUrl;
            a.download = `${safeCategoryName}_${String(i+1).padStart(2, '0')}.${ext}`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(blobUrl);
            await new Promise(resolve => setTimeout(resolve, 350));
          }
        }
      } catch (e) {
        console.error('Download failed:', e);
        triggerToast('Tải xuống thất bại, đang mở liên kết trực tiếp...', 'error');
        urls.forEach(url => window.open(url, '_blank'));
      }
    }


    // Cấu trúc ZIP: 3 thư mục lớn (theo nhóm của hồ sơ) → thư mục con theo từng hạng mục → ảnh.
    // Tiền tố số giữ đúng thứ tự Tổng thể → Giấy tờ → Ảnh tổn thất khi mở bằng File Explorer.
    // Tên thư mục giữ nguyên tiếng Việt có dấu (JSZip ghi UTF-8), chỉ loại ký tự Windows không cho phép.
    const ZIP_GROUP_FOLDERS = { overall: '01_Tổng thể', documents: '02_Giấy tờ', damages: '03_Ảnh tổn thất' };
    function toViFolderName(str) {
      return String(str == null ? '' : str)
        .normalize('NFC')                                   // gộp dấu rời (macOS/Zalo) về dạng dựng sẵn để không bị vỡ chữ
        .replace(/[\u0000-\u001f<>:"/\\|?*]/g, ' ')          // ký tự cấm trong tên file/thư mục trên Windows
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/[. ]+$/g, '')                             // Windows không cho tên kết thúc bằng dấu chấm/khoảng trắng
        .slice(0, 80)
        .trim();
    }
    function buildEvidenceZipPlan(items, groupOf, urlsOf, toAscii) {
      const used = {}, plan = [];
      (items || []).forEach((item, index) => {
        const urls = urlsOf(item);
        if (!urls.length) return;
        const groupKey = ZIP_GROUP_FOLDERS[groupOf(item)] ? groupOf(item) : 'damages';
        const groupFolder = ZIP_GROUP_FOLDERS[groupKey];
        const base = toAscii(item.tenHangMuc || '') || `Hạng mục ${index + 1}`;
        const taken = used[groupFolder] || (used[groupFolder] = {});
        const key = base.toLowerCase();                       // Windows không phân biệt hoa/thường
        taken[key] = (taken[key] || 0) + 1;
        const folder = taken[key] > 1 ? `${base}_${taken[key]}` : base;   // hai hạng mục trùng tên trong cùng nhóm không được đè ảnh của nhau
        urls.forEach((url, i) => plan.push({ url, path: `${groupFolder}/${folder}/${base}_${String(i + 1).padStart(2, '0')}`, group: groupKey }));
      });
      return plan;
    }

    async function downloadAllCategoriesZip() {
      if (!localActiveRequestedItems || !localActiveRequestedItems.length) {
        triggerToast('Không có hạng mục nào để tải!', 'warning');
        return;
      }
      
      let totalImagesCount = 0;
      localActiveRequestedItems.forEach(item => {
        totalImagesCount += normalizeEvidenceImageUrls(item).length;
      });
      
      if (totalImagesCount === 0) {
        triggerToast('Chưa có hạng mục nào được bổ sung hình ảnh!', 'warning');
        return;
      }
      
      triggerToast(`Đang chuẩn bị nén toàn bộ ${totalImagesCount} ảnh...`, 'info');
      
      try {
        if (typeof JSZip === 'undefined') {
          triggerToast('Thư viện nén chưa sẵn sàng, vui lòng thử lại sau!', 'warning');
          return;
        }
        
        const zip = new JSZip();
        const zipPlate = toViFolderName(localActiveCaseNode?.bienSo || 'Hồ sơ').replace(/\s+/g, '') || 'Hồ sơ';
        const fetchPromises = [];
        
        const plan = buildEvidenceZipPlan(
          localActiveRequestedItems,
          item => getCategoryGroupInfo(item.tenHangMuc, !!item.taoBoiGara, item).key,
          normalizeEvidenceImageUrls,
          toViFolderName
        );
        plan.forEach(entry => {
          fetchPromises.push((async () => {
            try {
              const response = await fetch(entry.url);
              const blob = await response.blob();
              const match = entry.url.split('?')[0].match(/\.(png|jpe?g|webp|heic|heif)$/i);
              zip.file(`${entry.path}.${match ? match[1].toLowerCase() : 'jpg'}`, blob);
            } catch (err) {
              console.error(`Failed to download ${entry.url}:`, err);
            }
          })());
        });

        await Promise.all(fetchPromises);
        
        const content = await zip.generateAsync({ type: 'blob' });
        const blobUrl = URL.createObjectURL(content);
        
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = `${zipPlate}_Tất cả ảnh minh chứng.zip`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(blobUrl);
        triggerToast('Tải xuống toàn bộ ảnh thành công!', 'success');
      } catch (e) {
        console.error('Download all zip failed:', e);
        triggerToast('Tải xuống toàn bộ ảnh thất bại!', 'error');
      }
    }
