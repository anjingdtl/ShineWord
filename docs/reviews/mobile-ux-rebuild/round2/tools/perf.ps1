# E1/E2 sampling on the isolated ShineQA instance (round 2).
#
#   E1  commit   -> readable : the app's own quay_result.elapsedMs
#   E2  continue -> playable : quay_open(resume=true) -> quay_ready(canPlay=true)
#                              inside one process run
#
# Every timing is read from the in-process trace the app prints to logcat, so no
# adb round trip and no script wait is ever part of a sample. The trace clock is
# per process, so events are split into runs (seq/t must never go backwards) and
# pairs are only formed inside one run.
param(
  [string]$Serial = 'emulator-5556',
  [string]$Label = 'post-exclusive-cold',
  [int]$Campaigns = 7,
  [int]$Continues = 32,
  [switch]$Warm,
  [switch]$Stressed,
  [string]$Out = 'docs/reviews/mobile-ux-rebuild/round2/evidence/perf'
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'devlib.ps1')
Set-Serial $Serial
New-Item -ItemType Directory -Force -Path $Out | Out-Null

$log = @()
function Note([string]$line) { $script:log += $line; Write-Host $line }
$commits = 0
$hogs = @()
$hogCount = 0
$logical = [int]$env:NUMBER_OF_PROCESSORS

if ($Stressed) {
  $hogFile = Join-Path $Out 'hog.cjs'
  Set-Content -LiteralPath $hogFile -Value 'while (true) { Math.sqrt(Math.random()); }' -Encoding ASCII
  $hogCount = [Math]::Max(2, [int]($logical / 2))
  for ($i = 0; $i -lt $hogCount; $i++) {
    $hogs += Start-Process -FilePath node -ArgumentList @($hogFile) -PassThru -WindowStyle Hidden
  }
  Start-Sleep -Seconds 5
  $alive = @($hogs | Where-Object { -not $_.HasExited }).Count
  Note ("host load: {0} busy processes requested, {1} alive" -f $hogCount, $alive)
}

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
    foreach ($id in $ids) {
      if (Find-Node $nodes $id) { return $id }
    }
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
  $role = Wait-Node 'role-clerk' 20
  if (-not $role) { Note 'role row NOT FOUND'; return $false }
  Invoke-Tap $role | Out-Null
  Start-Sleep -Seconds 6
  return $true
}

function Ensure-Row([string]$id) {
  for ($i = 0; $i -lt 5; $i++) {
    $nodes = Get-Nodes
    $node = $nodes | Where-Object { $_.Id -eq $id -and $_.Box -and $_.Box[3] -gt $_.Box[1] -and $_.Box[3] -le 1380 } | Select-Object -First 1
    if ($node) { return $node }
    $more = $nodes | Where-Object { $_.Id -eq 'quay-more' -and $_.Box -and $_.Box[3] -gt $_.Box[1] -and $_.Box[3] -le 1380 } | Select-Object -First 1
    if ($more) { Invoke-Tap $more | Out-Null; Start-Sleep -Milliseconds 1000; continue }
    Invoke-Adb @('shell', 'input', 'swipe', '360', '1000', '360', '450', '300') | Out-Null
    Start-Sleep -Milliseconds 700
  }
  return $null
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
  $script:commits += 1
  Start-Sleep -Milliseconds 4000
  return $true
}

function Play-Campaign([int]$Index) {
  $ok = $true
  foreach ($id in @('move-pledge', 'move-inspect')) {
    if (-not (Commit-Row $id)) { $ok = $false; break }
  }
  if ($ok) {
    $target = $null
    $nodes = Get-Nodes
    if (Find-Node $nodes 'move-petition') { $target = 'move-petition' }
    elseif (Find-Node $nodes 'move-copy') { $target = 'move-copy' }
    if (-not $target) {
      if (Ensure-Row 'move-petition') { $target = 'move-petition' }
      elseif (Ensure-Row 'move-copy') { $target = 'move-copy' }
    }
    if ($target) { Commit-Row $target | Out-Null } else { Note 'branch row NOT FOUND'; $ok = $false }
  }
  if ($ok) { Commit-Row 'move-appeal' | Out-Null }
  if ($ok) { Commit-Row 'move-private' | Out-Null }
  Start-Sleep -Seconds 2
  $ended = [bool](Find-Node (Get-Nodes) 'ending-title')
  Note ("campaign {0} : ended={1}" -f $Index, $ended)
  return $ended
}

