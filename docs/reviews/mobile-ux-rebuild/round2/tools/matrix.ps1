# 12-grid screen x font matrix on the first decision screen and the journal tabs.
param(
  [string]$Serial = 'emulator-5556',
  [string]$Out = 'docs/reviews/mobile-ux-rebuild/round2/evidence/matrix'
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'devlib.ps1')
Set-Serial $Serial
New-Item -ItemType Directory -Force -Path $Out | Out-Null

$combos = @(
  @{ dp = '360x640'; px = '720x1280' },
  @{ dp = '360x720'; px = '720x1440' },
  @{ dp = '390x844'; px = '780x1688' },
  @{ dp = '412x915'; px = '824x1830' }
)
$fonts = @('1.0', '1.3', '2.0')
$rows = @()

foreach ($combo in $combos) {
  foreach ($font in $fonts) {
    $height = [int]($combo.px -split 'x')[1]
    Invoke-Adb @('shell', 'wm', 'size', $combo.px) | Out-Null
    Invoke-Adb @('shell', 'wm', 'density', '320') | Out-Null
    Invoke-Adb @('shell', 'settings', 'put', 'system', 'font_scale', $font) | Out-Null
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
    $name = "$($combo.dp)-font$font"
    Save-Shot (Join-Path $Out "$name-first.png") | Out-Null

    Invoke-TapId 'story-journal' | Out-Null
    Start-Sleep -Seconds 2
    $tabs = Get-Nodes | Where-Object { $_.Id -like 'journal-tabs.*' -and $_.Box }
    $tabsVisible = @($tabs | Where-Object { $_.Box[1] -ge 0 -and $_.Box[3] -le $height }).Count
    Save-Shot (Join-Path $Out "$name-journal.png") | Out-Null
    Invoke-Adb @('shell', 'input', 'keyevent', '4') | Out-Null
    Start-Sleep -Seconds 1

    $rows += [pscustomobject]@{
      dp = $combo.dp; font = $font; screenPx = $height
      pledge = $measure['move-pledge']; reserve = $measure['move-reserve']
      phrase = $measure['quay-phrase']; question = $measure['quay-question']; art = $measure['story-art']
      journalTabs = $tabs.Count; journalTabsVisible = $tabsVisible
    }
    Write-Output ("{0} font {1}: pledge={2} reserve={3} phrase={4} tabs={5}/{6}" -f $combo.dp, $font,
      $measure['move-pledge'].fullyVisible, $measure['move-reserve'].fullyVisible, $measure['quay-phrase'].fullyVisible,
      $tabsVisible, $tabs.Count)
  }
}

$rows | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath (Join-Path $Out 'matrix.json') -Encoding UTF8
Write-Output "matrix written: $($rows.Count) rows"
