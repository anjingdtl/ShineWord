# B14: seed-world local quick opening from the imported synthetic world package.
# Pure local baseline: no model request is made by 「开始故事」.
param(
  [string]$Serial = 'emulator-5556',
  [string]$Out = 'docs/reviews/mobile-ux-rebuild/round2/evidence/b14',
  [string]$WorldTitle = 'Phase 9.5 synthetic QA world'
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'devlib.ps1')
Set-Serial $Serial
New-Item -ItemType Directory -Force -Path $Out | Out-Null
$script:log = @()
$script:result = [ordered]@{}
function Note([string]$line) { $script:log += $line; Write-Host $line }
function OnScreen($nodes) {
  return @($nodes | Where-Object { $_.Box -and $_.Box[3] -gt $_.Box[1] -and $_.Box[1] -ge 0 -and $_.Box[3] -le 1440 -and $_.Box[0] -ge 0 -and $_.Box[2] -le 720 })
}
function Find-Text($nodes, [string]$text) {
  return (OnScreen $nodes) | Where-Object { $_.Text -eq $text -or $_.Desc -eq $text -or $_.Text -like ($text + '*') } | Select-Object -First 1
}
function Get-Texts($nodes) {
  return (@($nodes | Where-Object { $_.Text }) | ForEach-Object { $_.Text }) -join ' / '
}
function Close-Keyboard {
  $out = (Invoke-Adb @('shell', 'dumpsys', 'input_method') | Out-String)
  if ($out -match 'mInputShown=true') {
    Invoke-Adb @('shell', 'input', 'keyevent', '4') | Out-Null
    Start-Sleep -Milliseconds 900
  }
}
function Tap-Id([string]$id, [int]$Tries = 20) {
  for ($i = 0; $i -lt $Tries; $i++) {
    $node = (OnScreen (Get-Nodes)) | Where-Object { $_.Id -eq $id } | Select-Object -First 1
    if ($node) { Invoke-Tap $node | Out-Null; return $true }
    Invoke-Adb @('shell', 'input', 'swipe', '360', '1200', '360', '350', '400') | Out-Null
    Start-Sleep -Milliseconds 800
  }
  Note ('tap ' + $id + ' = NOT FOUND')
  return $false
}
function Tap-Label([string]$label, [int]$Tries = 20) {
  for ($i = 0; $i -lt $Tries; $i++) {
    $hit = Find-Text (OnScreen (Get-Nodes)) $label
    if ($hit) { Invoke-Tap $hit | Out-Null; return $true }
    Invoke-Adb @('shell', 'input', 'swipe', '360', '1200', '360', '350', '400') | Out-Null
    Start-Sleep -Milliseconds 800
  }
  Note ('label ' + $label + ' = NOT FOUND')
  return $false
}

Invoke-Adb @('shell', 'wm', 'size', '720x1440') | Out-Null
Invoke-Adb @('shell', 'wm', 'density', '320') | Out-Null
Invoke-Adb @('shell', 'settings', 'put', 'system', 'font_scale', '1.0') | Out-Null
Start-App

Note '--- open library tab'
$null = Tap-Label '书库' 8
Start-Sleep -Seconds 3
$script:result.library = Get-Texts (Get-Nodes)
Note ('library: ' + $script:result.library)

Note '--- open the synthetic project card'
$found = $false
for ($i = 0; $i -lt 20 -and -not $found; $i++) {
  $nodes2 = OnScreen (Get-Nodes)
  $title = $nodes2 | Where-Object { $_.Text -like ('*' + $WorldTitle + '*') } | Select-Object -First 1
  if ($title) {
    $enter = $nodes2 | Where-Object { $_.Text -eq '进入项目' -and $_.Box[1] -gt $title.Box[3] } | Sort-Object { $_.Box[1] } | Select-Object -First 1
    if ($enter) { Invoke-Tap $enter | Out-Null; $found = $true; break }
  }
  Invoke-Adb @('shell', 'input', 'swipe', '360', '1200', '360', '350', '450') | Out-Null
  Start-Sleep -Milliseconds 800
}
Note ('project card found: ' + $found)
Start-Sleep -Seconds 5
Save-Shot (Join-Path $Out '01-project.png') | Out-Null
$nodes = Get-Nodes
$script:result.project = Get-Texts $nodes
Note ('project: ' + $script:result.project)

Note '--- start the opening wizard'
$opened = $false
if (Tap-Id 'project-new-adventure' 4) { $opened = $true }
elseif (Tap-Label '开始冒险' 6) { $opened = $true }
Note ('opening wizard opened: ' + $opened)
Start-Sleep -Seconds 5
Save-Shot (Join-Path $Out '02-opening-step1.png') | Out-Null
$nodes = Get-Nodes
$script:result.openingStep1 = Get-Texts $nodes
Note ('opening step1: ' + $script:result.openingStep1)

Note '--- fill the traveller name and go to the confirm step'
if (Tap-Id 'quick-opening-name' 10) {
  Start-Sleep -Milliseconds 1000
  Invoke-Adb @('shell', 'input', 'text', 'Aster') | Out-Null
  Start-Sleep -Milliseconds 1200
  Close-Keyboard | Out-Null
  Start-Sleep -Seconds 1
}
$nodes = Get-Nodes
$script:result.nameTyped = ((Get-Texts $nodes) -like '*Aster*')
if (Tap-Id 'opening-next' 6) { Start-Sleep -Seconds 3 } else { $null = Tap-Label '下一步' 6; Start-Sleep -Seconds 3 }
Save-Shot (Join-Path $Out '03-opening-confirm.png') | Out-Null
$nodes = Get-Nodes
$script:result.openingConfirm = Get-Texts $nodes
Note ('opening confirm: ' + $script:result.openingConfirm)

Note '--- local baseline start'
if (Tap-Id 'quick-opening-start' 8) { Start-Sleep -Seconds 14 }
Save-Shot (Join-Path $Out '04-after-start.png') | Out-Null
$nodes = Get-Nodes
$script:result.afterStart = Get-Texts $nodes
$script:result.afterStartIds = [ordered]@{
  harborHome = [bool](Find-Node $nodes 'harbor-home')
  harborPhrase = [bool](Find-Node $nodes 'quay-phrase')
  harborNew = [bool](Find-Node $nodes 'harbor-new')
  endingTitle = [bool](Find-Node $nodes 'ending-title')
  journal = [bool](Find-Node $nodes 'story-journal')
  more = [bool](Find-Node $nodes 'story-more')
  playWrite = [bool](Find-Node $nodes 'play-write')
}
Note ('after start: ' + $script:result.afterStart)
Note ('after start ids: ' + ($script:result.afterStartIds | ConvertTo-Json -Compress))

$script:result | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath (Join-Path $Out 'b14-opening.json') -Encoding UTF8
Set-Content -LiteralPath (Join-Path $Out 'b14-opening.log') -Value $script:log -Encoding UTF8
Write-Host 'b14 opening attempt written'