try {
  # The measurement viewport is part of the condition, so pin it here instead of
  # trusting whatever a previous matrix run left behind.
  Invoke-Adb @('shell', 'wm', 'size', '720x1440') | Out-Null
  Invoke-Adb @('shell', 'wm', 'density', '320') | Out-Null
  Invoke-Adb @('shell', 'settings', 'put', 'system', 'font_scale', '1.0') | Out-Null
  Invoke-Adb @('logcat', '-G', '32M') | Out-Null
  Invoke-Adb @('logcat', '-c') | Out-Null
  Start-App

  for ($c = 1; $c -le $Campaigns; $c++) {
    # Cold means every campaign starts in a freshly launched process, so the
    # commit samples carry the same cold/warm split as the continue samples.
    if (-not $Warm) { Start-App } else { Go-Shelf }
    if (-not (Start-Campaign)) { Note ("campaign {0} : could not start" -f $c); continue }
    Play-Campaign $c | Out-Null
  }

  # One more campaign stays open after its first decision, so every continue
  # below lands on a page that still has something to do.
  Go-Shelf
  if (Start-Campaign) {
    Commit-Row 'move-pledge' | Out-Null
    Note 'left one campaign open for the continue samples'
  } else {
    Note 'could not open the campaign used for the continue samples'
  }

  $landed = 0
  for ($i = 1; $i -le $Continues; $i++) {
    if (-not $Warm) {
      Start-App
    } else {
      Go-Shelf
    }
    $node = Wait-Node 'harbor-continue' 20
    if (-not $node) { Note ("continue {0} : continue row NOT FOUND" -f $i); continue }
    Invoke-Tap $node | Out-Null
    Start-Sleep -Seconds 5
    if (Find-Node (Get-Nodes) 'harbor-home') { $landed += 1 }
    else { Note ("continue {0} : did not land on the story" -f $i) }
  }
  Note ("continues requested={0} landed={1}" -f $Continues, $landed)
} finally {
  foreach ($hog in $hogs) { if (-not $hog.HasExited) { $hog.Kill() } }
  Set-Content -LiteralPath (Join-Path $Out ($Label + '.route.txt')) -Value $log -Encoding UTF8
  $raw = Invoke-Adb @('logcat', '-d', '-v', 'threadtime', '-s', 'ReactNativeJS')
  Set-Content -LiteralPath (Join-Path $Out ($Label + '.logcat.txt')) -Value $raw -Encoding UTF8
}

$lineRe = [regex]'^\s*\d\d-\d\d\s+\d\d:\d\d:\d\d\.\d+\s+(\d+)\s+(\d+)\s+[VDIWEF]\s+(\S+?):\s?(.*)$'
$events = @()
foreach ($line in [regex]::Split(($raw | Out-String), '\r?\n')) {
  $m = $lineRe.Match($line)
  if (-not $m.Success) { continue }
  if ($m.Groups[3].Value -ne 'ReactNativeJS') { continue }
  $message = $m.Groups[4].Value
  if ($message -notmatch '\[startup-trace\] (\{.*\})') { continue }
  try {
    $entry = $Matches[1] | ConvertFrom-Json
    $events += [pscustomobject]@{
      Pid = [int]$m.Groups[1].Value
      Seq = [int]$entry.seq
      T = [double]$entry.t
      Name = [string]$entry.name
      Fields = $entry.fields
    }
  } catch { }
}

