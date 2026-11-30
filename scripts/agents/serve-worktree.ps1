# scripts/agents/serve-worktree.ps1
# Khởi chạy dev server cho từng agent trên cổng riêng để không xung đột cổng khi chạy song song

param(
    [Parameter(Mandatory=$true, Position=0)]
    [ValidateSet("main", "antigravity", "claude", "codex", "deepseek")]
    [string]$Target
)

$rootDir = (Get-Item $PSScriptRoot).Parent.Parent.FullName
$worktreesDir = Join-Path (Split-Path $rootDir -Parent) "giam-dinh-xe-worktrees"

$portMap = @{
    "main"        = 4173
    "claude"      = 4174
    "codex"       = 4175
    "deepseek"    = 4176
    "antigravity" = 4177
}

$port = $portMap[$Target]
$targetPath = if ($Target -eq "main") { $rootDir } else { Join-Path $worktreesDir $Target }

if (-not (Test-Path $targetPath)) {
    Write-Error "Thư mục không tồn tại: $targetPath"
}

Write-Host ">>> KHỞI CHẠY DEV SERVER CHO: [$($Target.ToUpper())] TẠI CỔNG $port <<<" -ForegroundColor Cyan
Write-Host "Thư mục: $targetPath" -ForegroundColor DarkGray
Write-Host "URL:     http://127.0.0.1:$port`n" -ForegroundColor Green

Set-Location $targetPath
$env:PORT = $port
node scripts/serve.mjs
