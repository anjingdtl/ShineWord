# Shared device helpers for the round-2 evidence scripts (isolated ShineQA instance).
$script:Serial = 'emulator-5556'

function Set-Serial([string]$value) { $script:Serial = $value }

function Invoke-Adb([string[]]$Arguments) {
  & adb -s $script:Serial @Arguments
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
    $nodes += [pscustomobject]@{
      Id = $id; Desc = $desc; Text = $value; Box = $box
      Clickable = ($line -match 'clickable="true"')
    }
  }
  return $nodes
}

function Show-Bounds($node) {
  if ($null -eq $node -or $null -eq $node.Box) { return 'NOT FOUND' }
  $b = $node.Box
  return ("{0} {1} {2} {3} (w={4} h={5})" -f $b[0], $b[1], $b[2], $b[3], ($b[2] - $b[0]), ($b[3] - $b[1]))
}

function Find-Node($nodes, [string]$id) {
  return $nodes | Where-Object { $_.Id -eq $id -and $_.Box -and $_.Box[3] -gt $_.Box[1] } | Select-Object -First 1
}

function Invoke-Tap($node) {
  if ($null -eq $node -or $null -eq $node.Box) { return $false }
  $x = [int](($node.Box[0] + $node.Box[2]) / 2)
  $y = [int](($node.Box[1] + $node.Box[3]) / 2)
  Invoke-Adb @('shell', 'input', 'tap', "$x", "$y") | Out-Null
  return $true
}

function Invoke-TapId([string]$id) {
  $node = Find-Node (Get-Nodes) $id
  if (-not (Invoke-Tap $node)) { return "tap $id = NOT FOUND" }
  return "tap $id"
}

function Save-Shot([string]$target) {
  $remote = '/sdcard/round2-shot.png'
  Invoke-Adb @('shell', 'screencap', '-p', $remote) | Out-Null
  Invoke-Adb @('pull', $remote, $target) 2>&1 | Out-Null
  Invoke-Adb @('shell', 'rm', $remote) | Out-Null
  return "shot $target"
}

function Start-App {
  Invoke-Adb @('shell', 'am', 'force-stop', 'com.shineword.app') | Out-Null
  # monkey proved unreliable while a file picker was still on the stack, so the
  # activity is started directly and the focus is verified before continuing.
  Invoke-Adb @('shell', 'am', 'start', '-n', 'com.shineword.app/.MainActivity') 2>&1 | Out-Null
  for ($i = 0; $i -lt 6; $i++) {
    Start-Sleep -Seconds 2
    $focus = (Invoke-Adb @('shell', 'dumpsys', 'window') | Out-String)
    if ($focus -match 'mCurrentFocus=.*com\.shineword\.app') { break }
    Invoke-Adb @('shell', 'am', 'start', '-n', 'com.shineword.app/.MainActivity') 2>&1 | Out-Null
  }
  Start-Sleep -Seconds 3
}

# Plays the open story to its ending: tap the first offered row, confirm when asked.
function Invoke-Route([int]$MaxSteps = 14, [string]$Log = '') {
  $steps = 0
  while ($steps -lt $MaxSteps) {
    $nodes = Get-Nodes
    $rows = @($nodes | Where-Object { $_.Id -like 'move-*' -and $_.Clickable -and $_.Box -and $_.Box[3] -gt $_.Box[1] })
    if (-not $rows.Count) { $line = "route: no moves left after $steps steps"; Write-Output $line; if ($Log) { Add-Content -LiteralPath $Log -Value $line -Encoding UTF8 }; return $steps }
    $row = $rows[0]
    Invoke-Tap $row | Out-Null
    Start-Sleep -Milliseconds 1500
    $confirm = $null
    for ($try = 0; $try -lt 4; $try++) {
      $after = Get-Nodes
      $confirm = Find-Node $after 'harbor-confirm'
      if ($confirm) { break }
      $expanded = @($after | Where-Object { $_.Id -eq $row.Id -and $_.Desc -like '*已展开*' }).Count -gt 0
      if (-not $expanded) { break }
      Invoke-Adb @('shell', 'input', 'swipe', '360', '1000', '360', '450', '300') | Out-Null
      Start-Sleep -Milliseconds 700
    }
    if ($confirm) {
      Start-Sleep -Milliseconds 500
      Invoke-Tap $confirm | Out-Null
      $line = "route: commit $($row.Id)"
    } else {
      $line = "route: direct $($row.Id)"
    }
    Write-Output $line
    if ($Log) { Add-Content -LiteralPath $Log -Value $line -Encoding UTF8 }
    Start-Sleep -Milliseconds 3500
    $steps += 1
  }
  return $steps
}
