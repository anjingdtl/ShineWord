# Continues the standard clerk line from the screen it is on, counting taps, confirmations and forced dialogs.
param(
  [string]$Serial = 'emulator-5556',
  [int]$StartTaps = 3,
  [int]$StartConfirms = 1
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'devlib.ps1')
Set-Serial $Serial

$taps = $StartTaps
$confirms = $StartConfirms
$dialogs = 0
$log = @()

function Count-Dialogs($nodes) {
  return @($nodes | Where-Object { $_.Id -like 'android:id/alertTitle' -or $_.Id -like 'android:id/parentPanel' -or $_.Id -like 'android:id/button1' }).Count
}

function Ensure-Row([string]$id) {
  for ($i = 0; $i -lt 5; $i++) {
    $nodes = Get-Nodes
    $node = $nodes | Where-Object { $_.Id -eq $id -and $_.Box -and $_.Box[3] -gt $_.Box[1] -and $_.Box[3] -le 1380 } | Select-Object -First 1
    if ($node) { return $node }
    $more = $nodes | Where-Object { $_.Id -eq 'quay-more' -and $_.Box -and $_.Box[3] -gt $_.Box[1] -and $_.Box[3] -le 1380 } | Select-Object -First 1
    if ($more) { Invoke-Tap $more | Out-Null; Start-Sleep -Milliseconds 1000; continue }
    Invoke-Adb @('shell', 'input', 'swipe', '360', '1000', '360', '450', '300') | Out-Null
    Start-Sleep -Milliseconds 700
  }
  return $null
}

function Commit-Row([string]$id) {
  $node = Ensure-Row $id
  if (-not $node) { $script:log += "step $id : NOT FOUND"; return }
  Invoke-Tap $node | Out-Null
  $script:taps += 1
  Start-Sleep -Milliseconds 1500
  $after = Get-Nodes
  $script:dialogs += Count-Dialogs $after
  $confirm = $null
  for ($try = 0; $try -lt 4; $try++) {
    $confirm = Find-Node $after 'harbor-confirm'
    if ($confirm) { break }
    $expanded = @($after | Where-Object { $_.Id -eq $id -and $_.Desc -like '*已展开*' }).Count -gt 0
    if (-not $expanded) { break }
    Invoke-Adb @('shell', 'input', 'swipe', '360', '1000', '360', '450', '300') | Out-Null
    Start-Sleep -Milliseconds 700
    $after = Get-Nodes
  }
  if ($confirm) {
    Start-Sleep -Milliseconds 500
    Invoke-Tap $confirm | Out-Null
    $script:confirms += 1
    $script:taps += 1
    $script:log += "step $id : preview + separate confirm"
  } else {
    $script:log += "step $id : one tap"
  }
  Start-Sleep -Milliseconds 4000
  $script:dialogs += Count-Dialogs (Get-Nodes)
}

$dice = Get-Nodes | Where-Object { $_.Desc -eq '看骰式' } | Select-Object -First 1
$log += "dice toggle: $(Show-Bounds $dice)"
Save-Shot 'docs/reviews/mobile-ux-rebuild/round2/evidence/device/52-standard-rolled.png' | Out-Null

Commit-Row 'move-petition'
Commit-Row 'move-appeal'
Commit-Row 'move-private'

Start-Sleep -Seconds 2
$end = Get-Nodes
Save-Shot 'docs/reviews/mobile-ux-rebuild/round2/evidence/device/51-standard-ending.png' | Out-Null
$ended = [bool](Find-Node $end 'ending-title')
$log += "RESULT decisionTaps=$taps confirmations=$confirms forcedDialogs=$dialogs ended=$ended"
$log | ForEach-Object { Write-Output $_ }
