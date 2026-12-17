# One screen x font combination, written as its own row file.
param(
  [string]$Serial = 'emulator-5556',
  [string]$Dp = '360x640',
  [string]$Px = '720x1280',
  [string]$Font = '1.3',
  [string]$Out = 'docs/reviews/mobile-ux-rebuild/round2/evidence/matrix'
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'devlib.ps1')
Set-Serial $Serial
New-Item -ItemType Directory -Force -Path $Out | Out-Null
$height = [int]($Px -split 'x')[1]
Invoke-Adb @('shell', 'wm', 'size', $Px) | Out-Null
Invoke-Adb @('shell', 'wm', 'density', '320') | Out-Null
Invoke-Adb @('shell', 'settings', 'put', 'system', 'font_scale', $Font) | Out-Null
Start-App
Invoke-TapId 'harbor-continue' | Out-Null
Start-Sleep -Seconds 4
$nodes = Get-Nodes
$measure = @{}
foreach ($id in @('move-pledge', 'move-reserve', 'quay-phrase', 'quay-question', 'story-art')) {
  $node = Find-Node $nodes $id
  $measure[$id] = if ($node) {
    $b = $node.Box
    [pscustomobject]@{ found = $true; top = $b[1]; bottom = $b[3]; fullyVisible = ($b[1] -ge 0 -and $b[3] -le $height) }
  } else {
    [pscustomobject]@{ found = $false; top = $null; bottom = $null; fullyVisible = $false }
  }
}
$name = "$Dp-font$Font"
Save-Shot (Join-Path $Out "$name-first.png") | Out-Null
Invoke-TapId 'story-journal' | Out-Null
Start-Sleep -Seconds 2
$tabs = Get-Nodes | Where-Object { $_.Id -like 'journal-tabs.*' -and $_.Box }
$tabsVisible = @($tabs | Where-Object { $_.Box[1] -ge 0 -and $_.Box[3] -le $height }).Count
Save-Shot (Join-Path $Out "$name-journal.png") | Out-Null
Invoke-Adb @('shell', 'input', 'keyevent', '4') | Out-Null
Start-Sleep -Seconds 1
$row = [pscustomobject]@{
  dp = $Dp; font = $Font; screenPx = $height
  pledge = $measure['move-pledge']; reserve = $measure['move-reserve']
  phrase = $measure['quay-phrase']; question = $measure['quay-question']; art = $measure['story-art']
  journalTabs = $tabs.Count; journalTabsVisible = $tabsVisible
}
$row | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath (Join-Path $Out "$name-row.json") -Encoding UTF8
Write-Output ("{0} font {1}: pledge={2} reserve={3} phrase={4} tabs={5}/{6}" -f $Dp, $Font,
  $measure['move-pledge'].fullyVisible, $measure['move-reserve'].fullyVisible, $measure['quay-phrase'].fullyVisible, $tabsVisible, $tabs.Count)
