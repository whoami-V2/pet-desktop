; Installer Kucing Desktop (NSIS). Dibuat oleh tools/build-installer.js:
;   makensis -DVERSION=x.y.z -DSRC=<folder win-unpacked> -DOUT=<file setup.exe> build/kucing-installer.nsi
; Dipasang per pengguna (tanpa hak admin) di %LOCALAPPDATA%\Programs\Kucing Desktop.
; Mendukung /S (diam) dan --force-run, dipakai saat pembaruan otomatis (electron-updater).

Unicode true
SetCompressor /SOLID lzma
RequestExecutionLevel user

!define APPNAME "Kucing Desktop"
!define EXENAME "Kucing Desktop.exe"
!define APPID "id.desktoppet.kucing"
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APPID}"

!include "MUI2.nsh"
!include "FileFunc.nsh"

Name "${APPNAME}"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\${APPNAME}"
InstallDirRegKey HKCU "${UNINSTKEY}" "InstallLocation"
BrandingText "${APPNAME} ${VERSION}"

VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "${APPNAME}"
VIAddVersionKey "FileDescription" "Installer ${APPNAME}"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "MIT"

!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "Selamat datang di ${APPNAME} ${VERSION}"
!define MUI_WELCOMEPAGE_TEXT "Installer ini akan memasang kucing pixel-art yang hidup di desktop-mu.$\r$\n$\r$\nKucing akan otomatis berjalan saat Windows menyala (bisa dimatikan dari menu tray). Data kucing (umur, statistik, koin) tetap aman saat memperbarui.$\r$\n$\r$\nKlik Berikutnya untuk melanjutkan."
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXENAME}"
!define MUI_FINISHPAGE_RUN_TEXT "Jalankan ${APPNAME} sekarang"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Indonesian"

Function CloseApp
  ; tutup kucing yang sedang berjalan agar file bisa ditimpa
  nsExec::Exec 'taskkill /IM "${EXENAME}" /F'
  Pop $0
  Sleep 800
FunctionEnd

Section "Install"
  Call CloseApp
  SetOutPath "$INSTDIR"
  ; bersihkan versi lama (data kucing ada di %APPDATA%, bukan di sini)
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  File /r "${SRC}\*.*"
  WriteUninstaller "$INSTDIR\Uninstall ${APPNAME}.exe"

  CreateShortcut "$SMPROGRAMS\${APPNAME}.lnk" "$INSTDIR\${EXENAME}"
  CreateShortcut "$DESKTOP\${APPNAME}.lnk" "$INSTDIR\${EXENAME}"

  WriteRegStr HKCU "${UNINSTKEY}" "DisplayName" "${APPNAME}"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINSTKEY}" "Publisher" "${APPNAME}"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayIcon" "$INSTDIR\${EXENAME}"
  WriteRegStr HKCU "${UNINSTKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTKEY}" "UninstallString" '"$INSTDIR\Uninstall ${APPNAME}.exe"'
  WriteRegStr HKCU "${UNINSTKEY}" "QuietUninstallString" '"$INSTDIR\Uninstall ${APPNAME}.exe" /S'
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKCU "${UNINSTKEY}" "EstimatedSize" $0
SectionEnd

Function .onInstSuccess
  ; pembaruan otomatis memasang dalam mode diam lalu meminta aplikasi dijalankan lagi
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "--force-run" $1
  IfErrors done
    Exec '"$INSTDIR\${EXENAME}"'
  done:
FunctionEnd

Section "Uninstall"
  nsExec::Exec 'taskkill /IM "${EXENAME}" /F'
  Pop $0
  Sleep 800
  Delete "$SMPROGRAMS\${APPNAME}.lnk"
  Delete "$DESKTOP\${APPNAME}.lnk"
  ; hapus "jalan saat Windows menyala"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${APPID}"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${APPNAME}"
  DeleteRegKey HKCU "${UNINSTKEY}"
  RMDir /r "$INSTDIR"
  ; data kucing di %APPDATA%\Kucing Desktop sengaja tidak dihapus
SectionEnd
