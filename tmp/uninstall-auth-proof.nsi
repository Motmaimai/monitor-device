Unicode true
!include LogicLib.nsh
!define BUILD_RESOURCES_DIR "D:\Projects\monitor-device\it-agent\apps\desktop\build"
!include "D:\Projects\monitor-device\it-agent\apps\desktop\build\installer.nsh"
Name "Compile-only uninstall auth validation"
OutFile "D:\Projects\monitor-device\tmp\uninstall-auth-compile-only.exe"
Function .onInit
  !insertmacro customInit
FunctionEnd
Section
  WriteUninstaller "$TEMP\compile-only-uninstall.exe"
SectionEnd
Section Uninstall
  !insertmacro customUnInstall
SectionEnd
