# Round-2 device driver for the isolated ShineQA instance.
# Usage: pwsh -NoProfile -File device.ps1 -Batch steps.txt [-Serial emulator-5556]
# Batch lines: ids | desc | bounds <id> | tap <id> | tapxy <x> <y> | text <ascii> |
#              swipe <x1> <y1> <x2> <y2> [ms] | shot <path> | back | sleep <seconds> | dump
param(
  [string]$Batch,
  [string]$Serial = 'emulator-5556'
)

$ErrorActionPreference = 'Stop'

function Invoke-Adb([string[]]$Arguments) {
  & adb -s $Serial @Arguments
}

function Get-Nodes {
  $xml = Invoke-Adb @('exec-out', 'uiautomator', 'dump', '/dev/tty') 2>$null
  $text = ($xml | Out-String)
  $nodes = @()
  foreach ($match in [regex]::Matches($text, '<node[^>]*>')) {
    $line = $match.Value
    $id = if ($line -match 'resource-id="([^"]*)"') { $Matches[1] } else { '' }
    $desc = if ($line -match 'content-desc="([^"]*)"') { $Matches[1] } else { '' }
    $value = if ($line -match ' text="([^"]*)"') { $Matches[1] } else { '' }
    $box = $null
    if ($line -match 'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"') {
      $box = @([int]$Matches[1], [int]$Matches[2], [int]$Matches[3], [int]$Matches[4])
    }
    $clickable = $line -match 'clickable="true"'
    $nodes += [pscustomobject]@{ Id = $id; Desc = $desc; Text = $value; Box = $box; Clickable = $clickable }
  }
  return $nodes
}

function Show-Bounds($node) {
  if ($null -eq $node -or $null -eq $node.Box) { return 'NOT FOUND' }
  $b = $node.Box
  $w = $b[2] - $b[0]; $h = $b[3] - $b[1]
  return ("{0} {1} {2} {3} (w={4} h={5})" -f $b[0], $b[1], $b[2], $b[3], $w, $h)
}

