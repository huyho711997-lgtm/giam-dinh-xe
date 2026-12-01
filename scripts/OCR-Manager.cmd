@echo off
chcp 65001 >nul
title Quan ly Worker OCR
cd /d "%~dp0.."
where node >nul 2>nul
if errorlevel 1 (
  echo Chua cai Node.js. Tai ban LTS tai https://nodejs.org roi chay lai file nay.
  pause
  exit /b 1
)
node scripts\ocr-worker-manager.mjs
echo.
echo Trinh quan ly da dung. Bam phim bat ky de dong.
pause >nul
