# Round-2 matrix, second pass.
#
# The first pass only captured the first decision screen and the journal tabs.
# The independent acceptance objected that twelve screenshots cannot prove the
# keyboard, the journal, back handling and every hot zone at each font size, so
# this pass walks the real key path in every cell and measures it:
#   1. the first screen (ticket window)
#   2. the cabinet page after the first decision
#   3. the self-written flow with the soft keyboard up
#   4. a self-written candidate: preview only, separate confirm, cancel
#   5. leaving the editor, then one system back on an expanded preview
# Every step also records the smallest fully visible interactive hot zone.
param(
  [string]$Serial = 'emulator-5556',
  [string]$Out = 'docs/reviews/mobile-ux-rebuild/round2/evidence/matrix',
  [string]$Only = ''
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
$log = @()
$screenH = 1440
function Note([string]$line) { $script:log += $line; Write-Host $line }

function Wait-Node([string]$id, [int]$Seconds = 20) {
  $deadline = (Get-Date).AddSeconds($Seconds)
  while ((Get-Date) -lt $deadline) {
    $node = Find-Node (Get-Nodes) $id
    if ($node) { return $node }
    Start-Sleep -Milliseconds 700
  }
  return $null
}

function Wait-AnyNode([string[]]$ids, [int]$Seconds = 25) {
  $deadline = (Get-Date).AddSeconds($Seconds)
  while ((Get-Date) -lt $deadline) {
    $nodes = Get-Nodes
    foreach ($id in $ids) { if (Find-Node $nodes $id) { return $id } }
    Start-Sleep -Milliseconds 700
  }
  return $null
}

function Go-Shelf {
  $back = Find-Node (Get-Nodes) 'harbor-home'
  if ($back) { Invoke-Tap $back | Out-Null; Start-Sleep -Seconds 3 }
}

function Start-Campaign {
  $found = Wait-AnyNode @('harbor-new', 'role-clerk') 30
  if (-not $found) { Note 'shelf never became ready'; return $false }
  if ($found -eq 'harbor-new') {
    Invoke-Tap (Find-Node (Get-Nodes) 'harbor-new') | Out-Null
    Start-Sleep -Seconds 2
  }
  # At a large font on a short window the identity rows sit below the fold, so
  # the same scroll-and-retry the story rows use applies here too.
  $role = Ensure-Row 'role-clerk'
  if (-not $role) { $role = Wait-Node 'role-clerk' 10 }
  if (-not $role) { Note 'role row NOT FOUND'; return $false }
  Invoke-Tap $role | Out-Null
  Start-Sleep -Seconds 6
  return $true
}

function Ensure-Row([string]$id) {
  for ($i = 0; $i -lt 5; $i++) {
    $nodes = Get-Nodes
    $node = $nodes | Where-Object { $_.Id -eq $id -and $_.Box -and $_.Box[3] -gt $_.Box[1] -and $_.Box[3] -le $script:screenH -and $_.Box[1] -ge 0 } | Select-Object -First 1
    if ($node) { return $node }
    $more = $nodes | Where-Object { $_.Id -eq 'quay-more' -and $_.Box -and $_.Box[3] -gt $_.Box[1] -and $_.Box[3] -le $script:screenH } | Select-Object -First 1
    if ($more) { Invoke-Tap $more | Out-Null; Start-Sleep -Milliseconds 1000; continue }
    Invoke-Adb @('shell', 'input', 'swipe', '360', '1000', '360', '450', '300') | Out-Null
    Start-Sleep -Milliseconds 700
  }
  return $null
}

function Invoke-TapScroll([string]$id) {
  $node = Ensure-Row $id
  if (-not $node) { return $false }
  Invoke-Tap $node | Out-Null
  return $true
}

function Commit-Row([string]$id) {
  $node = Ensure-Row $id
  if (-not $node) { Note ("step {0} : NOT FOUND" -f $id); return $false }
  Invoke-Tap $node | Out-Null
  Start-Sleep -Milliseconds 1500
  $after = Get-Nodes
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
    Note ("step {0} : preview + confirm" -f $id)
  } else {
    Note ("step {0} : one tap" -f $id)
  }
  Start-Sleep -Milliseconds 4000
  return $true
}

function Get-KeyboardShown {
  $out = (Invoke-Adb @('shell', 'dumpsys', 'input_method') | Out-String)
  if ($out -match 'mInputShown=(\w+)') { return $Matches[1] }
  return 'unknown'
}

function Get-Box($nodes, [string]$id) {
  $node = $nodes | Where-Object { $_.Id -eq $id -and $_.Box -and $_.Box[3] -gt $_.Box[1] } | Select-Object -First 1
  if (-not $node) { return [pscustomobject]@{ found = $false; top = $null; bottom = $null; fullyVisible = $false } }
  $b = $node.Box
  return [pscustomobject]@{ found = $true; top = $b[1]; bottom = $b[3]; fullyVisible = ($b[1] -ge 0 -and $b[3] -le $script:screenH) }
}

