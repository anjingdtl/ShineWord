# U06 on the device: while the journal is open, a tap at the coordinates of the
# confirm button underneath must do nothing at all.
param([string]$Serial = 'emulator-5556')
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'devlib.ps1')
Set-Serial $Serial
$screenH = 1440

function Ensure-Row([string]$id) {
  for ($i = 0; $i -lt 6; $i++) {
    $nodes = Get-Nodes
    $node = $nodes | Where-Object { $_.Id -eq $id -and $_.Box -and $_.Box[3] -gt $_.Box[1] -and $_.Box[3] -le $script:screenH -and $_.Box[1] -ge 0 } | Select-Object -First 1
    if ($node) { return $node }
    Invoke-Adb @('shell', 'input', 'swipe', '360', '1000', '360', '450', '300') | Out-Null
    Start-Sleep -Milliseconds 700
  }
  return $null
}

$row = Ensure-Row 'move-inspect'
if (-not $row) { Write-Host 'U06 probe: move-inspect NOT FOUND'; exit 1 }
Invoke-Tap $row | Out-Null
Start-Sleep -Seconds 2
$nodes = Get-Nodes
$confirm = Find-Node $nodes 'harbor-confirm'
if (-not $confirm) { Write-Host 'U06 probe: harbor-confirm NOT FOUND'; exit 1 }
$x = [int](($confirm.Box[0] + $confirm.Box[2]) / 2)
$y = [int](($confirm.Box[1] + $confirm.Box[3]) / 2)
$before = ($nodes | Where-Object { $_.Id -eq 'quay-remaining' } | Select-Object -First 1).Text

Invoke-Tap (Find-Node (Get-Nodes) 'story-journal') | Out-Null
Start-Sleep -Seconds 3
Invoke-Adb @('shell', 'input', 'tap', "$x", "$y") | Out-Null
Start-Sleep -Seconds 3
Save-Shot 'docs/reviews/mobile-ux-rebuild/round2/evidence/device/39-u06-touch-behind.png' | Out-Null
Invoke-Adb @('shell', 'input', 'keyevent', '4') | Out-Null
Start-Sleep -Seconds 2

$after = Get-Nodes
$remaining = ($after | Where-Object { $_.Id -eq 'quay-remaining' } | Select-Object -First 1).Text
$stillOpen = [bool](Find-Node $after 'harbor-confirm')
Write-Host ("U06 touch probe: tapped {0},{1} behind the journal; remaining '{2}' -> '{3}'; previewStillOpen={4}" -f $x, $y, $before, $remaining, $stillOpen)
