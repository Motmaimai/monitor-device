<#
  Installs / removes the IT Agent Windows service. Called by the NSIS installer (build/installer.nsh)
  with elevation; every failure exits non-zero so the installer can stop and report it.

    -Action remove   stop and delete the service (any version, including the old sc.exe-created
                     one) and stop agent copies that older desktop versions started as the user
    -Action install  remove, prepare %ProgramData%\ITAgent, register via WinSW, start, verify

  Log: %ProgramData%\ITAgent\logs\install.log
#>
param(
  [Parameter(Mandatory = $true)][ValidateSet('remove', 'install')][string]$Action,
  [string]$WrapperPath
)

$ErrorActionPreference = 'Stop'
$ServiceName = 'ITAgentBackgroundService'
$DataDir = Join-Path $env:ProgramData 'ITAgent'
$LogDir = Join-Path $DataDir 'logs'
$LogFile = Join-Path $LogDir 'install.log'

function Write-Log([string]$Message) {
  $line = '{0} [{1}] {2}' -f (Get-Date -Format o), $Action, $Message
  Write-Output $line
  try {
    if (-not (Test-Path $LogDir)) { New-Item -ItemType Directory -Path $LogDir -Force | Out-Null }
    Add-Content -Path $LogFile -Value $line -Encoding UTF8
  } catch { }
}

function Get-AgentService { Get-Service -Name $ServiceName -ErrorAction SilentlyContinue }

function Stop-StrayAgents {
  # Agent copies started by older desktop versions as the logged-in user (not under the service).
  Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" -ErrorAction SilentlyContinue |
    Where-Object {
      $_.ExecutablePath -like '*\resources\node-runtime\node.exe' -and
      $_.CommandLine -like '*agent-service*dist*index.js*'
    } |
    ForEach-Object {
      Write-Log "Stopping agent process $($_.ProcessId) ($($_.ExecutablePath))"
      Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
    }
}

function Remove-AgentService {
  $svc = Get-AgentService
  if ($svc) {
    if ($svc.Status -ne 'Stopped') {
      Write-Log "Stopping service (status: $($svc.Status))"
      try {
        Stop-Service -Name $ServiceName -Force -ErrorAction Stop
        $svc.WaitForStatus('Stopped', [TimeSpan]::FromSeconds(30))
      } catch {
        # A hung host: end its process so the files can be replaced.
        Write-Log "Service did not stop cleanly: $($_.Exception.Message)"
        $wmi = Get-CimInstance Win32_Service -Filter "Name = '$ServiceName'" -ErrorAction SilentlyContinue
        if ($wmi -and $wmi.ProcessId) { & taskkill.exe /F /T /PID $wmi.ProcessId | Out-Null }
      }
    }
    Write-Log 'Deleting service registration'
    & sc.exe delete $ServiceName | Out-Null
    for ($i = 0; $i -lt 30 -and (Get-AgentService); $i++) { Start-Sleep -Seconds 1 }
    if (Get-AgentService) {
      throw "Service $ServiceName is still registered (marked for deletion). Close the Services console and Task Manager, then run the installer again."
    }
  }
  Stop-StrayAgents
}

function Install-AgentService {
  if (-not $WrapperPath -or -not (Test-Path -LiteralPath $WrapperPath)) {
    throw "Service host not found: $WrapperPath"
  }
  $definition = [IO.Path]::ChangeExtension($WrapperPath, '.xml')
  if (-not (Test-Path -LiteralPath $definition)) { throw "Service definition not found: $definition" }

  Remove-AgentService

  # Machine-wide data: readable by users, writable only by SYSTEM and Administrators (SIDs, so
  # it works on localized Windows). Existing config (device identity) is kept.
  New-Item -ItemType Directory -Path $DataDir -Force | Out-Null
  & icacls.exe $DataDir /inheritance:r /grant:r '*S-1-5-18:(OI)(CI)F' '*S-1-5-32-544:(OI)(CI)F' '*S-1-5-32-545:(OI)(CI)RX' | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Could not set permissions on $DataDir (icacls exit $LASTEXITCODE)" }

  Write-Log "Registering service with $WrapperPath"
  & $WrapperPath install | ForEach-Object { Write-Log $_ }
  if ($LASTEXITCODE -ne 0) { throw "Service registration failed (exit $LASTEXITCODE)" }

  Write-Log 'Starting service'
  & $WrapperPath start | ForEach-Object { Write-Log $_ }
  $svc = Get-AgentService
  if (-not $svc) { throw 'Service is not registered after install' }
  try {
    $svc.WaitForStatus('Running', [TimeSpan]::FromSeconds(30))
  } catch {
    throw "Service did not reach Running within 30 s (status: $((Get-AgentService).Status)). See $LogDir"
  }

  # A crash during start-up (missing files, port taken) shows up a few seconds later.
  Start-Sleep -Seconds 5
  $svc.Refresh()
  if ($svc.Status -ne 'Running') { throw "Service stopped right after starting. See logs in $LogDir" }

  Write-Log "Service $ServiceName installed, startup type $((Get-CimInstance Win32_Service -Filter "Name = '$ServiceName'").StartMode), running"
}

try {
  switch ($Action) {
    'remove' { Remove-AgentService; Write-Log 'Done' }
    'install' { Install-AgentService }
  }
  exit 0
} catch {
  Write-Log "FAILED: $($_.Exception.Message)"
  exit 1
}
