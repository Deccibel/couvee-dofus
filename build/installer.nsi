; Installeur Windows d'Astrolabe (NSIS 3). L'appli s'appelait Couvée jusqu'à la 1.4 : dossier, exe et clé de registre gardent ce nom pour que les mises à jour se fassent toutes seules.
; — variables passées par scripts/build-win.js : VERSION, SRC_DIR, OUT_FILE, ICON
Unicode true
SetCompressor /SOLID lzma
RequestExecutionLevel user

!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "FileFunc.nsh"

Name "Astrolabe"
OutFile "${OUT_FILE}"
InstallDir "$LOCALAPPDATA\Programs\Couvee"
BrandingText "Astrolabe ${VERSION}"

VIProductVersion "${VERSION}.0"
VIAddVersionKey /LANG=1036 "ProductName" "Astrolabe"
VIAddVersionKey /LANG=1036 "FileDescription" "Installeur d'Astrolabe"
VIAddVersionKey /LANG=1036 "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=1036 "ProductVersion" "${VERSION}"
VIAddVersionKey /LANG=1036 "CompanyName" "Astrolabe"
VIAddVersionKey /LANG=1036 "LegalCopyright" "Projet personnel"

!define MUI_ICON "${ICON}"
!define MUI_UNICON "${ICON}"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "Installer Astrolabe"
!define MUI_WELCOMEPAGE_TEXT "Le compagnon de ta progression sur Dofus.$\r$\n$\r$\nAstrolabe conseille ton stuff, ta classe, tes métiers et tes zones, et trace le chemin vers chaque Dofus, à partir des données du jeu installé sur ton PC.$\r$\n$\r$\nAucun droit administrateur n'est nécessaire."
!define MUI_FINISHPAGE_RUN "$INSTDIR\Couvee.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Lancer Astrolabe"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "French"

!define UNINST_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Couvee"

; Mise à jour depuis l'appli : <installeur> /S --relaunch (silencieux, relance l'appli à la fin)
Section "Couvee"
  ${If} ${Silent}
    Sleep 1500
  ${EndIf}
  nsExec::Exec 'taskkill /IM Couvee.exe /F'
  nsExec::Exec 'taskkill /IM ecran.exe /F'
  Sleep 600
  SetOutPath "$INSTDIR"
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  File /r "${SRC_DIR}\*.*"
  WriteUninstaller "$INSTDIR\Desinstaller Couvee.exe"

  ; anciens raccourcis « Couvée »
  RMDir /r "$SMPROGRAMS\Couvee"
  CreateDirectory "$SMPROGRAMS\Astrolabe"
  CreateShortcut "$SMPROGRAMS\Astrolabe\Astrolabe.lnk" "$INSTDIR\Couvee.exe"
  CreateShortcut "$SMPROGRAMS\Astrolabe\Désinstaller Astrolabe.lnk" "$INSTDIR\Desinstaller Couvee.exe"

  WriteRegStr HKCU "${UNINST_KEY}" "DisplayName" "Astrolabe"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINST_KEY}" "Publisher" "Astrolabe"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayIcon" "$INSTDIR\Couvee.exe"
  WriteRegStr HKCU "${UNINST_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINST_KEY}" "UninstallString" '"$INSTDIR\Desinstaller Couvee.exe"'
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoRepair" 1

  ${GetParameters} $R0
  ClearErrors
  ${GetOptions} $R0 "--relaunch" $R1
  ${IfNot} ${Errors}
    Exec '"$INSTDIR\Couvee.exe"'
  ${EndIf}
SectionEnd

Section "Uninstall"
  nsExec::Exec 'taskkill /IM Couvee.exe /F'
  nsExec::Exec 'taskkill /IM ecran.exe /F'
  Sleep 500
  RMDir /r "$SMPROGRAMS\Couvee"
  RMDir /r "$SMPROGRAMS\Astrolabe"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${UNINST_KEY}"
SectionEnd
