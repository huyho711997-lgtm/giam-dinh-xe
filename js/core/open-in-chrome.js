// Link chia sẻ hồ sơ + gợi ý mở bằng Chrome. Khi link được mở trong trình duyệt nhúng của Zalo/Facebook/MoMo…,
// camera, định vị và tải ảnh thường chạy kém; banner này đưa người dùng sang Chrome (Android: intent, iOS: googlechromes://).
(function () {
  const IN_APP = /Zalo|FBAN|FBAV|FB_IAB|FBIOS|Instagram|Messenger|Line\/|MoMo|Viber|TikTok|musical_ly|; wv\)/i;
  const clean = value => String(value || '').replace(/[\s.\-]/g, '').toUpperCase();
  // "Link giám định tổn thất <BKS>:" + dòng link, dán thẳng vào Zalo.
  function shareText(kind, plate, url) {
    const bks = clean(plate), title = kind === 'result' ? 'Link kết quả giám định tổn thất' : 'Link giám định tổn thất';
    return title + (bks ? ' ' + bks : '') + ':\n' + url;
  }
  const isInApp = ua => IN_APP.test(String(ua || '')) && !/CriOS/i.test(String(ua || ''));
  function chromeUrl(url, ua) {
    const match = /^https?:\/\/([^#]+)/i.exec(String(url || ''));
    if (!match) return '';
    if (/iPhone|iPad|iPod/i.test(ua || '')) return (/^https:/i.test(url) ? 'googlechromes://' : 'googlechrome://') + match[1];
    if (/Android/i.test(ua || '')) return 'intent://' + match[1] + '#Intent;scheme=' + (/^https:/i.test(url) ? 'https' : 'http') + ';package=com.android.chrome;S.browser_fallback_url=' + encodeURIComponent(url) + ';end';
    return '';
  }
  function showBanner() {
    if (typeof document === 'undefined' || document.getElementById('openInChromeBanner')) return;
    const ua = navigator.userAgent || '', target = chromeUrl(location.href, ua);
    if (!target || sessionStorage.getItem('tasco-chrome-banner-off') === '1') return;
    const bar = document.createElement('div');
    bar.id = 'openInChromeBanner';
    bar.setAttribute('role', 'region');
    bar.style.cssText = 'position:fixed;left:8px;right:8px;bottom:8px;z-index:100001;display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:14px;background:#233269;color:#fff;font:600 13px/1.35 system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.35)';
    bar.innerHTML = '<span style="flex:1;min-width:0">Mở bằng Chrome để chụp ảnh và định vị ổn định hơn.</span>'
      + '<button type="button" data-go style="flex:none;padding:8px 12px;border:0;border-radius:10px;background:#6CC7C7;color:#10204a;font:800 13px system-ui,sans-serif">Mở Chrome</button>'
      + '<button type="button" data-x aria-label="Đóng" style="flex:none;border:0;background:none;color:#fff;font:700 20px/1 system-ui,sans-serif;padding:0 4px">×</button>';
    bar.querySelector('[data-x]').onclick = () => { try { sessionStorage.setItem('tasco-chrome-banner-off', '1'); } catch (_) { /* bỏ qua */ } bar.remove(); };
    bar.querySelector('[data-go]').onclick = () => {
      const hidden = () => document.visibilityState === 'hidden';
      location.href = target;
      setTimeout(() => { // Không mở được Chrome (bị chặn / chưa cài): sao chép link để dán vào Chrome.
        if (hidden()) return;
        if (typeof executeTextCopyToClipboardRawString === 'function') executeTextCopyToClipboardRawString(location.href, 'Chưa mở được Chrome. Đã sao chép liên kết, hãy dán vào Chrome.');
      }, 1500);
    };
    document.body.appendChild(bar);
  }
  function init() { try { if (isInApp(navigator.userAgent)) showBanner(); } catch (_) { /* bỏ qua */ } }
  if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init(); }
  window.TascoChrome = {shareText, isInApp, chromeUrl, clean};
})();
