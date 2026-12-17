# E1/E2 sampling for both packages, one after another, on the same device.
#
#   post  = the final V1.3.1 package (four conditions)
#   pre   = the V1.3.0 package the independent acceptance tested
#
# A failed condition is recorded and the run continues, so one bad condition
# cannot hide the others. The device keeps its data: the downgrade uses
# `adb install -r -d` and the final package is installed again afterwards.
param(
  [string]$Serial = 'emulator-5556',
  [int]$Campaigns = 7,
  [int]$Continues = 34,
  [string]$PostApk = 'dist\apk\debug\ShineWord-V1.3.1-debug.apk',
  [string]$PreApk = 'dist\apk\debug\ShineWord-V1.3.0-debug.apk'
)
$ErrorActionPreference = 'Stop'
$perf = 'docs/reviews/mobile-ux-rebuild/round2/tools/perf.ps1'
$conditions = @(
  @{ suffix = 'exclusive-cold'; warm = $false; stressed = $false },
  @{ suffix = 'exclusive-warm'; warm = $true; stressed = $false },
  @{ suffix = 'stressed-cold'; warm = $false; stressed = $true },
  @{ suffix = 'stressed-warm'; warm = $true; stressed = $true }
)
$failures = @()

function Get-InstalledVersion {
  $package = (& adb -s $Serial shell dumpsys package com.shineword.app | Out-String)
  $name = if ($package -match 'versionName=([^\s]+)') { $Matches[1] } else { 'unknown' }
  $code = if ($package -match 'versionCode=(\d+)') { $Matches[1] } else { 'unknown' }
  return "$name/$code"
}

function Install-Package([string]$apk, [string]$extra) {
  Write-Host ("install {0} {1}" -f $apk, $extra)
  $arguments = @('-s', $Serial, 'install', '-r')
  if ($extra) { $arguments += $extra }
  $arguments += $apk
  $out = (& adb @arguments 2>&1 | Out-String)
  Write-Host $out.Trim()
  if ($LASTEXITCODE -ne 0) { throw ("install failed for {0}" -f $apk) }
  Start-Sleep -Seconds 5
  Write-Host ('installed version: ' + (Get-InstalledVersion))
}

function Run-Conditions([string]$prefix) {
  foreach ($condition in $conditions) {
    $label = "$prefix-$($condition.suffix)"
    $arguments = @('-NoProfile', '-File', $perf, '-Serial', $Serial, '-Label', $label,
      '-Campaigns', "$Campaigns", '-Continues', "$Continues")
    if ($condition.warm) { $arguments += '-Warm' }
    if ($condition.stressed) { $arguments += '-Stressed' }
    Write-Host ("=== {0} (installed {1}) ===" -f $label, (Get-InstalledVersion))
    try {
      & pwsh @arguments
      if ($LASTEXITCODE -ne 0) { $script:failures += "$label exit $LASTEXITCODE"; Write-Host ("{0} exited {1}" -f $label, $LASTEXITCODE) }
    } catch {
      $script:failures += "$label threw $($_.Exception.Message)"
      Write-Host ("{0} threw {1}" -f $label, $_.Exception.Message)
    }
    Start-Sleep -Seconds 45
  }
}

Write-Host ('start: installed ' + (Get-InstalledVersion))
Run-Conditions 'post'

Install-Package $PreApk '-d'
Run-Conditions 'pre'

Install-Package $PostApk ''
Write-Host ('end: installed ' + (Get-InstalledVersion))
if ($failures.Count) {
  Write-Host 'FAILURES:'
  $failures | ForEach-Object { Write-Host ('  ' + $_) }
} else {
  Write-Host 'all conditions finished without a failure'
}
