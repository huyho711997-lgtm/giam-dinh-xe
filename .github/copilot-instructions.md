# GitHub Copilot & Codex Instructions — Giám định xe Tasco DLK

## Architecture
- Static web application running directly on GitHub Pages.
- Pure Vanilla JavaScript (ES6+), CSS, and HTML. No frontend build tools (no Vite, Webpack, React).
- All scripts are loaded via `<script>` tags in `index.html`.
- Backend uses Firebase Realtime Database and Cloudinary/Drive.

## Agent Worktree
- Branch: `agent/codex`
- Worktree folder: `../giam-dinh-xe-worktrees/codex`
- Local dev port: `4175` (`PORT=4175 node scripts/serve.mjs`)

## Quality & Testing Gates
- Must pass `node scripts/check.mjs`.
- Must pass `node --test tests/*.test.mjs`.
- Coordinate changes using `TASKS.md` to prevent merge conflicts with Antigravity, Claude, and DeepSeek.
