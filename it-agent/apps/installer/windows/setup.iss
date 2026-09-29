[Setup]
AppName=IT Asset Management System
AppVersion=1.0.0
DefaultDirName={pf}\IT-Agent-System
DefaultGroupName=IT Agent
OutputDir=..\..\dist-installer
OutputBaseFilename=IT-Agent-Setup-v1.0.0
Compression=lzma
SolidCompression=yes
PrivilegesRequired=admin

[Files]
; Copy toàn bộ source/dist của Agent Service vào thư mục cài đặt
Source: "..\..\apps\agent-service\dist\*"; DestDir: "{app}\service\dist"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\..\apps\agent-service\package.json"; DestDir: "{app}\service"; Flags: ignoreversion
Source: "..\..\apps\agent-service\node_modules\*"; DestDir: "{app}\service\node_modules"; Flags: ignoreversion recursesubdirs createallsubdirs

; Copy bản build của Electron Desktop app (ví dụ thư mục release-builds của electron-builder)
Source: "..\..\apps\desktop\release-builds\*"; DestDir: "{app}\desktop"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\IT Agent Desktop"; Filename: "{app}\desktop\IT-Agent.exe"
Name: "{commondesktop}\IT Agent Desktop"; Filename: "{app}\desktop\IT-Agent.exe"; Tasks: desktopicon

[Tasks]
Name: "desktopicon"; Description: "Tạo biểu tượng ngoài màn hình nền (Desktop)"; GroupDescription: "Tùy chọn:"; Flags: unchecked

[Run]
; 1. Chạy lệnh cài đặt node modules hoặc cấu hình phụ nếu cần
; 2. Tự động đăng ký và khởi động Windows Service khi cài xong
Filename: "node.exe"; Parameters: "{app}\service\dist\index.js"; Flags: runhidden
Filename: "sc.exe"; Parameters: "create ITAgentBackgroundService binPath= ""node.exe {app}\service\dist\index.js"" start= auto"; Flags: runhidden
Filename: "sc.exe"; Parameters: "start ITAgentBackgroundService"; Flags: runhidden

[UninstallRun]
; Dừng và xóa service khi người dùng gỡ phần mềm
Filename: "sc.exe"; Parameters: "stop ITAgentBackgroundService"; Flags: runhidden; RunOnceId: "StopService"
Filename: "sc.exe"; Parameters: "delete ITAgentBackgroundService"; Flags: runhidden; RunOnceId: "DelService"