function Get-Hot($nodes) {
  $items = @()
  foreach ($n in $nodes) {
    if (-not $n.Clickable -or -not $n.Box) { continue }
    $b = $n.Box
    if ($b[3] -le $b[1] -or $b[2] -le $b[0]) { continue }
    if ($b[1] -lt 0 -or $b[3] -gt $script:screenH) { continue }
    $items += [pscustomobject]@{
      id = $n.Id
      desc = $n.Desc
      wDp = [Math]::Round(($b[2] - $b[0]) / 2.0, 1)
      hDp = [Math]::Round(($b[3] - $b[1]) / 2.0, 1)
    }
  }
  $under = @($items | Where-Object { $_.wDp -lt 48 -or $_.hDp -lt 48 })
  $minW = if ($items.Count) { ($items | Sort-Object wDp | Select-Object -First 1) } else { $null }
  $minH = if ($items.Count) { ($items | Sort-Object hDp | Select-Object -First 1) } else { $null }
  return [pscustomobject]@{
    controls = $items.Count
    minWidthDp = if ($minW) { $minW.wDp } else { $null }
    minWidthId = if ($minW) { $minW.id } else { $null }
    minHeightDp = if ($minH) { $minH.hDp } else { $null }
    minHeightId = if ($minH) { $minH.id } else { $null }
    undersized = $under
  }
}

function Get-Remaining($nodes) {
  $node = $nodes | Where-Object { $_.Id -eq 'quay-remaining' } | Select-Object -First 1
  if ($node) { return $node.Text }
  return ''
}

function Get-Texts($nodes) {
  return (@($nodes | Where-Object { $_.Text }) | ForEach-Object { $_.Text }) -join ' / '
}

