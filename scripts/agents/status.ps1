# scripts/agents/status.ps1
# Báo cáo trạng thái đa agent (Main + 4 Worktrees: antigravity, claude, codex, deepseek)

$ErrorActionPreference = "Stop"
$rootDir = (Get-Item $PSScriptRoot).Parent.Parent.FullName
$worktreesDir = Join-Path (Split-Path $rootDir -Parent) "giam-dinh-xe-worktrees"

Write-Host "=================================================================" -ForegroundColor Cyan
Write-Host "       TÌNH TRẠNG 4 AGENT COLLABORATION (GIAM-DINH-XE)           " -ForegroundColor Cyan
Write-Host "=================================================================" -ForegroundColor Cyan
Write-Host "Repository chính: $rootDir" -ForegroundColor DarkGray
Write-Host "Worktrees:        $worktreesDir`n" -ForegroundColor DarkGray

# 1. Main branch status
Set-Location $rootDir
$mainBranch = (git branch --show-current).Trim()
$mainCommit = (git rev-parse --short HEAD).Trim()
$mainMsg = (git log -1 --format="%s").Trim()
$mainStatus = (git status -s)

Write-Host "[MAIN REPO] branch: $mainBranch ($mainCommit)" -ForegroundColor Green
Write-Host "  Commit: $mainMsg" -ForegroundColor Gray
if ($mainStatus) {
    Write-Host "  Uncommitted changes:" -ForegroundColor Yellow
    $mainStatus | ForEach-Object { Write-Host "    $_" -ForegroundColor Yellow }
} else {
    Write-Host "  Trạng thái: Sạch (clean)" -ForegroundColor DarkGreen
}
Write-Host ""

# 2. Check each agent worktree
$agents = @(
    @{ Name = "antigravity"; Port = 4177; Branch = "agent/antigravity" },
    @{ Name = "claude";      Port = 4174; Branch = "agent/claude" },
    @{ Name = "codex";       Port = 4175; Branch = "agent/codex" },
    @{ Name = "deepseek";    Port = 4176; Branch = "agent/deepseek" }
)

foreach ($agent in $agents) {
    $wtPath = Join-Path $worktreesDir $agent.Name
    Write-Host "[$($agent.Name.ToUpper())] Port: $($agent.Port) | Nhánh: $($agent.Branch)" -ForegroundColor Cyan
    if (-not (Test-Path $wtPath)) {
        Write-Host "  [!] Thư mục worktree chưa tồn tại: $wtPath" -ForegroundColor Red
        Write-Host "  Chạy: powershell -File scripts/agents/setup-worktrees.ps1 để khởi tạo." -ForegroundColor Yellow
        Write-Host ""
        continue
    }

    Set-Location $wtPath
    $curBranch = (git branch --show-current).Trim()
    $curCommit = (git rev-parse --short HEAD).Trim()
    $curMsg = (git log -1 --format="%s").Trim()
    $statusLines = (git status -s)

    # Compare with main
    $ahead = (git rev-list --count "main..$curBranch").Trim()
    $behind = (git rev-list --count "$curBranch..main").Trim()

    Write-Host "  Commit: $curCommit - $curMsg" -ForegroundColor Gray
    Write-Host "  So với main: Ahead: $ahead | Behind: $behind" -ForegroundColor $(if ($ahead -gt 0) { "Yellow" } elseif ($behind -gt 0) { "Magenta" } else { "Green" })

    if ($statusLines) {
        Write-Host "  Thay đổi chưa commit:" -ForegroundColor Yellow
        $statusLines | ForEach-Object { Write-Host "    $_" -ForegroundColor Yellow }
    } else {
        Write-Host "  Trạng thái: Sạch (clean)" -ForegroundColor DarkGreen
    }
    Write-Host ""
}

Set-Location $rootDir
Write-Host "=================================================================" -ForegroundColor Cyan