# A new process restarts both seq and t, so any backwards step starts a new run.
$runs = @()
$current = @()
$prevSeq = -1
$prevT = -1.0
foreach ($e in $events) {
  if ($current.Count -and ($e.Seq -le $prevSeq -or $e.T -lt $prevT)) {
    $runs += ,$current
    $current = @()
  }
  $current += $e
  $prevSeq = $e.Seq
  $prevT = $e.T
}
if ($current.Count) { $runs += ,$current }

$pairs = @()
foreach ($run in $runs) {
  for ($i = 0; $i -lt $run.Count; $i++) {
    if ($run[$i].Name -ne 'quay_open') { continue }
    for ($j = $i + 1; $j -lt $run.Count; $j++) {
      if ($run[$j].Name -ne 'quay_ready') { continue }
      if ($run[$j].T -lt $run[$i].T) { continue }
      $pairs += [pscustomobject]@{
        resume = [bool]$run[$i].Fields.resume
        deltaMs = [double]($run[$j].T - $run[$i].T)
        canPlay = [bool]$run[$j].Fields.canPlay
        step = $run[$j].Fields.step
      }
      break
    }
  }
}

$commitSamples = @($events | Where-Object { $_.Name -eq 'quay_result' -and $null -ne $_.Fields.elapsedMs } | ForEach-Object { [double]$_.Fields.elapsedMs })
$continuePairs = @($pairs | Where-Object { $_.resume })
$continueSamples = @($continuePairs | Where-Object { $_.canPlay } | ForEach-Object { $_.deltaMs })
$notPlayable = @($continuePairs | Where-Object { -not $_.canPlay }).Count

function Get-Stats($values) {
  $clean = @($values | Where-Object { $_ -ge 0 } | Sort-Object)
  if (-not $clean.Count) { return [pscustomobject]@{ n = 0; p50 = $null; p95 = $null; max = $null; min = $null } }
  $p50 = $clean[[Math]::Max(0, [int][Math]::Ceiling(0.50 * $clean.Count) - 1)]
  $p95 = $clean[[Math]::Max(0, [int][Math]::Ceiling(0.95 * $clean.Count) - 1)]
  return [pscustomobject]@{ n = $clean.Count; p50 = $p50; p95 = $p95; max = $clean[-1]; min = $clean[0] }
}

$counts = @{}
foreach ($e in $events) {
  if (-not $counts.ContainsKey($e.Name)) { $counts[$e.Name] = 0 }
  $counts[$e.Name] += 1
}

$package = (Invoke-Adb @('shell', 'dumpsys', 'package', 'com.shineword.app') | Out-String)
$versionName = if ($package -match 'versionName=([^\s]+)') { $Matches[1] } else { 'unknown' }
$versionCode = if ($package -match 'versionCode=(\d+)') { $Matches[1] } else { 'unknown' }

$result = [pscustomobject]@{
  label = $Label
  package = $versionName
  versionCode = $versionCode
  warm = [bool]$Warm
  stressed = [bool]$Stressed
  logicalProcessors = $logical
  hostLoadProcesses = $hogCount
  campaignsRequested = $Campaigns
  continuesRequested = $Continues
  commitsTapped = $commits
  traceEvents = $events.Count
  processRuns = $runs.Count
  eventCounts = $counts
  openPairs = $pairs.Count
  continuePairs = $continuePairs.Count
  continuePairsNotPlayable = $notPlayable
  commitToReadable = Get-Stats $commitSamples
  continueToPlayable = Get-Stats $continueSamples
  commitSamples = $commitSamples
  continueSamples = $continueSamples
  quayErrors = $counts['quay_error']
}
$result | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath (Join-Path $Out ($Label + '.json')) -Encoding UTF8
Write-Output ("{0}: package={1} commits n={2} p50={3} p95={4} max={5} | continues n={6} p50={7} p95={8} max={9} | notPlayable={10} errors={11} runs={12}" -f $Label, $versionName, $result.commitToReadable.n, $result.commitToReadable.p50, $result.commitToReadable.p95, $result.commitToReadable.max, $result.continueToPlayable.n, $result.continueToPlayable.p50, $result.continueToPlayable.p95, $result.continueToPlayable.max, $notPlayable, $result.quayErrors, $runs.Count)
