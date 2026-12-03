import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function load() {
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync('js/core/open-in-chrome.js', 'utf8'), ctx);
  return ctx.window.TascoChrome;
}

test('nội dung chia sẻ: Link giám định tổn thất + BKS xe', () => {
  const t = load();
  assert.equal(t.shareText('garage', '49A-490.13', 'https://x.app/?idCa=C1'), 'Link giám định tổn thất 49A49013:\nhttps://x.app/?idCa=C1');
  assert.equal(t.shareText('result', '49a 49013', 'https://x.app/?idCa=C1&view=result'), 'Link kết quả giám định tổn thất 49A49013:\nhttps://x.app/?idCa=C1&view=result');
  assert.equal(t.shareText('garage', '', 'https://x.app/'), 'Link giám định tổn thất:\nhttps://x.app/');
});

test('nhận diện trình duyệt nhúng và tạo link mở Chrome', () => {
  const t = load();
  const zaloIos = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Zalo iPhone';
  const zaloAndroid = 'Mozilla/5.0 (Linux; Android 14; Pixel; wv) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36 Zalo';
  const chromeIos = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 CriOS/120.0 Mobile/15E148 Safari/604.1';
  const chromeAndroid = 'Mozilla/5.0 (Linux; Android 14; Pixel) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36';
  assert.equal(t.isInApp(zaloIos), true);
  assert.equal(t.isInApp(zaloAndroid), true);
  assert.equal(t.isInApp(chromeIos), false);
  assert.equal(t.isInApp(chromeAndroid), false);
  assert.equal(t.chromeUrl('https://a.app/p/?idCa=1', zaloIos), 'googlechromes://a.app/p/?idCa=1');
  const intent = t.chromeUrl('https://a.app/p/?idCa=1#x', zaloAndroid);
  assert.ok(intent.startsWith('intent://a.app/p/?idCa=1#Intent;scheme=https;package=com.android.chrome;'));
  assert.equal(t.chromeUrl('https://a.app/', 'Mozilla/5.0 (Windows NT 10.0)'), '');
});
