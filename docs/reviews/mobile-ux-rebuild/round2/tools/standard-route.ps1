# Walks the standard clerk line on the final build and counts decision taps, confirmations and forced dialogs.
param([string]$Serial = 'emulator-5556')
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'devlib.ps1')
Set-Serial $Serial

$taps = 0
$confirms = 0
$dialogs = 0

function Count-Dialogs($nodes) {
  return @($nodes | Where-Object { $_.Id -like 'android:id/alertTitle' -or $_.Id -like 'android:id/parentPanel' -or $_.Id -like 'android:id/button1' }).Count
}

function Commit-Row([string]$id) {
  $nodes = Get-Nodes
  $node = Find-Node $nodes $id
  if (-not $node) { Write-Output "step $id = NOT FOUND"; return $false }
  Invoke-Tap $node | Out-Null
  $script:taps += 1
  Start-Sleep -Milliseconds 1500
  $after = Get-Nodes
  $script:dialogs += Count-Dialogs $after
  $confirm = Find-Node $after 'harbor-confirm'
  if ($confirm) {
    Start-Sleep -Milliseconds 500
    Invoke-Tap $confirm | Out-Null
    $script:confirms += 1
    $script:taps += 1
    Write-Output "step $id : preview + separate confirm"
  } else {
    Write-Output "step $id : one tap"
  }
  Start-Sleep -Milliseconds 4000
  $script:dialogs += Count-Dialogs (Get-Nodes)
  return $true
}

Start-App
Invoke-TapId 'harbor-new' | Out-Null
Start-Sleep -Seconds 3
Invoke-TapId 'role-clerk' | Out-Null
Start-Sleep -Seconds 6
Save-Shot 'docs/reviews/mobile-ux-rebuild/round2/evidence/device/50-standard-01-ticket.png' | Out-Null

$plan = @('move-pledge', 'move-inspect')
foreach ($id in $plan) { if (-not (Commit-Row $id)) { break } }
# After the inspection: co-sign when the roll succeeded, otherwise copy from the receipt.
$nodes = Get-Nodes
if (Find-Node $nodes 'move-petition') { Commit-Row 'move-petition' | Out-Null }
elseif (Find-Node $nodes 'move-copy') { Commit-Row 'move-copy' | Out-Null }
Commit-Row 'move-appeal' | Out-Null
Commit-Row 'move-private' | Out-Null

Start-Sleep -Seconds 2
$end = Get-Nodes
Save-Shot 'docs/reviews/mobile-ux-rebuild/round2/evidence/device/51-standard-ending.png' | Out-Null
$ended = [bool](Find-Node $end 'ending-title')
Write-Output ("RESULT decisionTaps=$taps confirmations=$confirms forcedDialogs=$dialogs ended=$ended")
