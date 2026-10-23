; IT Agent installer hooks (electron-builder NSIS, per-machine install with UAC elevation).
;
; The background agent runs as the Windows service ITAgentBackgroundService (LocalSystem,
; automatic start). Registration, start-up checks and removal are done by service-control.ps1,
; embedded here; every step reports failure, and a failed service install fails the installer
; (exit code 2 in silent mode) instead of finishing as if it had worked.
;
; Log: %ProgramData%\ITAgent\logs\install.log

!define IT_AGENT_SERVICE "ITAgentBackgroundService"
!define IT_AGENT_WRAPPER "$INSTDIR\resources\agent-service\service\ITAgentBackgroundService.exe"

!macro itAgentRunControl ACTION
  InitPluginsDir
  File "/oname=$PLUGINSDIR\service-control.ps1" "${BUILD_RESOURCES_DIR}\service-control.ps1"
  nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$PLUGINSDIR\service-control.ps1" -Action ${ACTION} -WrapperPath "${IT_AGENT_WRAPPER}"'
  Pop $0
!macroend

; Before the old files are replaced: stop the service (it holds node.exe and native modules
; open) and the agent copies older desktop versions started as the user.
!macro customInit
  !insertmacro itAgentRunControl remove
  ${If} $0 != 0
    MessageBox MB_ICONEXCLAMATION|MB_OK "The IT Agent background service could not be stopped.$\r$\nSetup will try to continue; if files are in use, restart Windows and run setup again.$\r$\n$\r$\nDetails: %ProgramData%\ITAgent\logs\install.log" /SD IDOK
  ${EndIf}
!macroend

!macro customInstall
  DetailPrint "Installing the IT Agent background service (${IT_AGENT_SERVICE})..."
  IfFileExists "$INSTDIR\resources\node-runtime\node.exe" 0 itAgentMissingFiles
  IfFileExists "${IT_AGENT_WRAPPER}" 0 itAgentMissingFiles
  IfFileExists "$INSTDIR\resources\agent-service\dist\index.js" 0 itAgentMissingFiles

  !insertmacro itAgentRunControl install
  ${If} $0 != 0
    DetailPrint "Service installation failed (exit code $0)."
    MessageBox MB_ICONSTOP|MB_OK "The IT Agent background service could not be installed or started, so this computer is not being monitored.$\r$\n$\r$\nRun setup again as an administrator, or send %ProgramData%\ITAgent\logs\install.log to IT support." /SD IDOK
    SetErrorLevel 2
    Abort "IT Agent background service installation failed."
  ${EndIf}
  DetailPrint "IT Agent background service is installed (automatic start) and running."
  Goto itAgentDone

  itAgentMissingFiles:
    DetailPrint "Agent files are missing from the package."
    MessageBox MB_ICONSTOP|MB_OK "This installer package is incomplete: the IT Agent background service files are missing." /SD IDOK
    SetErrorLevel 2
    Abort "IT Agent package is incomplete."

  itAgentDone:
!macroend

; Uninstall (also run for the old version during an upgrade, after which the new version
; installs the service again). Data in %ProgramData%\ITAgent (config with the device identity,
; logs) is kept so a reinstall reports as the same device.
!macro customUnInstall
  DetailPrint "Removing the IT Agent background service..."
  InitPluginsDir
  File "/oname=$PLUGINSDIR\service-control.ps1" "${BUILD_RESOURCES_DIR}\service-control.ps1"
  nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$PLUGINSDIR\service-control.ps1" -Action remove'
  Pop $0
  ${If} $0 != 0
    DetailPrint "The service could not be removed completely (exit code $0); it will be removed after a restart."
    MessageBox MB_ICONEXCLAMATION|MB_OK "The IT Agent background service could not be removed completely. Restart Windows to finish removing it." /SD IDOK
  ${EndIf}
!macroend
