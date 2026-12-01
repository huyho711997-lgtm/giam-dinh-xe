

    function triggerToast(message, type = 'success') {
      const container = document.getElementById('toastContainer');
      if (!container) return;
      const toast = document.createElement('div');
      toast.className = `toast ${type}`;
      toast.setAttribute('role', 'status');
      toast.textContent = String(message || 'Đã hoàn tất thao tác.');
      container.appendChild(toast);
      // Container là popover (lớp trên cùng của trình duyệt) để toast không bị ::backdrop của <dialog>.showModal() che.
      // Ẩn rồi hiện lại để nó luôn nằm trên dialog mở sau cùng.
      try { if (container.showPopover) { if (container.matches(':popover-open')) container.hidePopover(); container.showPopover(); } } catch (_) { /* trình duyệt cũ: dùng z-index như trước */ }
      window.setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(-10px)';
        window.setTimeout(() => toast.remove(), 260);
      }, 3800);
    }


    function showConfirmModal(title, message, confirmText = 'Xác nhận', cancelText = 'Hủy', rich = null) {
      return new Promise((resolve) => {
        const overlay = document.getElementById('modalOverlay');
        const titleNode = document.getElementById('modalTitle');
        const messageNode = document.getElementById('modalMsg');
        const cancelButton = document.getElementById('modalCancel');
        const confirmButton = document.getElementById('modalConfirm');
        if (!overlay || !cancelButton || !confirmButton) {
          resolve(window.confirm(message));
          return;
        }
        titleNode.textContent = title || 'Xác nhận thao tác';
        messageNode.textContent = message || 'Bạn có chắc chắn muốn tiếp tục?';
        // Chế độ rich (tuỳ chọn): biểu tượng, bảng thông tin và lưu ý — chỉ áp dụng cho lần mở này.
        const modalBox = overlay.querySelector('.p-modal');
        const richNodes = [];
        if (rich && modalBox) {
          const esc = typeof escapeHtmlOutput === 'function' ? escapeHtmlOutput : (v => String(v));
          modalBox.classList.add('p-modal--rich');
          const icon = document.createElement('div');
          icon.className = 'p-modal-icon'; icon.setAttribute('aria-hidden', 'true');
          icon.innerHTML = rich.iconSvg || '';
          titleNode.before(icon); richNodes.push(icon);
          if (Array.isArray(rich.details) && rich.details.length) {
            const dl = document.createElement('dl');
            dl.className = 'p-modal-facts';
            dl.innerHTML = rich.details.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('');
            messageNode.after(dl); richNodes.push(dl);
          }
          if (rich.note) {
            const note = document.createElement('p');
            note.className = 'p-modal-note'; note.textContent = rich.note;
            (richNodes[richNodes.length - 1] || messageNode).after(note); richNodes.push(note);
          }
        }
        
        const originalConfirmText = confirmButton.textContent;
        const originalCancelText = cancelButton.textContent;
        const originalConfirmBg = confirmButton.style.background;
        const originalConfirmColor = confirmButton.style.color;
        const originalConfirmBorder = confirmButton.style.border;

        confirmButton.textContent = confirmText;
        cancelButton.textContent = cancelText;

        if (String(confirmText).toLowerCase().includes('xóa') || String(title).toLowerCase().includes('xóa')) {
          confirmButton.style.background = 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)';
          confirmButton.style.color = '#ffffff';
          confirmButton.style.border = 'none';
        }

        overlay.style.zIndex = '999999';
        overlay.style.display = 'grid';
        document.body.style.overflow = 'hidden';
        const finish = (result) => {
          overlay.style.display = 'none';
          overlay.style.zIndex = '';
          document.body.style.overflow = '';
          if (modalBox) modalBox.classList.remove('p-modal--rich');
          richNodes.forEach(node => node.remove());
          confirmButton.textContent = originalConfirmText;
          cancelButton.textContent = originalCancelText;
          confirmButton.style.background = originalConfirmBg;
          confirmButton.style.color = originalConfirmColor;
          confirmButton.style.border = originalConfirmBorder;
          cancelButton.removeEventListener('click', onCancel);
          confirmButton.removeEventListener('click', onConfirm);
          overlay.removeEventListener('click', onBackdrop);
          document.removeEventListener('keydown', onKeydown);
          resolve(result);
        };
        const onCancel = () => finish(false);
        const onConfirm = () => finish(true);
        const onBackdrop = (event) => { if (event.target === overlay) finish(false); };
        const onKeydown = (event) => { if (event.key === 'Escape') finish(false); };
        cancelButton.addEventListener('click', onCancel);
        confirmButton.addEventListener('click', onConfirm);
        overlay.addEventListener('click', onBackdrop);
        document.addEventListener('keydown', onKeydown);
        confirmButton.focus();
      });
    }


    /****************************************************
     * GENERIC INFRASTRUCTURE HELPERS UTILS
     ****************************************************/
    function renderLoadingLayoutIndicator(friendlyMessage) {
      const existing = rootContainer.querySelector('.app-loading');
      if (existing) { existing.querySelector('.app-loading-message').textContent = friendlyMessage; return; }
      rootContainer.innerHTML = `<div class="app-loading" role="status" aria-live="polite"><div class="app-loading-card"><span class="app-loading-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-5"/></svg></span><span class="app-loading-eyebrow">TASCO DLK · XE CƠ GIỚI</span><h1>Đang tải dữ liệu</h1><p class="app-loading-message">${escapeHtmlOutput(friendlyMessage)}</p><div class="app-loading-progress" aria-hidden="true"><span></span></div></div></div>`;
    }


    function renderErrorLayoutState(errorMessage) {
      rootContainer.innerHTML = `<div class="p-card state-card"><div class="state-icon" style="color:var(--danger)">${SVGS.TRASH}</div><h2 style="font-size:20px">Không thể mở tài nguyên</h2><p style="margin:9px 0 22px;color:var(--text-muted);font-size:12px;line-height:1.7">${escapeHtmlOutput(errorMessage)}</p><button class="btn-premium" onclick="window.location.reload()">Tải lại trang</button></div>`;
    }


    function renderFatalConfigurationFailure() {
      rootContainer.innerHTML = `
        <div class="p-card" style="border-top:4px solid var(--danger); margin-top:40px; padding: 24px;">
          <h2 style="color:var(--danger); font-size:18px;">Lỗi xác thực cấu hình lõi phân quyền</h2>
          <p style="margin-top:10px; font-size:13px; color:var(--text-muted); line-height:1.6;">
            Cấu hình khóa ứng dụng trong đối tượng cấu trúc <strong>CONFIG.FIREBASE</strong> hoặc khóa công khai tài khoản <strong>CLOUDINARY</strong> chứa chuỗi ký tự tạm rỗng hoặc "PASTE_". Vui lòng kiểm tra lại file index.html.
          </p>
        </div>
      `;
    }


    function toggleButtonUIPendingState(buttonDomNode, isBusyState, overlayTextValue) {
      if (!buttonDomNode) return;
      if (isBusyState) {
        buttonDomNode.setAttribute('data-preserved-text', buttonDomNode.textContent);
        buttonDomNode.textContent = overlayTextValue;
        buttonDomNode.disabled = true;
      } else {
        buttonDomNode.textContent = buttonDomNode.getAttribute('data-preserved-text') || overlayTextValue;
        buttonDomNode.disabled = false;
      }
    }


    function executeTextCopyToClipboardRawString(textStringPayload, customMessage) {
      const msg = customMessage || 'Đã sao chép vào bộ nhớ tạm.';
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(textStringPayload)
          .then(() => triggerToast(msg))
          .catch(() => fallbackExecutionTextCopyLegacy(textStringPayload, msg));
      } else {
        fallbackExecutionTextCopyLegacy(textStringPayload, msg);
      }
    }


    function fallbackExecutionTextCopyLegacy(fallbackText, customMessage) {
      const msg = customMessage || 'Đã sao chép vào bộ nhớ tạm.';
      const transientTextarea = document.createElement('textarea');
      transientTextarea.value = fallbackText; transientTextarea.style.position = 'fixed'; transientTextarea.style.left = '-9999px';
      document.body.appendChild(transientTextarea); transientTextarea.focus(); transientTextarea.select();
      try { document.execCommand('copy'); triggerToast(msg); } catch (err) { triggerToast('Lỗi trích xuất bộ nhớ.', 'error'); }
      document.body.removeChild(transientTextarea);
    }


    function copyHsbtToClipboard(btn, text, event) {
      if (event) {
        event.stopPropagation();
        event.preventDefault();
      }
      if (!text || text === '—' || text === '-') return;
      executeTextCopyToClipboardRawString(text, `Đã sao chép số HSBT: ${text}`);
      if (btn) {
        const originalHtml = btn.innerHTML;
        const prevBg = btn.style.background;
        const prevColor = btn.style.color;
        btn.innerHTML = `<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="#10b981" stroke-width="2.8"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
        btn.style.background = 'rgba(16, 185, 129, 0.15)';
        btn.style.color = '#10b981';
        setTimeout(() => {
          btn.innerHTML = originalHtml;
          btn.style.background = prevBg;
          btn.style.color = prevColor;
        }, 1500);
      }
    }
