# Switch the saved loopback mock profile from "端点不支持" to "自动映射"
# (generic reasoning dialect) so a real turn can be sent to the mock.
param(
  [string]$Serial = 'emulator-5556',
  [string]$Out = 'docs/reviews/mobile-ux-rebuild/round2/evidence/b15'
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
function Scroll-Top {
  for ($i = 0; $i -lt 12; $i++) {
    Invoke-Adb @('shell', 'input', 'swipe', '360', '300', '360', '1250', '300') | Out-Null
    Start-Sleep -Milliseconds 350
  }
}

Invoke-Adb @('shell', 'wm', 'size', '720x1440') | Out-Null
Invoke-Adb @('shell', 'wm', 'density', '320') | Out-Null
Invoke-Adb @('shell', 'settings', 'put', 'system', 'font_scale', '1.0') | Out-Null
Start-App
if (Tap-Label '我的' 8) { Start-Sleep -Seconds 3 }
if (-not (Tap-Id 'settings-model' 8)) { throw 'settings-model NOT FOUND' }
Start-Sleep -Seconds 4
Scroll-Top
$nodes = Get-Nodes
Note ('model page: ' + (Get-Texts $nodes))
$script:result.before = Get-Texts $nodes
$saved = (OnScreen $nodes) | Where-Object { $_.Id -like 'profile-select-*' } | Select-Object -First 1
if (-not $saved) { throw 'saved profile row NOT FOUND' }
Note ('selecting ' + $saved.Id)
Invoke-Tap $saved | Out-Null
Start-Sleep -Seconds 3
if (Tap-Id 'profile-advanced-toggle' 10) { Start-Sleep -Seconds 2 }
if (Tap-Label '自动映射' 12) { Start-Sleep -Seconds 1 }
$nodes = Get-Nodes
Note ('after automatic: ' + (Get-Texts $nodes))
$script:result.afterAutomatic = Get-Texts $nodes
Close-Keyboard | Out-Null
if (Tap-Label '保存并返回' 20) {
  Start-Sleep -Seconds 6
  $nodes = Get-Nodes
  $script:result.afterSave = Get-Texts $nodes
  Note ('after save: ' + $script:result.afterSave)
}
$script:result | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath (Join-Path $Out 'b15-protocol.json') -Encoding UTF8
Set-Content -LiteralPath (Join-Path $Out 'b15-protocol.log') -Value $script:log -Encoding UTF8
Write-Host 'protocol switch done'
