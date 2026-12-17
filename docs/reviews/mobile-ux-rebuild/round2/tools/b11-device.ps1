# Round-2 B11 / B14 / B15 device attempt.
#
# Everything here goes through the real UI on the isolated emulator and needs
# no paid model: the world-package import is local, the novel import stops
# before anything is sent, and the save import is exercised against a world
# that may not exist yet. Stages that would send a request are gated behind
# -AllowNetwork and must only be used when the saved endpoint is known to be
# a local mock or an unreachable placeholder.
param(
  [string]$Serial = 'emulator-5556',
  [string]$Out = 'docs/reviews/mobile-ux-rebuild/round2/evidence/b11',
  [string]$Materials = 'test-logs/round2-b11',
  [switch]$AllowNetwork
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'devlib.ps1')
Set-Serial $Serial
New-Item -ItemType Directory -Force -Path $Out | Out-Null
$script:log = @()
$script:result = [ordered]@{}
function Note([string]$line) { $script:log += $line; Write-Host $line }

function Reset-Viewport {
  Invoke-Adb @('shell', 'wm', 'size', '720x1440') | Out-Null
  Invoke-Adb @('shell', 'wm', 'density', '320') | Out-Null
  Invoke-Adb @('shell', 'settings', 'put', 'system', 'font_scale', '1.0') | Out-Null
  Start-Sleep -Seconds 2
}

function Visible($nodes) { return @($nodes | Where-Object { $_.Box -and $_.Box[3] -gt $_.Box[1] }) }

function Find-Text($nodes, [string]$text) {
  return (Visible $nodes) | Where-Object { $_.Text -eq $text -or $_.Desc -eq $text -or $_.Text -like ($text + '*') } | Select-Object -First 1
}

function Get-Texts($nodes) {
  return (@($nodes | Where-Object { $_.Text }) | ForEach-Object { $_.Text }) -join ' / '
}