foreach ($combo in $combos) {
  foreach ($font in $fonts) {
    $name = "$($combo.dp)-font$font"
    if ($Only -and $name -ne $Only) { continue }
    $screenH = [int]($combo.px -split 'x')[1]
    Invoke-Adb @('shell', 'wm', 'size', $combo.px) | Out-Null
    Invoke-Adb @('shell', 'wm', 'density', '320') | Out-Null
    Invoke-Adb @('shell', 'settings', 'put', 'system', 'font_scale', $font) | Out-Null
    Start-App
    Go-Shelf
    if (-not (Start-Campaign)) { Note "$name : could not start a campaign"; continue }
    if (-not (Wait-Node 'quay-question' 20)) { Note "$name : the first page never rendered"; continue }

    # 1. the first screen
    $nodes = Get-Nodes
    $first = [pscustomobject]@{
      question = Get-Box $nodes 'quay-question'
      pledge = Get-Box $nodes 'move-pledge'
      reserve = Get-Box $nodes 'move-reserve'
      phrase = Get-Box $nodes 'quay-phrase'
      art = Get-Box $nodes 'story-art'
      hot = Get-Hot $nodes
    }
    Save-Shot (Join-Path $Out "$name-first.png") | Out-Null

    # 2. the cabinet page after the first decision
    if (-not (Commit-Row 'move-pledge')) { Note "$name : first decision failed"; continue }
    $nodes = Get-Nodes
    $moveRows = @($nodes | Where-Object { $_.Id -like 'move-*' -and $_.Box -and $_.Box[3] -gt $_.Box[1] })
    $visibleRows = @($moveRows | Where-Object { $_.Box[1] -ge 0 -and $_.Box[3] -le $screenH })
    $sorted = @($visibleRows | Sort-Object { $_.Box[1] })
    $cabinet = [pscustomobject]@{
      question = Get-Box $nodes 'quay-question'
      rows = $moveRows.Count
      rowsFullyVisible = $visibleRows.Count
      firstRowId = if ($sorted.Count) { $sorted[0].Id } else { $null }
      secondRowId = if ($sorted.Count -gt 1) { $sorted[1].Id } else { $null }
      secondRowFullyVisible = if ($sorted.Count -gt 1) { $true } else { $false }
      hot = Get-Hot $nodes
    }
    Save-Shot (Join-Path $Out "$name-cabinet.png") | Out-Null
    $remainingBefore = Get-Remaining $nodes

    # 3. the self-written flow with the soft keyboard up
    $writeOk = Invoke-TapScroll 'quay-phrase'
    Start-Sleep -Milliseconds 2500
    $nodes = Get-Nodes
    $write = [pscustomobject]@{
      opened = $writeOk
      keyboard = Get-KeyboardShown
      words = Get-Box $nodes 'quay-words'
      back = Get-Box $nodes 'quay-back'
      hot = Get-Hot $nodes
    }
    Save-Shot (Join-Path $Out "$name-write.png") | Out-Null

    Invoke-Adb @('shell', 'input', 'text', 'abc') | Out-Null
    Start-Sleep -Milliseconds 2500
    $nodes = Get-Nodes
    $candRows = @($nodes | Where-Object { $_.Id -like 'move-*' -and $_.Box -and $_.Box[3] -gt $_.Box[1] })
    $candVisible = @($candRows | Where-Object { $_.Box[1] -ge 0 -and $_.Box[3] -le $screenH })
    $texts = Get-Texts $nodes
    $candidate = [pscustomobject]@{
      rows = $candRows.Count
      rowsFullyVisible = $candVisible.Count
      firstId = if ($candVisible.Count) { (@($candVisible | Sort-Object { $_.Box[1] }))[0].Id } else { $null }
      showsOwnWords = ($texts -like '*你的原话*')
      showsSingleAction = ($texts -like '*将只做这一件*')
      remaining = Get-Remaining $nodes
    }
    Save-Shot (Join-Path $Out "$name-candidate.png") | Out-Null

    # 4. a candidate must only open a preview, and only its own button may commit
    $picked = $false
    if ($candVisible.Count) {
      $firstCand = (@($candVisible | Sort-Object { $_.Box[1] }))[0]
      Invoke-Tap $firstCand | Out-Null
      Start-Sleep -Milliseconds 2000
      $picked = $true
    }
    $nodes = Get-Nodes
    $preview = [pscustomobject]@{
      picked = $picked
      confirm = Get-Box $nodes 'harbor-confirm'
      cancel = Get-Box $nodes 'harbor-cancel'
      remaining = Get-Remaining $nodes
      hot = Get-Hot $nodes
    }
    Save-Shot (Join-Path $Out "$name-preview.png") | Out-Null
    if ($preview.confirm.found) {
      Invoke-TapScroll 'harbor-cancel' | Out-Null
      Start-Sleep -Milliseconds 1200
    }
    $nodes = Get-Nodes
    $afterCancel = Get-Remaining $nodes

    # 5. leave the editor, then one system back on an expanded preview
    Invoke-TapScroll 'quay-back' | Out-Null
    Start-Sleep -Milliseconds 1500
    $nodes = Get-Nodes
    $editorClosed = -not (Find-Node $nodes 'quay-words')
    $afterEditor = Get-Remaining $nodes

    Invoke-TapScroll 'move-inspect' | Out-Null
    Start-Sleep -Milliseconds 2000
    $before = Get-Nodes
    $expandedBefore = @($before | Where-Object { $_.Id -eq 'move-inspect' -and $_.Desc -like '*已展开*' }).Count -gt 0
    Invoke-Adb @('shell', 'input', 'keyevent', '4') | Out-Null
    Start-Sleep -Milliseconds 1500
    $after = Get-Nodes
    $expandedAfter = @($after | Where-Object { $_.Id -eq 'move-inspect' -and $_.Desc -like '*已展开*' }).Count -gt 0
    $stillOnStory = [bool](Find-Node $after 'harbor-home')
    $afterBack = Get-Remaining $after

    # 6. the journal tabs, which must all stay discoverable at this font size
    Invoke-TapScroll 'story-journal' | Out-Null
    Start-Sleep -Seconds 3
    $nodes = Get-Nodes
    $tabs = @($nodes | Where-Object { $_.Id -like 'journal-tabs.*' -and $_.Box -and $_.Box[3] -gt $_.Box[1] })
    $tabsVisible = @($tabs | Where-Object { $_.Box[1] -ge 0 -and $_.Box[3] -le $screenH })
    Save-Shot (Join-Path $Out "$name-journal.png") | Out-Null
    Invoke-Adb @('shell', 'input', 'keyevent', '4') | Out-Null
    Start-Sleep -Milliseconds 1200

    $rows += [pscustomobject]@{
      dp = $combo.dp
      font = $font
      screenPx = $screenH
      journalTabs = $tabs.Count
      journalTabsVisible = $tabsVisible.Count
      first = $first
      cabinet = $cabinet
      write = $write
      candidate = $candidate
      preview = $preview
      remaining = [pscustomobject]@{
        before = $remainingBefore
        afterCandidate = $candidate.remaining
        afterPreview = $preview.remaining
        afterCancel = $afterCancel
        afterEditor = $afterEditor
        afterBack = $afterBack
      }
      editorClosed = $editorClosed
      backOnPreview = [pscustomobject]@{
        expandedBefore = $expandedBefore
        expandedAfter = $expandedAfter
        stillOnStory = $stillOnStory
      }
    }
    Note ("{0}: rows={1} visible={2} keyboard={3} cand={4} confirm={5} remaining {6} -> {7}" -f $name,
      $cabinet.rows, $cabinet.rowsFullyVisible, $write.keyboard, $candidate.rows, $preview.confirm.found,
      $remainingBefore, $afterBack)
  }
}

$rows | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath (Join-Path $Out 'matrix-extra.json') -Encoding UTF8
Set-Content -LiteralPath (Join-Path $Out 'matrix-extra.log') -Value $log -Encoding UTF8
Write-Output ("matrix-extra written: {0} rows" -f $rows.Count)