foreach ($raw in Get-Content -LiteralPath $Batch -Encoding UTF8) {
  $line = $raw.Trim()
  if (-not $line -or $line.StartsWith('#')) { continue }
  $parts = $line -split '\s+'
  $command = $parts[0]
  switch ($command) {
    'ids' {
      $nodes = Get-Nodes
      ($nodes | Where-Object { $_.Id -and -not $_.Id.StartsWith('android:') } | ForEach-Object { $_.Id } | Sort-Object -Unique) -join ', '
    }
    'desc' {
      $nodes = Get-Nodes
      ($nodes | Where-Object { $_.Desc } | ForEach-Object { $_.Desc } | Select-Object -First 40) -join ' | '
    }
    'bounds' {
      $node = Get-Nodes | Where-Object { $_.Id -eq $parts[1] } | Select-Object -First 1
      "{0} = {1}" -f $parts[1], (Show-Bounds $node)
    }
    'countid' {
      $count = @(Get-Nodes | Where-Object { $_.Id -like "$($parts[1])*" }).Count
      "count {0} = {1}" -f $parts[1], $count
    }
    'tapdesc' {
      $node = Get-Nodes | Where-Object { $_.Desc -like "*$($parts[1])*" -and $_.Box -and $_.Box[3] -gt $_.Box[1] } | Select-Object -First 1
      if ($null -eq $node) { "tap desc {0} = NOT FOUND" -f $parts[1]; continue }
      $x = [int](($node.Box[0] + $node.Box[2]) / 2)
      $y = [int](($node.Box[1] + $node.Box[3]) / 2)
      Invoke-Adb @('shell', 'input', 'tap', "$x", "$y") | Out-Null
      "tap desc {0} @ {1},{2}" -f $parts[1], $x, $y
    }
    'tapscroll' {
      $node = $null
      for ($i = 0; $i -lt 6; $i++) {
        $node = Get-Nodes | Where-Object { $_.Id -eq $parts[1] -and $_.Box -and $_.Box[3] -gt $_.Box[1] -and $_.Box[3] -le 1380 } | Select-Object -First 1
        if ($node) { break }
        Invoke-Adb @('shell', 'input', 'swipe', '360', '1000', '360', '450', '300') | Out-Null
        Start-Sleep -Milliseconds 700
      }
      if (-not $node) { "tapscroll {0} = NOT FOUND" -f $parts[1]; continue }
      $x = [int](($node.Box[0] + $node.Box[2]) / 2)
      $y = [int](($node.Box[1] + $node.Box[3]) / 2)
      Invoke-Adb @('shell', 'input', 'tap', "$x", "$y") | Out-Null
      "tapscroll {0} @ {1},{2}" -f $parts[1], $x, $y
    }
    'tapdescscroll' {
      $node = $null
      for ($i = 0; $i -lt 6; $i++) {
        $node = Get-Nodes | Where-Object { $_.Desc -like "*$($parts[1])*" -and $_.Box -and $_.Box[3] -gt $_.Box[1] -and $_.Box[3] -le 1380 } | Select-Object -First 1
        if ($node) { break }
        Invoke-Adb @('shell', 'input', 'swipe', '360', '1000', '360', '450', '300') | Out-Null
        Start-Sleep -Milliseconds 700
      }
      if (-not $node) { "tapdescscroll {0} = NOT FOUND" -f $parts[1]; continue }
      $x = [int](($node.Box[0] + $node.Box[2]) / 2)
      $y = [int](($node.Box[1] + $node.Box[3]) / 2)
      Invoke-Adb @('shell', 'input', 'tap', "$x", "$y") | Out-Null
      "tapdescscroll {0} @ {1},{2}" -f $parts[1], $x, $y
    }
    'boundsdesc' {
      $node = Get-Nodes | Where-Object { $_.Desc -eq $parts[1] } | Select-Object -First 1
      "{0} = {1}" -f $parts[1], (Show-Bounds $node)
    }
    'tap' {
      $node = Get-Nodes | Where-Object { $_.Id -eq $parts[1] } | Select-Object -First 1
      if ($null -eq $node -or $null -eq $node.Box) { "tap {0} = NOT FOUND" -f $parts[1]; continue }
      $x = [int](($node.Box[0] + $node.Box[2]) / 2)
      $y = [int](($node.Box[1] + $node.Box[3]) / 2)
      Invoke-Adb @('shell', 'input', 'tap', "$x", "$y") | Out-Null
      "tap {0} @ {1},{2}" -f $parts[1], $x, $y
    }
    'tapxy' { Invoke-Adb @('shell', 'input', 'tap', $parts[1], $parts[2]) | Out-Null; "tap xy {0},{1}" -f $parts[1], $parts[2] }
    'text' { Invoke-Adb @('shell', 'input', 'text', $parts[1]) | Out-Null; "text {0}" -f $parts[1] }
    'swipe' {
      $ms = if ($parts.Count -ge 6) { $parts[5] } else { '300' }
      Invoke-Adb @('shell', 'input', 'swipe', $parts[1], $parts[2], $parts[3], $parts[4], $ms) | Out-Null
      "swipe {0},{1} -> {2},{3}" -f $parts[1], $parts[2], $parts[3], $parts[4]
    }
    'shot' {
      $target = $parts[1]
      $remote = '/sdcard/round2-shot.png'
      Invoke-Adb @('shell', 'screencap', '-p', $remote) | Out-Null
      Invoke-Adb @('pull', $remote, $target) | Out-Null
      Invoke-Adb @('shell', 'rm', $remote) | Out-Null
      "shot {0}" -f $target
    }
    'back' { Invoke-Adb @('shell', 'input', 'keyevent', '4') | Out-Null; 'back' }
    'sleep' { Start-Sleep -Seconds ([int]$parts[1]); "sleep {0}" -f $parts[1] }
    'dump' { (Get-Nodes | ForEach-Object { "{0} | {1} | {2} | {3}" -f $_.Id, $_.Desc, $_.Text, (Show-Bounds $_) }) -join [Environment]::NewLine }
    'texts' { ((Get-Nodes | Where-Object { $_.Text }) | ForEach-Object { $_.Text }) -join ' / ' }
    default { "unknown command: $line" }
  }
}
