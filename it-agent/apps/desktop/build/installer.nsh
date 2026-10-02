!macro customInstall
  DetailPrint "Đang kiểm tra môi trường Node.js..."
  
  ; Kiểm tra xem node.exe có tồn tại trong node-runtime hay không
  IfFileExists "$INSTDIR\resources\node-runtime\node.exe" node_found node_not_found

  node_not_found:
    DetailPrint "Cảnh báo: Không tìm thấy node.exe trong node-runtime!"
    ; Bạn có thể xử lý báo lỗi tại đây nếu cần
    Goto proceed_service

  node_found:
    DetailPrint "Đã tìm thấy Node.js runtime tại $INSTDIR\resources\node-runtime"
    
  proceed_service:
    DetailPrint "Đang đăng ký IT Agent Background Service..."
    ; Sử dụng đường dẫn tuyệt đối đến node.exe trong node-runtime
    nsExec::ExecToLog 'sc.exe create ITAgentBackgroundService binPath= "$INSTDIR\resources\node-runtime\node.exe \"$INSTDIR\resources\agent-service\dist\index.js\"" start= auto DisplayName= "IT Agent Background Service"'
    nsExec::ExecToLog 'sc.exe description ITAgentBackgroundService "Hệ thống quản lý và giám sát thiết bị IT ngầm 24/7"'
    
    DetailPrint "Đang khởi động dịch vụ..."
    nsExec::ExecToLog 'sc.exe start ITAgentBackgroundService'
!macroend

!macro customUnInstall
  DetailPrint "Đang gỡ bỏ IT Agent Background Service..."
  nsExec::ExecToLog 'sc.exe stop ITAgentBackgroundService'
  nsExec::ExecToLog 'sc.exe delete ITAgentBackgroundService'
!macroend