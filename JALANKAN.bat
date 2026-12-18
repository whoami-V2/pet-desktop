@echo off
rem Menjalankan Kucing Desktop tanpa jendela console yang tertinggal.
cd /d "%~dp0"
where npm >nul 2>nul || (echo Node.js belum terpasang. Unduh dari https://nodejs.org ^(versi LTS^) lalu jalankan file ini lagi. & pause & exit /b)
set PERLU_INSTALL=
if not exist "node_modules\electron\dist\electron.exe" set PERLU_INSTALL=1
if not exist "node_modules\@anthropic-ai\sdk\package.json" set PERLU_INSTALL=1
if defined PERLU_INSTALL (
  echo Memasang dependensi, mohon tunggu...
  call npm install || (pause & exit /b)
)
rem npm versi baru bisa melewati skrip instalasi, sehingga electron.exe belum terunduh: unduh manual
if not exist "node_modules\electron\dist\electron.exe" (
  if exist "node_modules\electron\install.js" (
    echo Mengunduh Electron, mohon tunggu...
    node "node_modules\electron\install.js"
  )
)
if not exist "node_modules\electron\dist\electron.exe" (
  echo.
  echo Gagal menyiapkan Electron. Pastikan internet tersambung, lalu coba lagi.
  echo Atau buka Command Prompt di folder ini dan jalankan:
  echo     npm install
  echo     node node_modules\electron\install.js
  pause
  exit /b
)
rem electron.exe adalah aplikasi GUI: dijalankan terpisah, lalu jendela ini langsung tertutup
start "" "%~dp0node_modules\electron\dist\electron.exe" "%~dp0."
exit
