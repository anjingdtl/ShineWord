# Round-2 follow-up after the world package import.
#
#   A. import the synthetic save through the real picker
#   B. look at the online campaign page it opens
#
# The device holds many campaigns from the matrix runs, so the import card
# sits at the bottom of a long list: the helper only accepts a node that is
# actually on screen and scrolls until it appears.
param(
  [string]$Serial = 'emulator-5556',
  [string]$Out = 'docs/reviews/mobile-ux-rebuild/round2/evidence/b11',
  [string]$SaveFile = 'r2-save.json'
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'devlib.ps1')
Set-Serial $Serial
New-Item -ItemType Directory -Force -Path $Out | Out-Null
$script:log = @()
$script:result = [ordered]@{}
function Note([string]$line) { $script:log += $line; Write-Host $line }

function Visible($nodes) { return @($nodes | Where-Object { $_.Box -and $_.Box[3] -gt $_.Box[1] }) }
function OnScreen($nodes) {
  return @($nodes | Where-Object { $_.Box -and $_.Box[3] -gt $_.Box[1] -and $_.Box[1] -ge 0 -and $_.Box[3] -le 1440 -and $_.Box[0] -ge 0 -and $_.Box[2] -le 720 })
}
function Find-Text($nodes, [string]$text) {
  return (Visible $nodes) | Where-Object { $_.Text -eq $text -or $_.Desc -eq $text -or $_.Text -like ($text + '*') } | Select-Object -First 1
}
function Get-Texts($nodes) {
  return (@($nodes | Where-Object { $_.Text }) | ForEach-Object { $_.Text }) -join ' / '
}
function Count-Id($nodes, [string]$id) {
  return @($nodes | Where-Object { $_.Id -eq $id -and $_.Box -and $_.Box[3] -gt $_.Box[1] }).Count
}
function Tap-Id([string]$id, [int]$Tries = 40) {
  for ($i = 0; $i -lt $Tries; $i++) {
    $node = (OnScreen (Get-Nodes)) | Where-Object { $_.Id -eq $id } | Select-Object -First 1
    if ($node) { Invoke-Tap $node | Out-Null; return $true }
    Invoke-Adb @('shell', 'input', 'swipe', '700', '1200', '700', '250', '450') | Out-Null
    Start-Sleep -Milliseconds 800
  }
  Note ('tap ' + $id + ' = NOT FOUND after ' + $Tries + ' scrolls')
  return $false
}
function Go-Tab([string]$label) {
  for ($i = 0; $i -lt 6; $i++) {
    $nodes = Get-Nodes
    $hit = Find-Text $nodes $label
    if ($hit) { Invoke-Tap $hit | Out-Null; Start-Sleep -Seconds 3; return $true }
    $shelfHome = (OnScreen $nodes) | Where-Object { $_.Id -eq 'harbor-home' } | Select-Object -First 1
    if ($shelfHome) { Invoke-Tap $shelfHome | Out-Null; Start-Sleep -Seconds 3; continue }
    Invoke-Adb @('shell', 'input', 'keyevent', '4') | Out-Null
    Start-Sleep -Seconds 2
  }
  return $false
}
function Wait-Picker([int]$Seconds = 25) {
  $deadline = (Get-Date).AddSeconds($Seconds)
  while ((Get-Date) -lt $deadline) {
    $nodes = Get-Nodes
    if (@($nodes | Where-Object { $_.Id -like '*documentsui*' }).Count -gt 0) { return $nodes }
    Start-Sleep -Milliseconds 800
  }
  return $null
}

Invoke-Adb @('shell', 'wm', 'size', '720x1440') | Out-Null
Invoke-Adb @('shell', 'wm', 'density', '320') | Out-Null
Invoke-Adb @('shell', 'settings', 'put', 'system', 'font_scale', '1.0') | Out-Null
Start-App

Note '--- stage A: import the synthetic save'
$script:result.save = [ordered]@{}
$null = Go-Tab '冒险'
Start-Sleep -Seconds 3
if (Tap-Id 'campaigns-all-progress' 8) {
  Start-Sleep -Seconds 4
  if (Tap-Id 'campaign-import-save' 40) {
    $picker = Wait-Picker 25
    if ($picker) {
      $hit = Find-Text (Get-Nodes) $SaveFile
      if (-not $hit) {
        $roots = (Visible (Get-Nodes)) | Where-Object { $_.Desc -match 'roots|根目录' } | Select-Object -First 1
        if ($roots) { Invoke-Tap $roots | Out-Null; Start-Sleep -Seconds 2 }
        $dl = (Visible (Get-Nodes)) | Where-Object { $_.Text -match '^(下载内容|下载|Downloads?)$' -or $_.Desc -match '下载内容|Downloads?' } | Select-Object -First 1
        if ($dl) { Invoke-Tap $dl | Out-Null; Start-Sleep -Seconds 2 }
        $hit = Find-Text (Get-Nodes) $SaveFile
      }
      if ($hit) { Invoke-Tap $hit | Out-Null; Note 'picked the save file' } else { Note 'save file NOT FOUND in the picker' }
      Start-Sleep -Seconds 12
      $nodes = Get-Nodes
      Save-Shot (Join-Path $Out '07-save-import.png') | Out-Null
      $texts = Get-Texts $nodes
      $script:result.save.texts = $texts
      Note ('after save import: ' + $texts)
    } else { Note 'picker did not open for the save' }
  } else { Note 'campaign-import-save NOT FOUND' }
} else { Note 'campaigns-all-progress NOT FOUND' }

Note '--- stage B: the online campaign page'
$script:result.online = [ordered]@{}
$nodes = Get-Nodes
$script:result.online.composer = (Count-Id $nodes 'play-composer')
$script:result.online.submit = (Count-Id $nodes 'play-submit')
$script:result.online.texts = Get-Texts $nodes
Note ('online page: composer={0} submit={1} texts={2}' -f $script:result.online.composer, $script:result.online.submit, $script:result.online.texts)
Save-Shot (Join-Path $Out '08-online-page.png') | Out-Null

$script:result | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath (Join-Path $Out 'b11-followup.json') -Encoding UTF8
Set-Content -LiteralPath (Join-Path $Out 'b11-followup.log') -Value $script:log -Encoding UTF8
Write-Host 'b11 follow-up written'
