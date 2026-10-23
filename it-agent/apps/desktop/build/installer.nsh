; Yêu cầu:
;  - Đóng gói nssm.exe (bản win64) vào resources\nssm\nssm.exe qua extraResources
;  - electron-builder: nsis.perMachine = true (tạo service cần quyền admin)

!define SVC_NAME "ITAgentBackgroundService"

!macro customInstall
  DetailPrint "Đang kiểm tra môi trường Node.js..."
  StrCpy $1 "$INSTDIR\resources\nssm\nssm.exe"
  StrCpy $2 "$INSTDIR\resources\node-runtime\node.exe"
  StrCpy $3 "$INSTDIR\resources\agent-service\dist"

  IfFileExists "$2" 0 node_not_found
  IfFileExists "$1" 0 nssm_not_found
  Goto proceed_service

  node_not_found:
    DetailPrint "LỖI: Không tìm thấy node.exe tại $2 - bỏ qua đăng ký service!"
    Goto done

  nssm_not_found:
    DetailPrint "LỖI: Không tìm thấy nssm.exe tại $1 - bỏ qua đăng ký service!"
    Goto done

  proceed_service:
    ; Gỡ service cũ nếu có (trường hợp cài đè / update)
    DetailPrint "Đang gỡ service cũ (nếu có)..."
    nsExec::ExecToLog 'sc.exe stop ${SVC_NAME}'
    nsExec::ExecToLog '"$1" remove ${SVC_NAME} confirm'

    DetailPrint "Đang đăng ký IT Agent Background Service..."
    ; node.exe chạy index.js, thư mục làm việc = dist (tránh lỗi đường dẫn tương đối
    ; vì service mặc định chạy ở C:\Windows\System32)
    nsExec::ExecToLog '"$1" install ${SVC_NAME} "$2" index.js'
    nsExec::ExecToLog '"$1" set ${SVC_NAME} AppDirectory "$3"'
    nsExec::ExecToLog '"$1" set ${SVC_NAME} DisplayName "IT Agent Background Service"'
    nsExec::ExecToLog '"$1" set ${SVC_NAME} Description "Hệ thống quản lý và giám sát thiết bị IT ngầm 24/7"'

    ; Tự khởi động cùng Windows.
    ; Nếu agent cần mạng ngay khi start, đổi thành SERVICE_DELAYED_AUTO_START
    nsExec::ExecToLog '"$1" set ${SVC_NAME} Start SERVICE_AUTO_START'

    ; Tự khởi động lại nếu node bị crash
    nsExec::ExecToLog '"$1" set ${SVC_NAME} AppExit Default Restart'
    nsExec::ExecToLog '"$1" set ${SVC_NAME} AppRestartDelay 5000'

    ; Ghi log stdout/stderr để debug
    CreateDirectory "$INSTDIR\logs"
    nsExec::ExecToLog '"$1" set ${SVC_NAME} AppStdout "$INSTDIR\logs\service.log"'
    nsExec::ExecToLog '"$1" set ${SVC_NAME} AppStderr "$INSTDIR\logs\service-error.log"'
    nsExec::ExecToLog '"$1" set ${SVC_NAME} AppRotateFiles 1'
    nsExec::ExecToLog '"$1" set ${SVC_NAME} AppRotateBytes 10485760'

    DetailPrint "Đang khởi động dịch vụ..."
    nsExec::ExecToLog '"$1" start ${SVC_NAME}'

  done:
!macroend

!macro customUnInstall
  DetailPrint "Đang gỡ bỏ IT Agent Background Service..."
  nsExec::ExecToLog 'sc.exe stop ${SVC_NAME}'
  IfFileExists "$INSTDIR\resources\nssm\nssm.exe" 0 +3
    nsExec::ExecToLog '"$INSTDIR\resources\nssm\nssm.exe" remove ${SVC_NAME} confirm'
    Goto +2
  nsExec::ExecToLog 'sc.exe delete ${SVC_NAME}'
!macroend
