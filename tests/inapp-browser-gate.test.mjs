import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const src = fs.readFileSync(new URL('../js/core/inapp-browser-gate.js', import.meta.url), 'utf8');
const ZALO_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Zalo/23.1';
const ZALO_AND = 'Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36 ZaloTheme/light Zalo/23.1';
const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1';

function makeWin(ua, { search = '', skip = null, href = 'https://giam-dinh-xe-rose.vercel.app/?r=1#/home' } = {}) {
  const store = skip ? { 'tasco-inapp-gate-skip': skip } : {};
  const nodes = {}, appended = [], navigations = [];
  const mk = id => ({ id, style: {}, set onclick(f) { this._c = f; }, get onclick() { return this._c; }, setAttribute() {}, set innerHTML(h) { this._h = h; }, get innerHTML() { return this._h; }, remove() { this.removed = true; } });
  const win = {
    navigator: { userAgent: ua, clipboard: { writeText: async t => { win.copied = t; } } },
    location: { search, get href() { return href; }, set href(v) { navigations.push(v); } },
    sessionStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } },
    document: {
      body: { appendChild: e => appended.push(e) },
      createElement: () => {
        const el = mk('wrap'); const kids = {};
        ['inAppOpenBtn', 'inAppCopyBtn', 'inAppSkipBtn', 'inAppHint'].forEach(k => { kids['#' + k] = mk(k); });
        el.querySelector = sel => kids[sel];
        return el;
      },
      addEventListener() {}
    }, console, setTimeout: fn => { fn(); return 0; }
  };
  win.navigations = navigations; win.appended = appended;
  return win;
}
function load(win) {
  const ctx = vm.createContext({ globalThis: undefined, console, URL, encodeURIComponent });
  vm.runInContext(src.replace("typeof window !== 'undefined' ? window : globalThis", 'ctx'), Object.assign(ctx, { ctx }));
  return ctx.InAppBrowserGate;
}

test('nhận biết trình duyệt nhúng Zalo/Facebook/Messenger, không nhầm Safari/Chrome', () => {
  const G = load();
  assert.equal(G.detect(ZALO_IOS), true);
  assert.equal(G.detect(ZALO_AND), true);
  assert.equal(G.detect('Mozilla/5.0 (iPhone) [FBAN/FBIOS;FBAV/430.0]'), true);
  assert.equal(G.detect('Mozilla/5.0 (Linux; Android 13) [FB_IAB/Orca-Android;FBAV/430]'), true);
  assert.equal(G.detect(SAFARI), false);
  assert.equal(G.detect('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36'), false);
  assert.equal(G.platform(ZALO_IOS), 'ios');
  assert.equal(G.platform(ZALO_AND), 'android');
});

test('đường dẫn mở trình duyệt: intent:// cho Chrome Android, x-safari-https:// cho iPhone', () => {
  const G = load(), href = 'https://giam-dinh-xe-rose.vercel.app/?r=1#/home';
  const intent = G.intentUrl(href);
  assert.match(intent, /^intent:\/\/giam-dinh-xe-rose\.vercel\.app\/\?r=1#Intent;scheme=https;package=com\.android\.chrome;/);
  assert.match(intent, /S\.browser_fallback_url=https%3A%2F%2Fgiam-dinh-xe-rose\.vercel\.app/);
  assert.equal(G.safariUrl(href), 'x-safari-https://giam-dinh-xe-rose.vercel.app/?r=1#/home');
});

test('trong Zalo: hiện màn hình hướng dẫn; bấm Mở → điều hướng; Sao chép → clipboard; Tiếp tục → ẩn và nhớ trong phiên', async () => {
  const G = load(), win = makeWin(ZALO_IOS);
  const wrap = G.init(win);
  assert.ok(wrap && win.appended.length === 1);
  assert.match(wrap.innerHTML, /Mở bằng Safari/);
  assert.match(wrap.innerHTML, /Mở bằng trình duyệt/);
  wrap.querySelector('#inAppOpenBtn').onclick();
  assert.equal(win.navigations[0], 'x-safari-https://giam-dinh-xe-rose.vercel.app/?r=1#/home');
  wrap.querySelector('#inAppCopyBtn').onclick(); await Promise.resolve();
  assert.equal(win.copied, 'https://giam-dinh-xe-rose.vercel.app/?r=1#/home');
  wrap.querySelector('#inAppSkipBtn').onclick();
  assert.equal(wrap.removed, true);
  assert.equal(G.shouldShow(win), false);                // đã bỏ qua trong phiên
});

test('Android trong Zalo: tự thử mở Chrome đúng một lần mỗi phiên', () => {
  const G = load(), win = makeWin(ZALO_AND);
  G.init(win);
  assert.equal(win.navigations.length, 1);
  assert.match(win.navigations[0], /^intent:\/\//);
  G.init(win);                                            // tải lại trong cùng phiên: hiện bảng nhưng không tự điều hướng lần nữa
  assert.equal(win.navigations.length, 1);
});

test('Safari/Chrome thật hoặc có ?inapp=1: không hiện màn hình chặn', () => {
  const G = load();
  assert.equal(G.shouldShow(makeWin(SAFARI)), false);
  assert.equal(G.shouldShow(makeWin(ZALO_IOS, { search: '?inapp=1' })), false);
  assert.equal(G.init(makeWin(SAFARI)), null);
});
