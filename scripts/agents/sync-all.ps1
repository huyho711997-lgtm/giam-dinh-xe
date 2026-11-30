# scripts/agents/sync-all.ps1
# Đồng bộ mã nguồn từ origin/main -> main -> 4 worktree (antigravity, claude, codex, deepseek)

param(
    [switch]$SkipFetch = $false
)

$ErrorActionPreference = "Stop"
$rootDir = (Get-Item $PSScriptRoot).Parent.Parent.FullName
$worktreesDir = Join-Path (Split-Path $rootDir -Parent) "giam-dinh-xe-worktrees"

Write-Host ">>> BẮT ĐẦU ĐỒNG BỘ 4 AGENT TỪ ORIGIN/MAIN <<<" -ForegroundColor Cyan

# 1. Update Main
Set-Location $rootDir
if (-not $SkipFetch) {
    Write-Host "[1/5] Fetching remote origin..." -ForegroundColor Yellow
    git fetch origin
}

$mainStatus = (git status -s)
if ($mainStatus) {
    Write-Host "[!] Cảnh báo: Repository chính còn thay đổi chưa commit:`n$mainStatus" -ForegroundColor Yellow
    Write-Host "Vui lòng commit hoặc stash trước khi đồng bộ main." -ForegroundColor Yellow
} else {
    Write-Host "[1/5] Fast-forwarding main -> origin/main..." -ForegroundColor Green
    try {
        git merge --ff-only origin/main
    } catch {
        Write-Host "Không thể fast-forward main. Hãy kiểm tra git merge thủ công." -ForegroundColor Red
    }
}

# 2. Update each agent worktree
$agents = @("antigravity", "claude", "codex", "deepseek")
$step = 2

foreach ($agentName in $agents) {
    $wtPath = Join-Path $worktreesDir $agentName
    Write-Host "[$step/5] Đồng bộ agent: $agentName ($wtPath)..." -ForegroundColor Yellow
    $step++

    if (-not (Test-Path $wtPath)) {
        Write-Host "  [Bỏ qua] Chưa có thư mục worktree $wtPath" -ForegroundColor DarkGray
        continue
    }

    Set-Location $wtPath
    $dirtyTracked = (git status --porcelain | Where-Object { $_ -notmatch '^\?\?' })
    if ($dirtyTracked) {
        Write-Host "  [!] Agent $agentName có file đã sửa chưa commit. Bỏ qua rebase tự động để tránh mất code:" -ForegroundColor Yellow
        $dirtyTracked | ForEach-Object { Write-Host "      $_" -ForegroundColor Yellow }
        continue
    }

    $curBranch = (git branch --show-current).Trim()
    $ahead = [int](git rev-list --count "main..$curBranch").Trim()
    $behind = [int](git rev-list --count "$curBranch..main").Trim()

    if ($behind -eq 0 -and $ahead -eq 0) {
        Write-Host "  Đã khớp 100% với main." -ForegroundColor DarkGreen
    } elseif ($ahead -eq 0) {
        Write-Host "  Fast-forwarding $curBranch lên main (chậm hơn $behind commit)..." -ForegroundColor Green
        git merge --ff-only main
    } else {
        Write-Host "  Rebasing $curBranch lên main (agent đang đi trước $ahead commit, chậm $behind commit)..." -ForegroundColor Cyan
        git rebase main
    }
}

Set-Location $rootDir
Write-Host "`n>>> ĐỒNG BỘ HOÀN TẤT! KIỂM TRA LẠI TỔNG THỂ: <<<" -ForegroundColor Cyan
powershell -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "status.ps1")
