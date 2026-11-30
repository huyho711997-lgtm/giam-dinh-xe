# scripts/agents/setup-worktrees.ps1
# Tạo hoặc sửa chữa 4 Git Worktrees cho 4 agent: antigravity, claude, codex, deepseek

$ErrorActionPreference = "Stop"
$rootDir = (Get-Item $PSScriptRoot).Parent.Parent.FullName
$worktreesDir = Join-Path (Split-Path $rootDir -Parent) "giam-dinh-xe-worktrees"

Write-Host "=================================================================" -ForegroundColor Cyan
Write-Host ">>> THIẾT LẬP HỆ THỐNG 4 GIT WORKTREES CHO MULTI-AGENT <<<" -ForegroundColor Cyan
Write-Host "=================================================================" -ForegroundColor Cyan

if (-not (Test-Path $worktreesDir)) {
    Write-Host "Tạo thư mục worktrees: $worktreesDir" -ForegroundColor Yellow
    New-Item -ItemType Directory -Path $worktreesDir -Force | Out-Null
}

Set-Location $rootDir
$agents = @("antigravity", "claude", "codex", "deepseek")

foreach ($agent in $agents) {
    $wtPath = Join-Path $worktreesDir $agent
    $branchName = "agent/$agent"

    Write-Host "`nĐang kiểm tra agent: $agent (nhánh $branchName)..." -ForegroundColor Yellow

    # Kiểm tra nhánh đã tồn tại chưa
    $branchExists = (git branch --list $branchName).Trim()
    if (-not $branchExists) {
        Write-Host "  Tạo nhánh $branchName từ main..." -ForegroundColor Green
        git branch $branchName main
    }

    if (-not (Test-Path $wtPath)) {
        Write-Host "  Thêm git worktree tại $wtPath..." -ForegroundColor Green
        git worktree add $wtPath $branchName
    } else {
        Write-Host "  Thư mục worktree $wtPath đã sẵn sàng." -ForegroundColor DarkGreen
    }
}

Write-Host "`n>>> HOÀN TẤT THIẾT LẬP WORKTREES! <<<" -ForegroundColor Cyan
git worktree list
