!macro customInstall
  DetailPrint "Đang đăng ký IT Agent Background Service..."
  nsExec::ExecToLog 'sc.exe create ITAgentBackgroundService binPath= "node.exe \"$INSTDIR\resources\agent-service\dist\index.js\"" start= auto DisplayName= "IT Agent Background Service"'
  nsExec::ExecToLog 'sc.exe description ITAgentBackgroundService "Hệ thống quản lý và giám sát thiết bị IT ngầm 24/7"'
  
  DetailPrint "Đang khởi động dịch vụ..."
  nsExec::ExecToLog 'sc.exe start ITAgentBackgroundService'
!macroend

!macro customUnInstall
  DetailPrint "Đang gỡ bỏ IT Agent Background Service..."
  nsExec::ExecToLog 'sc.exe stop ITAgentBackgroundService'
  nsExec::ExecToLog 'sc.exe delete ITAgentBackgroundService'
!macroend