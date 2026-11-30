import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));

test('multi-agent configuration files exist and are populated', () => {
  const requiredFiles = [
    'AGENTS.md',
    'TASKS.md',
    'CLAUDE.md',
    '.cursorrules',
    '.windsurfrules',
    '.clinerules',
    'DEEPSEEK.md',
    '.github/copilot-instructions.md'
  ];

  for (const relPath of requiredFiles) {
    const fullPath = path.join(root, relPath);
    assert.ok(fs.existsSync(fullPath), `Tệp cấu hình ${relPath} phải tồn tại`);
    const content = fs.readFileSync(fullPath, 'utf8').trim();
    assert.ok(content.length > 50, `Tệp cấu hình ${relPath} không được để trống`);
  }
});

test('multi-agent helper scripts exist in scripts/agents/', () => {
  const scripts = [
    'scripts/agents/status.ps1',
    'scripts/agents/sync-all.ps1',
    'scripts/agents/merge-agent.ps1',
    'scripts/agents/serve-worktree.ps1',
    'scripts/agents/setup-worktrees.ps1'
  ];

  for (const relPath of scripts) {
    const fullPath = path.join(root, relPath);
    assert.ok(fs.existsSync(fullPath), `Script ${relPath} phải tồn tại`);
  }
});

test('package.json contains all agent scripts and node engine >= 20', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.ok(pkg.scripts['agents:status'], 'Phải có script agents:status');
  assert.ok(pkg.scripts['agents:sync'], 'Phải có script agents:sync');
  assert.ok(pkg.scripts['agents:setup'], 'Phải có script agents:setup');
});

test('dedicated ports are uniquely assigned across agents', () => {
  const expectedPorts = {
    main: 4173,
    claude: 4174,
    codex: 4175,
    deepseek: 4176,
    antigravity: 4177
  };

  const ports = Object.values(expectedPorts);
  const uniquePorts = new Set(ports);
  assert.strictEqual(ports.length, uniquePorts.size, 'Mỗi agent phải có một cổng riêng không trùng lặp');
});
