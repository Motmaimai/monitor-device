!include "MUI2.nsh"
!include "FileFunc.nsh"
!include "nsDialogs.nsh"
!include "LogicLib.nsh"

Var ServerInput
Var UsernameInput
Var FactorySelect
Var PartSelect

Page custom nsConfigPage nsConfigPageLeave
Page InstFiles

Function nsConfigPage
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}

  ${NSD_CreateLabel} 0 0 100% 12u "Server:"
  Pop $1
  ${NSD_CreateText} 0 12u 100% 12u ""
  Pop $ServerInput

  ${NSD_CreateLabel} 0 30u 100% 12u "Username:"
  Pop $2
  ${NSD_CreateText} 0 42u 100% 12u ""
  Pop $UsernameInput

  ${NSD_CreateLabel} 0 60u 100% 12u "Factory:"
  Pop $3
  ${NSD_CreateDropList} 0 72u 100% 12u ""
  Pop $FactorySelect
  ${NSD_CB_AddString} $FactorySelect "Nhà máy 1"
  ${NSD_CB_AddString} $FactorySelect "Nhà máy 2"

  ${NSD_CreateLabel} 0 90u 100% 12u "Part:"
  Pop $4
  ${NSD_CreateDropList} 0 102u 100% 12u ""
  Pop $PartSelect
  ${NSD_CB_AddString} $PartSelect "SMT"
  ${NSD_CB_AddString} $PartSelect "VCM"

  nsDialogs::Show
FunctionEnd

Function nsConfigPageLeave
  ${NSD_GetText} $ServerInput $R0
  ${NSD_GetText} $UsernameInput $R1
  ${NSD_GetText} $FactorySelect $R2
  ${NSD_GetText} $PartSelect $R3

  StrCpy $R4 "$INSTDIR"
  CreateDirectory "$R4"

  ; ---- JSON ----
  FileOpen $9 "$R4\\install-config.json" w
  FileWrite $9 "{${\r}${\n}"
  FileWrite $9 "  server: $R0,${\r}${\n}"
  FileWrite $9 "  username: $R1,${\r}${\n}"
  FileWrite $9 "  factory: $R2,${\r}${\n}"
  FileWrite $9 "  part: $R3${\r}${\n}"
  FileWrite $9 "}${\r}${\n}"
  FileClose $9

  ; ---- LOG ----
  FileOpen $8 "$R4\\install-log.txt" w
  FileWrite $8 "Server: $R0${\r}${\n}"
  FileWrite $8 "Username: $R1${\r}${\n}"
  FileWrite $8 "Factory: $R2${\r}${\n}"
  FileWrite $8 "Part: $R3${\r}${\n}"
  FileClose $8

  DetailPrint "✅ Đã tạo file config tại: $R4\\install-config.json"
FunctionEnd
