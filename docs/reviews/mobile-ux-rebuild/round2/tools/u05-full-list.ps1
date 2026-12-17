# U05 follow-up: after 「看完整记录」 the review list must reach every step.
#
# A virtualized list does not expose off-screen rows to the UI tree, so a
# single dump cannot prove the list is complete. This walks the list from the
# top to the bottom and records every screen it sees.
param(
  [string]$Serial = 'emulator-5556',
  [string]$Out = 'docs/reviews/mobile-ux-rebuild/round2/evidence/device'
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'devlib.ps1')
Set-Serial $Serial
New-Item -ItemType Directory -Force -Path $Out | Out-Null
$log = @()
function Note([string]$line) { $script:log += $line; Write-Host $line }

function Visible($nodes) { return @($nodes | Where-Object { $_.Box -and $_.Box[3] -gt $_.Box[1] }) }
function Find-Text($nodes, [string]$text) {
  return (Visible $nodes) | Where-Object { $_.Text -eq $text -or $_.Desc -eq $text } | Select-Object -First 1
}
function Get-Texts($nodes) {
  return (@($nodes | Where-Object { $_.Text }) | ForEach-Object { $_.Text }) -join ' | '
}
function Tap-Id([string]$id) {
  for ($i = 0; $i -lt 5; $i++) {
    $node = Find-Node (Get-Nodes) $id
    if ($node) { Invoke-Tap $node | Out-Null; return $true }
    Invoke-Adb @('shell', 'input', 'swipe', '360', '1000', '360', '450', '300') | Out-Null
    Start-Sleep -Milliseconds 700
  }
  return $false
}
function Go-Tab([string]$label) {
  for ($i = 0; $i -lt 6; $i++) {
    $nodes = Get-Nodes
    $hit = Find-Text $nodes $label
    if ($hit) { Invoke-Tap $hit | Out-Null; Start-Sleep -Seconds 3; return $true }
    $home = Find-Node $nodes 'harbor-home'
    if ($home) { Invoke-Tap $home | Out-Null; Start-Sleep -Seconds 3; continue }
    Invoke-Adb @('shell', 'input', 'keyevent', '4') | Out-Null
    Start-Sleep -Seconds 2
  }
  return $false
}

Invoke-Adb @('shell', 'wm', 'size', '720x1440') | Out-Null
Invoke-Adb @('shell', 'wm', 'density', '320') | Out-Null
Invoke-Adb @('shell', 'settings', 'put', 'system', 'font_scale', '1.0') | Out-Null
Start-App

$null = Go-Tab '冒险'
Start-Sleep -Seconds 3
if (-not (Tap-Id 'campaigns-all-progress')) { Note 'all-progress entry NOT FOUND'; exit 1 }
Start-Sleep -Seconds 4
$nodes = Get-Nodes
Note ('all progress: ' + (Get-Texts $nodes))
$ended = $null
for ($i = 0; $i -lt 12 -and -not $ended; $i++) {
  $nodes = Get-Nodes
  $ended = Find-Text $nodes '回看结局'
  if ($ended) { break }
  Invoke-Adb @('shell', 'input', 'swipe', '360', '1100', '360', '400', '350') | Out-Null
  Start-Sleep -Milliseconds 900
}
if ($ended) {
  Invoke-Tap $ended | Out-Null
  Note 'opened an ended campaign'
} else {
  $first = (Visible (Get-Nodes)) | Where-Object { $_.Id -like 'branch-continue-*' } | Select-Object -First 1
  if ($first) { Invoke-Tap $first | Out-Null; Note ('opened ' + $first.Id) } else { Note 'no branch row'; exit 1 }
}
Start-Sleep -Seconds 6
if (-not (Tap-Id 'story-journal')) { Note 'journal NOT FOUND'; exit 1 }
Start-Sleep -Seconds 4
if (-not (Tap-Id 'journal-tabs.review')) { Note 'review tab NOT FOUND' }
Start-Sleep -Seconds 4
$nodes = Get-Nodes
Note ('review first screen: ' + (Get-Texts $nodes))
if (Find-Node $nodes 'quay-entire') {
  Invoke-Tap (Find-Node $nodes 'quay-entire') | Out-Null
  Start-Sleep -Seconds 3
  Note 'tapped show-all'
}

# walk to the top first
for ($i = 0; $i -lt 8; $i++) {
  Invoke-Adb @('shell', 'input', 'swipe', '360', '400', '360', '1100', '300') | Out-Null
  Start-Sleep -Milliseconds 600
}
Start-Sleep -Seconds 1
$screens = @()
$seen = @()
for ($i = 0; $i -lt 14; $i++) {
  $nodes = Get-Nodes
  $texts = Get-Texts $nodes
  $forks = @($nodes | Where-Object { $_.Id -like 'fork-at-*' -and $_.Box -and $_.Box[3] -gt $_.Box[1] }).Count
  $versions = @($nodes | Where-Object { $_.Id -like 'fork-at-*' } | ForEach-Object { $_.Id }) -join ','
  $screens += [pscustomobject]@{ index = $i; forks = $forks; versions = $versions; texts = $texts }
  Note ("screen {0}: forks={1} versions={2}" -f $i, $forks, $versions)
  $seen += $texts
  $before = $texts
  Invoke-Adb @('shell', 'input', 'swipe', '360', '1100', '360', '400', '350') | Out-Null
  Start-Sleep -Milliseconds 900
  $after = Get-Texts (Get-Nodes)
  if ($after -eq $before) { Note 'list stopped moving'; break }
}

$result = [pscustomobject]@{
  screens = $screens
  forkButtonsSeen = (@($screens | ForEach-Object { $_.versions }) -join ' ')
}
$result | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath (Join-Path $Out 'u05-full-list.json') -Encoding UTF8
Set-Content -LiteralPath (Join-Path $Out 'u05-full-list.log') -Value $log -Encoding UTF8
Save-Shot (Join-Path $Out '55-u05-list-bottom.png') | Out-Null
Write-Host 'u05 full list written'
