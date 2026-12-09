/* Chặn trình duyệt nhúng (Zalo, Facebook, Messenger, Instagram...): các trình duyệt này không cho lưu ảnh hàng loạt vào Thư viện,
 * hay lỗi camera/tải tệp. Khi phát hiện, hiện trang hướng dẫn "Mở bằng trình duyệt" (Safari/Chrome) thay cho app.
 * - Android: tự thử mở Chrome bằng intent:// một lần mỗi phiên.
 * - iPhone: web không ép mở Safari được; thử x-safari-https:// (một số app chấp nhận) + hướng dẫn "⋯ → Mở bằng trình duyệt" + sao chép liên kết.
 * - "Tiếp tục ở đây" bỏ qua màn hình này (nhớ trong phiên); thêm ?inapp=1 vào link để bỏ qua. Script cổ điển, nạp đầu tiên. */
(function (root) {
  const IN_APP = /Zalo|FBAN|FBAV|FB_IAB|FBIOS|Messenger|Instagram|Line\/|MicroMessenger|KAKAOTALK|Snapchat|TikTok|musical_ly/i;
  const SKIP_KEY = 'tasco-inapp-gate-skip', TRIED_KEY = 'tasco-inapp-intent-tried';

  function detect(ua) { return IN_APP.test(String(ua || '')); }
  function platform(ua) { ua = String(ua || ''); return /Android/i.test(ua) ? 'android' : /iPhone|iPad|iPod/i.test(ua) ? 'ios' : 'other'; }
  function stripInappFlag(href) { return String(href).replace(/([?&])inapp=1(&|$)/, (m, a, b) => (b ? a : '')).replace(/[?&]$/, ''); }
  // intent://host/path?query#hash  →  Chrome trên Android
  function intentUrl(href) {
    const u = new URL(href);
    return 'intent://' + u.host + u.pathname + u.search + '#Intent;scheme=' + u.protocol.replace(':', '') + ';package=com.android.chrome;S.browser_fallback_url=' + encodeURIComponent(href) + ';end';
  }
  function safariUrl(href) { return String(href).replace(/^https:/i, 'x-safari-https:').replace(/^http:/i, 'x-safari-http:'); }

  function skipped(win) {
    try { if (/[?&]inapp=1(&|$)/.test(win.location.search)) return true; } catch (_) { /* bỏ qua */ }
    try { return win.sessionStorage.getItem(SKIP_KEY) === '1'; } catch (_) { return false; }
  }
  function shouldShow(win) { return !!win && detect(win.navigator && win.navigator.userAgent) && !skipped(win); }

  function render(win) {
    const doc = win.document, ua = win.navigator.userAgent, plat = platform(ua), href = win.location.href;
    const wrap = doc.createElement('div');
    wrap.id = 'inAppBrowserGate';
    wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true');
    wrap.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:20px;background:#0f1730;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#fff;';
    const step = plat === 'ios'
      ? 'Bấm biểu tượng <b>⋯</b> (hoặc <b>chia sẻ</b>) ở góc màn hình → chọn <b>"Mở bằng trình duyệt"</b> / <b>"Mở trong Safari"</b>.'
      : 'Bấm biểu tượng <b>⋯</b> ở góc trên → chọn <b>"Mở bằng trình duyệt"</b> / <b>"Mở bằng Chrome"</b>.';
    const open = plat === 'android' ? 'Mở bằng Chrome' : plat === 'ios' ? 'Mở bằng Safari' : 'Mở bằng trình duyệt';
    wrap.innerHTML = '<div style="width:100%;max-width:400px;text-align:center;">' +
      '<div style="font-size:12px;font-weight:800;letter-spacing:.08em;color:#6cc7c7;">TASCO DLK</div>' +
      '<h1 style="margin:10px 0 8px;font-size:21px;line-height:1.3;">Hãy mở bằng trình duyệt</h1>' +
      '<p style="margin:0 0 18px;font-size:14px;line-height:1.55;color:#c9d2ee;">Trình duyệt trong Zalo/Facebook không cho chụp và <b>lưu ảnh vào Thư viện</b> đầy đủ. Mở bằng ' + (plat === 'android' ? 'Chrome' : 'Safari') + ' để dùng ổn định.</p>' +
      '<button type="button" id="inAppOpenBtn" style="width:100%;min-height:50px;border:0;border-radius:14px;background:#6cc7c7;color:#0f1730;font:800 15px inherit;cursor:pointer;">' + open + '</button>' +
      '<button type="button" id="inAppCopyBtn" style="width:100%;min-height:48px;margin-top:10px;border:1.5px solid #3a4a7d;border-radius:14px;background:transparent;color:#fff;font:700 14px inherit;cursor:pointer;">Sao chép liên kết</button>' +
      '<p id="inAppHint" style="margin:16px 0 0;font-size:13px;line-height:1.55;color:#c9d2ee;">' + step + '</p>' +
      '<button type="button" id="inAppSkipBtn" style="margin-top:18px;border:0;background:transparent;color:#8d9ac4;font:600 12.5px inherit;text-decoration:underline;cursor:pointer;">Tiếp tục ở đây</button></div>';
    (doc.body || doc.documentElement).appendChild(wrap);

    const hint = wrap.querySelector('#inAppHint');
    wrap.querySelector('#inAppOpenBtn').onclick = function () {
      try { win.location.href = plat === 'android' ? intentUrl(href) : safariUrl(href); } catch (_) { /* bỏ qua */ }
      win.setTimeout(function () { hint.style.color = '#ffd77a'; hint.innerHTML = 'Nếu chưa tự mở: ' + step; }, 900);
    };
    wrap.querySelector('#inAppCopyBtn').onclick = function () {
      const done = function () { hint.style.color = '#8be0a8'; hint.textContent = 'Đã sao chép liên kết. Mở Safari/Chrome rồi dán vào ô địa chỉ.'; };
      const fail = function () { hint.style.color = '#ffd77a'; hint.innerHTML = 'Không sao chép được. ' + step; };
      try { win.navigator.clipboard.writeText(href).then(done, fail); } catch (_) { fail(); }
    };
    wrap.querySelector('#inAppSkipBtn').onclick = function () {
      try { win.sessionStorage.setItem(SKIP_KEY, '1'); } catch (_) { /* bỏ qua */ }
      wrap.remove();
    };
    // Android: thử mở Chrome tự động đúng một lần mỗi phiên
    if (plat === 'android') {
      let tried = false; try { tried = win.sessionStorage.getItem(TRIED_KEY) === '1'; win.sessionStorage.setItem(TRIED_KEY, '1'); } catch (_) { /* bỏ qua */ }
      if (!tried) win.setTimeout(function () { try { win.location.href = intentUrl(href); } catch (_) { /* bỏ qua */ } }, 300);
    }
    return wrap;
  }

  function init(win) {
    if (!shouldShow(win)) return null;
    const run = function () { try { return render(win); } catch (e) { console.warn('Không hiện được màn hình mở bằng trình duyệt:', e); return null; } };
    if (win.document.body) return run();
    win.document.addEventListener('DOMContentLoaded', run);
    return null;
  }

  root.InAppBrowserGate = { detect, platform, intentUrl, safariUrl, shouldShow, render, init, stripInappFlag };
  if (typeof window !== 'undefined' && root === window) init(window);
})(typeof window !== 'undefined' ? window : globalThis);
