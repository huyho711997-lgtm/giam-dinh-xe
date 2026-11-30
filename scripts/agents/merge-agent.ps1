# scripts/agents/merge-agent.ps1
# Kiểm thử và hợp nhất (merge) nhánh của 1 agent vào main, sau đó đồng bộ cho các agent khác

param(
    [Parameter(Mandatory=$true, Position=0)]
    [ValidateSet("antigravity", "claude", "codex", "deepseek")]
    [string]$Agent,

    [switch]$Push = $false,
    [switch]$SkipTests = $false
)

$ErrorActionPreference = "Stop"
$rootDir = (Get-Item $PSScriptRoot).Parent.Parent.FullName
$worktreesDir = Join-Path (Split-Path $rootDir -Parent) "giam-dinh-xe-worktrees"
$wtPath = Join-Path $worktreesDir $Agent
$agentBranch = "agent/$Agent"

Write-Host "=================================================================" -ForegroundColor Cyan
Write-Host ">>> MERGE AGENT [$($Agent.ToUpper())] VÀO NHÁNH MAIN <<<" -ForegroundColor Cyan
Write-Host "=================================================================" -ForegroundColor Cyan

# 1. Kiểm tra worktree của agent
if (-not (Test-Path $wtPath)) {
    Write-Error "Không tìm thấy thư mục worktree của agent $Agent tại $wtPath"
}

Set-Location $wtPath
$curBranch = (git branch --show-current).Trim()
$statusLines = (git status -s)
if ($statusLines) {
    Write-Host "[!] Cảnh báo: Agent $Agent còn file chưa commit:" -ForegroundColor Yellow
    $statusLines | ForEach-Object { Write-Host "    $_" -ForegroundColor Yellow }
    Write-Error "Agent $Agent phải commit toàn bộ thay đổi trước khi merge vào main."
}

$ahead = [int](git rev-list --count "main..$curBranch").Trim()
if ($ahead -eq 0) {
    Write-Host "[i] Nhánh $curBranch không có commit nào mới hơn main. Không cần merge." -ForegroundColor Yellow
    Set-Location $rootDir
    return
}

Write-Host "[1/4] Phát hiện $ahead commit mới từ agent $Agent." -ForegroundColor Green

# 2. Chạy kiểm tra & test trong worktree của agent
if (-not $SkipTests) {
    Write-Host "[2/4] Đang chạy kiểm thử kiểm tra cú pháp và logic..." -ForegroundColor Yellow
    node scripts/check.mjs
    if ($LASTEXITCODE -ne 0) {
        Write-Error "Kiểm tra check.mjs thất bại! Không thể merge."
    }
    
    node --test tests/*.test.mjs
    if ($LASTEXITCODE -ne 0) {
        Write-Error "Một hoặc nhiều bài test bị hỏng! Agent $Agent cần sửa lỗi test trước khi merge."
    }
    Write-Host "  -> Toàn bộ kiểm thử đã vượt qua thành công!" -ForegroundColor DarkGreen
} else {
    Write-Host "[2/4] Bỏ qua bước kiểm thử (-SkipTests)." -ForegroundColor Yellow
}

# 3. Merge vào main
Set-Location $rootDir
$mainStatus = (git status -s)
if ($mainStatus) {
    Write-Error "Nhánh main còn thay đổi chưa commit. Hãy stash hoặc commit trên main trước khi merge."
}

Write-Host "[3/4] Đang hợp nhất $agentBranch vào main..." -ForegroundColor Green
$lastCommitMsg = (git log -1 --format="%s" $agentBranch).Trim()
git merge $agentBranch --no-edit
if ($LASTEXITCODE -ne 0) {
    Write-Error "Merge conflict! Hãy giải quyết xung đột thủ công trên nhánh main."
}

# Kiểm tra lại trên main
node scripts/check.mjs
if ($LASTEXITCODE -ne 0) {
    Write-Error "Sau khi merge, check.mjs bị lỗi!"
}

# 4. Push lên GitHub (nếu yêu cầu)
if ($Push) {
    Write-Host "[4/4] Đang đẩy lên origin/main..." -ForegroundColor Cyan
    git push origin main
    Write-Host "  -> Đã đẩy lên GitHub Pages thành công!" -ForegroundColor Green
} else {
    Write-Host "[4/4] Chưa push lên origin (Dùng thêm tham số -Push để tự động đẩy lên GitHub)." -ForegroundColor DarkGray
}

# 5. Đồng bộ lại các agent còn lại để nhận code mới nhất
Write-Host "`n>>> ĐỒNG BỘ MÃ NGUỒN MỚI CHO 3 AGENT CÒN LẠI <<<" -ForegroundColor Cyan
powershell -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "sync-all.ps1") -SkipFetch