function Go-Tab([string]$label) {
  for ($i = 0; $i -lt 6; $i++) {
    $nodes = Get-Nodes
    $hit = Find-Text $nodes $label
    if ($hit) { Invoke-Tap $hit | Out-Null; Start-Sleep -Seconds 3; return $true }
    $shelfHome = Find-Node $nodes 'harbor-home'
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

function Select-File([string]$fileName, [int]$Seconds = 80) {
  $deadline = (Get-Date).AddSeconds($Seconds)
  $steps = 0
  $openedRoots = $false
  $openedStorage = $false
  $openedDownload = $false
  while ((Get-Date) -lt $deadline -and $steps -lt 16) {
    $nodes = Get-Nodes
    $hit = Find-Text $nodes $fileName
    if ($hit) { Invoke-Tap $hit | Out-Null; Start-Sleep -Seconds 2; return 'file' }
    if (-not $openedRoots) {
      $roots = (Visible $nodes) | Where-Object { $_.Desc -match 'roots|根目录|Show roots|显示根目录' -or $_.Text -match '根目录' } | Select-Object -First 1
      if ($roots) { Invoke-Tap $roots | Out-Null; $openedRoots = $true; $steps++; Start-Sleep -Seconds 2; continue }
    }
    if (-not $openedDownload) {
      $dl = (Visible $nodes) | Where-Object { $_.Text -match '^(下载内容|下载|Downloads?)$' -or $_.Desc -match '下载内容|Downloads?' } | Select-Object -First 1
      if ($dl) { Invoke-Tap $dl | Out-Null; $openedDownload = $true; $steps++; Start-Sleep -Seconds 2; continue }
    }
    if (-not $openedStorage) {
      $st = (Visible $nodes) | Where-Object { $_.Text -match '内部存储|Internal storage' -or $_.Desc -match '内部存储|Internal storage' } | Select-Object -First 1
      if ($st) { Invoke-Tap $st | Out-Null; $openedStorage = $true; $steps++; Start-Sleep -Seconds 2; continue }
    }
    $folder = (Visible $nodes) | Where-Object { $_.Text -eq 'Download' -or $_.Text -eq 'Downloads' } | Select-Object -First 1
    if ($folder) { Invoke-Tap $folder | Out-Null; $steps++; Start-Sleep -Seconds 2; continue }
    Start-Sleep -Milliseconds 800
  }
  $nodes = Get-Nodes
  Note ('picker texts at timeout: ' + (Get-Texts $nodes))
  return 'timeout'
}

function Push-Materials {
  $pairs = @(
    @{ src = 'synthetic-world.zip'; dst = 'r2-world.zip' },
    @{ src = 'synthetic-save.json'; dst = 'r2-save.json' },
    @{ src = 'synthetic-novel.txt'; dst = 'r2-novel.txt' }
  )
  foreach ($pair in $pairs) {
    $local = Join-Path $Materials $pair.src
    if (-not (Test-Path -LiteralPath $local)) { Note ('missing material ' + $local); continue }
    $remote = '/sdcard/Download/' + $pair.dst
    Invoke-Adb @('shell', 'rm', $remote) | Out-Null
    $out = (Invoke-Adb @('push', $local, $remote) 2>&1 | Out-String)
    Note ('push ' + $pair.dst + ' -> ' + ($out -replace '\s+', ' ').Trim())
  }
  Invoke-Adb @('shell', 'ls', '-l', '/sdcard/Download') | Out-Null
}

Reset-Viewport
Push-Materials
Start-App

Note '--- stage 0: saved model connections'
$script:result.profile = [ordered]@{}
if (Go-Tab '我的') {
  $nodes = Get-Nodes
  $entry = Find-Node $nodes 'settings-model'
  if ($entry) {
    Invoke-Tap $entry | Out-Null
    Start-Sleep -Seconds 4
    $nodes = Get-Nodes
    Save-Shot (Join-Path $Out '00-model.png') | Out-Null
    $texts = Get-Texts $nodes
    Note ('model page texts: ' + $texts)
    $script:result.profile.texts = $texts
    Invoke-Adb @('shell', 'input', 'keyevent', '4') | Out-Null
    Start-Sleep -Seconds 2
  } else {
    Note 'settings-model NOT FOUND'
    Save-Shot (Join-Path $Out '00-profile.png') | Out-Null
  }
} else { Note 'profile tab NOT FOUND' }

Note '--- stage 1: library state'
$script:result.library = [ordered]@{}
$onLibrary = Go-Tab '书库'
Start-Sleep -Seconds 3
$nodes = Get-Nodes
Save-Shot (Join-Path $Out '01-library.png') | Out-Null
$libraryTexts = Get-Texts $nodes
Note ('library texts: ' + $libraryTexts)
$hasPackage = [bool](Find-Node $nodes 'library-import-package')
$hasNovel = [bool](Find-Node $nodes 'library-import-novel')
Note ('import-package={0} import-novel={1}' -f $hasPackage, $hasNovel)
$script:result.library = [ordered]@{ reached = $onLibrary; texts = $libraryTexts; importPackage = $hasPackage; importNovel = $hasNovel }

Note '--- stage 2: world package import (local, no model)'
$script:result.worldPackage = [ordered]@{}
if ($hasPackage) {
  Invoke-Tap (Find-Node (Get-Nodes) 'library-import-package') | Out-Null
  $picker = Wait-Picker 25
  if ($picker) {
    $picked = Select-File 'r2-world.zip'
    Note ('picker: ' + $picked)
    Start-Sleep -Seconds 8
    $nodes = Get-Nodes
    Save-Shot (Join-Path $Out '02-after-package.png') | Out-Null
    $texts = Get-Texts $nodes
    $hub = [bool](Find-Node $nodes 'project-new-adventure')
    Note ('after import: hub={0} texts={1}' -f $hub, $texts)
    $script:result.worldPackage = [ordered]@{ picker = $picked; hub = $hub; texts = $texts }
  } else {
    Note 'picker did not open for the world package'
    Save-Shot (Join-Path $Out '02-picker-missing.png') | Out-Null
    $script:result.worldPackage = [ordered]@{ picker = 'not-opened' }
  }
} else {
  Note 'world package entry NOT visible on this library state'
  Save-Shot (Join-Path $Out '02-no-package-entry.png') | Out-Null
  $script:result.worldPackage = [ordered]@{ entry = 'hidden' }
}

Note '--- stage 3: novel pick, change, cancel'
$script:result.novel = [ordered]@{}
$null = Go-Tab '书库'
Start-Sleep -Seconds 3
$nodes = Get-Nodes
$novelBtn = Find-Node $nodes 'library-import-novel'
if ($novelBtn) {
  Invoke-Tap $novelBtn | Out-Null
  $picker = Wait-Picker 25
  if ($picker) {
    $picked = Select-File 'r2-novel.txt'
    Start-Sleep -Seconds 4
    $nodes = Get-Nodes
    Save-Shot (Join-Path $Out '03-novel-pending.png') | Out-Null
    $pending = [bool](Find-Node $nodes 'library-start-prepare')
    $change = [bool](Find-Node $nodes 'library-change-file')
    $texts = Get-Texts $nodes
    Note ('picked={0} pending={1} change={2} texts={3}' -f $picked, $pending, $change, $texts)
    $script:result.novel.picked = $picked
    $script:result.novel.pending = $pending
    $script:result.novel.pendingTexts = $texts
    if ($change) {
      Invoke-Tap (Find-Node (Get-Nodes) 'library-change-file') | Out-Null
      Start-Sleep -Seconds 3
      $nodes = Get-Nodes
      Save-Shot (Join-Path $Out '04-novel-changed.png') | Out-Null
      $stillPending = [bool](Find-Node $nodes 'library-start-prepare')
      Note ('after change: pending={0}' -f $stillPending)
      $script:result.novel.afterChange = $stillPending
    }
    $again = Find-Node (Get-Nodes) 'library-import-novel'
    if ($again) {
      Invoke-Tap $again | Out-Null
      $picker2 = Wait-Picker 25
      if ($picker2) {
        Invoke-Adb @('shell', 'input', 'keyevent', '4') | Out-Null
        Start-Sleep -Seconds 3
        $nodes = Get-Nodes
        Save-Shot (Join-Path $Out '05-novel-cancelled.png') | Out-Null
        $pendingAfterCancel = [bool](Find-Node $nodes 'library-start-prepare')
        $textsAfterCancel = Get-Texts $nodes
        Note ('after picker cancel: pending={0} texts={1}' -f $pendingAfterCancel, $textsAfterCancel)
        $script:result.novel.afterCancel = $pendingAfterCancel
        $script:result.novel.afterCancelTexts = $textsAfterCancel
      } else { Note 'second picker did not open' }
    }
    if ($AllowNetwork) {
      $third = Find-Node (Get-Nodes) 'library-import-novel'
      if ($third) {
        Invoke-Tap $third | Out-Null
        $picker3 = Wait-Picker 25
        if ($picker3) {
          $null = Select-File 'r2-novel.txt'
          Start-Sleep -Seconds 4
          $start = Find-Node (Get-Nodes) 'library-start-prepare'
          if ($start) {
            Invoke-Tap $start | Out-Null
            Start-Sleep -Seconds 20
            $nodes = Get-Nodes
            Save-Shot (Join-Path $Out '06-prepare.png') | Out-Null
            $texts2 = Get-Texts $nodes
            Note ('after start prepare: ' + $texts2)
            $script:result.novel.afterPrepare = $texts2
          }
        }
      }
    }
  } else {
    Note 'picker did not open for the novel'
    $script:result.novel.picker = 'not-opened'
  }
} else {
  Note 'novel entry NOT visible'
  Save-Shot (Join-Path $Out '03-novel-entry-missing.png') | Out-Null
  $script:result.novel.entry = 'hidden'
}

Note '--- stage 4: save import'
$script:result.save = [ordered]@{}
$null = Go-Tab '冒险'
Start-Sleep -Seconds 3
$nodes = Get-Nodes
$all = Find-Node $nodes 'campaigns-all-progress'
if ($all) {
  Invoke-Tap $all | Out-Null
  Start-Sleep -Seconds 4
  $nodes = Get-Nodes
  $imp = Find-Node $nodes 'campaign-import-save'
  if ($imp) {
    Invoke-Tap $imp | Out-Null
    $picker = Wait-Picker 25
    if ($picker) {
      $picked = Select-File 'r2-save.json'
      Start-Sleep -Seconds 8
      $nodes = Get-Nodes
      Save-Shot (Join-Path $Out '07-save-import.png') | Out-Null
      $texts = Get-Texts $nodes
      Note ('save picker={0} texts={1}' -f $picked, $texts)
      $script:result.save = [ordered]@{ picker = $picked; texts = $texts }
    } else { Note 'picker did not open for the save' }
  } else { Note 'campaign-import-save NOT FOUND' }
  Invoke-Adb @('shell', 'input', 'keyevent', '4') | Out-Null
  Start-Sleep -Seconds 2
} else {
  Note 'campaigns-all-progress NOT FOUND'
  Save-Shot (Join-Path $Out '07-no-all-progress.png') | Out-Null
}

Note '--- stage 5: opening wizard on the imported world'
$script:result.opening = [ordered]@{}
$null = Go-Tab '书库'
Start-Sleep -Seconds 3
$nodes = Get-Nodes
$texts = Get-Texts $nodes
Note ('library after stages: ' + $texts)
$script:result.opening.libraryTexts = $texts
Save-Shot (Join-Path $Out '08-library-after.png') | Out-Null

$script:result | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath (Join-Path $Out 'b11-device.json') -Encoding UTF8
Set-Content -LiteralPath (Join-Path $Out 'b11-device.log') -Value $script:log -Encoding UTF8
Write-Host 'b11 device attempt written'
