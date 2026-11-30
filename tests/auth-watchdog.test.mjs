import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('application routes after a timeout when Firebase Auth never responds', () => {
  const src = readFileSync(new URL('../js/core/application.js', import.meta.url), 'utf8');
  assert.match(src, /authStateResolved/);
  assert.match(src, /setTimeout\([\s\S]{0,300}evaluateViewRoutingState\(firebase\.auth\(\)\.currentUser/);
  assert.match(src, /onAuthStateChanged\(async \(userInstance\) => \{\s*authStateResolved = true;/);
});
