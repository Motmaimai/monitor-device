#Requires -RunAsAdministrator
<#
  usb-rollback.ps1 — ADMIN-ONLY recovery for USB Control.

  Re-enables every USB MASS-STORAGE device that the agent may have disabled with
  `pnputil /disable-device`. Uninstalling the agent does NOT revert those per-device
  disables (that is deliberate: removing the agent must not silently unblock USB), so
  run this once, elevated, when you intentionally want to remove enforcement or to
  recover a device that is stuck disabled.

  It only touches mass storage (USB compatible id Class_08). Keyboards, mice, webcams,
  NICs, hubs and other classes are never changed. It does NOT modify USBSTOR\Start or
  any global policy.

  Usage (elevated PowerShell):
    powershell -ExecutionPolicy Bypass -File .\usb-rollback.ps1
#>

$ErrorActionPreference = 'Continue'

$devices = Get-PnpDevice -PresentOnly | Where-Object { $_.InstanceId -like 'USB\VID_*' }
$count = 0
foreach ($d in $devices) {
  $compat = (Get-PnpDeviceProperty -InstanceId $d.InstanceId -KeyName 'DEVPKEY_Device_CompatibleIds' -ErrorAction SilentlyContinue).Data
  $isStorage = $false
  if ($compat) { foreach ($c in $compat) { if ("$c" -like 'USB\Class_08*') { $isStorage = $true } } }
  if (-not $isStorage) { continue }

  Write-Host ("Enabling {0}  [{1}]  status={2}" -f $d.FriendlyName, $d.InstanceId, $d.Status)
  Enable-PnpDevice -InstanceId $d.InstanceId -Confirm:$false -ErrorAction SilentlyContinue
  $count++
}

Write-Host ""
Write-Host ("Processed {0} USB mass-storage device(s)." -f $count)
Write-Host "If a drive still does not appear, unplug and replug it once."
