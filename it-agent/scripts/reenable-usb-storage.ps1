<#
  Re-enable USB mass-storage devices that an older agent build disabled via Disable-PnpDevice.
  The disabled state persists in Windows per device instance, so turning the block module off does
  NOT revive already-blocked USBs — run this once (as Administrator / SYSTEM, or via GPO startup
  script) on affected machines. Storage-only: keyboards, mice and other classes are never touched.

  Usage (elevated PowerShell):  powershell -ExecutionPolicy Bypass -File .\reenable-usb-storage.ps1
#>
$ProgressPreference = 'SilentlyContinue'
$ErrorActionPreference = 'SilentlyContinue'

function Is-Storage($d) {
  if ($d.InstanceId -like 'USBSTOR\*' -or $d.InstanceId -like 'UASPSTOR\*') { return $true }
  if ($d.InstanceId -notlike 'USB\VID_*') { return $false }
  $cls = "$($d.Class)"
  if ($cls -match '^(HIDClass|Keyboard|Mouse|Net|Image|Media|AudioEndpoint|Bluetooth|Monitor|Printer|Camera|Biometric|SmartCardReader|Ports)$') { return $false }
  if ($cls -match '^(DiskDrive|WPD)$') { return $true }
  $compat = (Get-PnpDeviceProperty -InstanceId $d.InstanceId -KeyName 'DEVPKEY_Device_CompatibleIds' -ErrorAction SilentlyContinue).Data
  if ($compat) { foreach ($c in $compat) { if ("$c" -like 'USB\Class_08*') { return $true } } }
  $svc = "" + (Get-PnpDeviceProperty -InstanceId $d.InstanceId -KeyName 'DEVPKEY_Device_Service' -ErrorAction SilentlyContinue).Data
  if ($svc -match '^(USBSTOR|uaspstor|disk|WUDFWpdFs)$') { return $true }
  return $false
}

$devs = Get-PnpDevice -ErrorAction SilentlyContinue | Where-Object {
  ($_.Status -eq 'Error' -or $_.ConfigManagerErrorCode -eq 22) -and
  ($_.InstanceId -like 'USB\VID_*' -or $_.InstanceId -like 'USBSTOR\*' -or $_.InstanceId -like 'UASPSTOR\*')
}

$n = 0
foreach ($d in $devs) {
  if (Is-Storage $d) {
    try {
      Enable-PnpDevice -InstanceId $d.InstanceId -Confirm:$false -ErrorAction Stop
      Write-Host "ENABLED: $($d.InstanceId)  ($($d.FriendlyName))"
      $n++
    } catch {
      Write-Host "FAILED : $($d.InstanceId)  -> $($_.Exception.Message)"
    }
  }
}
Write-Host "Re-enabled $n USB storage device(s)."
