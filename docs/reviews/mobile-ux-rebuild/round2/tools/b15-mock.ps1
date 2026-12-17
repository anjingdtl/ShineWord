# Round-2 B14 / B15 / U04 device attempt against the local mock endpoint.
#
# No paid model is involved: the saved endpoint is pointed at a loopback mock
# through the real model page, the imported synthetic save is opened from
# 所有进度, and every request the app makes is logged by the mock with its
# kind, role and attempt id. The API key typed here is a placeholder for the
# loopback mock, never a real credential.
param(
  [string]$Serial = 'emulator-5556',
  [string]$Out = 'docs/reviews/mobile-ux-rebuild/round2/evidence/b15',
  [string]$MockLog = 'test-logs/round2-b15/mock-requests.jsonl',
  [int]$Port = 18591,
  [string]$CampaignTitle = '青石巷的威胁（导入）',
  [switch]$HoldPhase,
  [switch]$ProfileOnly,
  [switch]$SkipProfile
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'devlib.ps1')
Set-Serial $Serial
New-Item -ItemType Directory -Force -Path $Out | Out-Null
New-Item -ItemType Directory -Force -Path (Split-Path -Parent $MockLog) | Out-Null
$script:log = @()
$script:result = [ordered]@{}
$script:mock = $null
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
function Node-Info([string]$id, [int]$ScreenPx = 1440) {
  $nodes = Get-Nodes
  $node = $nodes | Where-Object { $_.Id -eq $id -and $_.Box -and $_.Box[3] -gt $_.Box[1] } | Select-Object -First 1
  if (-not $node) { return [ordered]@{ found = $false; top = $null; bottom = $null; visible = $false } }
  $top = [int]$node.Box[1]; $bottom = [int]$node.Box[3]
  return [ordered]@{ found = $true; top = $top; bottom = $bottom; visible = ($top -ge 0 -and $bottom -le $ScreenPx) }
}
function Get-KeyboardShown {
  $out = (Invoke-Adb @('shell', 'dumpsys', 'input_method') | Out-String)
  if ($out -match 'mInputShown=(\w+)') { return $Matches[1] }
  return 'unknown'
}
function Close-Keyboard {
  if ((Get-KeyboardShown) -eq 'true') {
    Invoke-Adb @('shell', 'input', 'keyevent', '4') | Out-Null
    Start-Sleep -Milliseconds 900
    return $true
  }
  return $false
}
function Tap-Id([string]$id, [int]$Tries = 30) {
  for ($i = 0; $i -lt $Tries; $i++) {
    $node = (OnScreen (Get-Nodes)) | Where-Object { $_.Id -eq $id } | Select-Object -First 1
    if ($node) { Invoke-Tap $node | Out-Null; return $true }
    Invoke-Adb @('shell', 'input', 'swipe', '700', '1200', '700', '250', '450') | Out-Null
    Start-Sleep -Milliseconds 800
  }
  Note ('tap ' + $id + ' = NOT FOUND after ' + $Tries + ' scrolls')
  return $false
}
function Tap-Label([string]$label, [int]$Tries = 30) {
  for ($i = 0; $i -lt $Tries; $i++) {
    $hit = Find-Text (OnScreen (Get-Nodes)) $label
    if ($hit) { Invoke-Tap $hit | Out-Null; return $true }
    Invoke-Adb @('shell', 'input', 'swipe', '700', '1200', '700', '250', '450') | Out-Null
    Start-Sleep -Milliseconds 800
  }
  Note ('label ' + $label + ' = NOT FOUND after ' + $Tries + ' scrolls')
  return $false
}
function Fill-Field([string]$id, [string]$value) {
  if (-not (Tap-Id $id 30)) { return $false }
  Start-Sleep -Milliseconds 900
  Invoke-Adb @('shell', 'input', 'text', $value) | Out-Null
  Start-Sleep -Milliseconds 1000
  Close-Keyboard | Out-Null
  return $true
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
function Press-Back([int]$Times = 1) {
  for ($i = 0; $i -lt $Times; $i++) {
    Invoke-Adb @('shell', 'input', 'keyevent', '4') | Out-Null
    Start-Sleep -Milliseconds 1500
  }
}
function Scroll-Top {
  for ($i = 0; $i -lt 30; $i++) {
    Invoke-Adb @('shell', 'input', 'swipe', '700', '300', '700', '1250', '300') | Out-Null
    Start-Sleep -Milliseconds 400
  }
  Start-Sleep -Milliseconds 600
}

function Start-Mock([bool]$Hold) {
  if ($script:mock -and -not $script:mock.HasExited) { $script:mock.Kill(); Start-Sleep -Seconds 1 }
  if ($Hold) { $env:PHASE95_HOLD_NARRATOR = '1' } else { Remove-Item Env:PHASE95_HOLD_NARRATOR -ErrorAction SilentlyContinue }
  $env:PHASE95_MOCK_PORT = "$Port"
  $script:mock = Start-Process -FilePath node -ArgumentList @('tests/helpers/phase95LocalMockServer.cjs', $MockLog) -PassThru -WindowStyle Hidden
  for ($i = 0; $i -lt 20; $i++) {
    try {
      $health = Invoke-WebRequest -Uri ("http://127.0.0.1:{0}/health" -f $Port) -UseBasicParsing -TimeoutSec 2
      if ($health.StatusCode -eq 200) { Note ('mock up, hold=' + $Hold); return $true }
    } catch { }
    Start-Sleep -Milliseconds 700
  }
  Note 'mock did not answer /health'
  return $false
}
function Stop-Mock {
  if ($script:mock -and -not $script:mock.HasExited) { $script:mock.Kill() }
  Invoke-Adb @('reverse', '--remove', "tcp:$Port") 2>$null | Out-Null
}
function Get-MockSummary {
  if (-not (Test-Path -LiteralPath $MockLog)) { return [ordered]@{ lines = 0; kinds = @{}; roles = @{}; statuses = @{} } }
  $lines = @(Get-Content -LiteralPath $MockLog)
  $kinds = @{}
  $roles = @{}
  $statuses = @{}
  foreach ($line in $lines) {
    try { $entry = $line | ConvertFrom-Json } catch { continue }
    if (-not $entry.requestKind) { continue }
    $k = [string]$entry.requestKind; $r = [string]$entry.role; $s = [string]$entry.status
    if (-not $kinds.ContainsKey($k)) { $kinds[$k] = 0 }; $kinds[$k] += 1
    if (-not $roles.ContainsKey($r)) { $roles[$r] = 0 }; $roles[$r] += 1
    if (-not $statuses.ContainsKey($s)) { $statuses[$s] = 0 }; $statuses[$s] += 1
  }
  return [ordered]@{ lines = $lines.Count; kinds = $kinds; roles = $roles; statuses = $statuses }
}
function Save-Result([string]$name) {
  $script:result | ConvertTo-Json -Depth 10 | Set-Content -LiteralPath (Join-Path $Out $name) -Encoding UTF8
}

if (-not (Start-Mock $false)) { throw 'mock server unavailable' }
Invoke-Adb @('reverse', "tcp:$Port", "tcp:$Port") | Out-Null
Invoke-Adb @('shell', 'wm', 'size', '720x1440') | Out-Null
Invoke-Adb @('shell', 'wm', 'density', '320') | Out-Null
Invoke-Adb @('shell', 'settings', 'put', 'system', 'font_scale', '1.0') | Out-Null
Start-App

Note '--- stage A: point a new saved connection at the loopback mock'
$script:result.profile = [ordered]@{}
if ($SkipProfile) {
  Note 'profile stage skipped (saved connection already present)'
  $script:result.profile = [ordered]@{ skipped = $true }
} elseif (Go-Tab '我的') {
  if (Tap-Id 'settings-model' 8) {
    Start-Sleep -Seconds 4
    $nodes = Get-Nodes
    Note ('model page before: ' + (Get-Texts $nodes))
    $script:result.profile.before = Get-Texts $nodes
    Save-Shot (Join-Path $Out '01-model-before.png') | Out-Null
    Scroll-Top
    if (Tap-Id 'profile-add' 4) { Start-Sleep -Seconds 2 }
    Fill-Field 'profile-name' 'round2-mock' | Out-Null
    Fill-Field 'profile-endpoint' ("http://127.0.0.1:{0}/v1" -f $Port) | Out-Null
    Fill-Field 'profile-model' 'local-mock-model' | Out-Null
    Close-Keyboard | Out-Null
    if (Tap-Id 'profile-advanced-toggle' 10) { Start-Sleep -Seconds 2 }
    Fill-Field 'profile-context-window' '128000' | Out-Null
    Fill-Field 'profile-max-output' '8192' | Out-Null
    Close-Keyboard | Out-Null
    $null = Tap-Label '端点不支持' 8
    Start-Sleep -Seconds 1
    Fill-Field 'profile-apikey' 'mock-not-a-real-key' | Out-Null
    Close-Keyboard | Out-Null
    Start-Sleep -Seconds 1
    Save-Shot (Join-Path $Out '02-form-filled.png') | Out-Null
    if (Tap-Label '保存并返回' 20) {
      Start-Sleep -Seconds 4
      $nodes = Get-Nodes
      Save-Shot (Join-Path $Out '03-after-save-tap.png') | Out-Null
      $afterTap = Get-Texts $nodes
      Note ('after save tap: ' + $afterTap)
      $script:result.profile.afterSaveTap = $afterTap
      $recover = Find-Node $nodes 'profile-recover-confirm'
      if ($recover) {
        Note 'recovery prompt appeared for the damaged record'
        $script:result.profile.recoveryPrompt = $true
        if (Tap-Id 'profile-recover-confirm' 6) {
          Start-Sleep -Seconds 8
          $nodes = Get-Nodes
          Save-Shot (Join-Path $Out '04-after-recovery.png') | Out-Null
          Note ('after recovery: ' + (Get-Texts $nodes))
          $script:result.profile.afterRecovery = Get-Texts $nodes
        }
      }
      $script:result.profile.mock = Get-MockSummary
    }
  } else { Note 'settings-model NOT FOUND' }
} else { Note 'profile tab NOT FOUND' }

if ($ProfileOnly) {
  Save-Result 'b15-profile.json'
  Set-Content -LiteralPath (Join-Path $Out 'b15-mock.log') -Value $script:log -Encoding UTF8
  Stop-Mock
  Write-Host 'stopped after profile'
  exit 0
}

Note '--- stage B: open the imported online campaign'
$script:result.open = [ordered]@{}
$null = Go-Tab '冒险'
Start-Sleep -Seconds 3
if (Tap-Id 'campaigns-all-progress' 8) {
  Start-Sleep -Seconds 5
  Scroll-Top
  $opened = $false
  for ($i = 0; $i -lt 40 -and -not $opened; $i++) {
    $nodes = OnScreen (Get-Nodes)
    $title = $nodes | Where-Object { $_.Text -like ('*' + $CampaignTitle + '*') } | Select-Object -First 1
    if ($title) {
      $below = $nodes | Where-Object { $_.Id -like 'branch-continue-*' -and $_.Box[1] -ge $title.Box[3] } | Sort-Object { $_.Box[1] } | Select-Object -First 1
      if ($below) {
        Note ('online campaign title on screen, tapping ' + $below.Id)
        Save-Shot (Join-Path $Out '05-all-progress.png') | Out-Null
        Invoke-Tap $below | Out-Null
        $opened = $true
        break
      }
    }
    Invoke-Adb @('shell', 'input', 'swipe', '700', '1250', '700', '350', '450') | Out-Null
    Start-Sleep -Milliseconds 800
  }
  $script:result.open.found = $opened
  Start-Sleep -Seconds 12
  $nodes = Get-Nodes
  Save-Shot (Join-Path $Out '06-online-page.png') | Out-Null
  $script:result.open.texts = Get-Texts $nodes
  $script:result.open.composer = Count-Id $nodes 'play-composer'
  $script:result.open.submit = Count-Id $nodes 'play-submit'
  Note ('online page: composer={0} submit={1} texts={2}' -f $script:result.open.composer, $script:result.open.submit, $script:result.open.texts)
  $script:result.open.mock = Get-MockSummary
} else { Note 'campaigns-all-progress NOT FOUND' }

Note '--- stage C: the composer with the keyboard up (U04 on device)'
$script:result.composer = [ordered]@{}
$nodes = Get-Nodes
if (-not (Count-Id $nodes 'play-composer')) {
  # In a normal online turn the composer only exists while editing; the entry
  # is the 「自己写」 button (play-write).
  if (Tap-Id 'play-write' 12) {
    Start-Sleep -Seconds 3
    $nodes = Get-Nodes
    Note ('opened the composer with play-write: composer=' + (Count-Id $nodes 'play-composer'))
  }
}
if (-not (Count-Id $nodes 'play-composer')) {
  Note 'no composer on this page; stopping the turn stages'
  Save-Result 'b15-mock.json'
  Set-Content -LiteralPath (Join-Path $Out 'b15-mock.log') -Value $script:log -Encoding UTF8
  Stop-Mock
  Write-Host 'no composer; stopped'
  exit 0
}
$script:result.composer.before = [ordered]@{ composer = (Count-Id $nodes 'play-composer'); submit = (Count-Id $nodes 'play-submit'); keyboard = (Get-KeyboardShown); composerBox = (Node-Info 'play-composer'); submitBox = (Node-Info 'play-submit') }
if (Tap-Id 'play-composer' 8) {
  Start-Sleep -Seconds 3
  $nodes = Get-Nodes
  $script:result.composer.keyboardUp = [ordered]@{ composer = (Count-Id $nodes 'play-composer'); submit = (Count-Id $nodes 'play-submit'); keyboard = (Get-KeyboardShown); composerBox = (Node-Info 'play-composer'); submitBox = (Node-Info 'play-submit') }
  Note ('composer keyboard up: ' + ($script:result.composer.keyboardUp | ConvertTo-Json -Compress -Depth 5))
  Save-Shot (Join-Path $Out '07-composer-keyboard.png') | Out-Null
  Invoke-Adb @('shell', 'input', 'text', 'survey') | Out-Null
  Start-Sleep -Seconds 2
  $nodes = Get-Nodes
  $script:result.composer.typed = Get-Texts $nodes
  Save-Shot (Join-Path $Out '08-composer-typed.png') | Out-Null
  Close-Keyboard | Out-Null
  Start-Sleep -Seconds 2
  $nodes = Get-Nodes
  $script:result.composer.keyboardDown = [ordered]@{ composer = (Count-Id $nodes 'play-composer'); submit = (Count-Id $nodes 'play-submit'); keyboard = (Get-KeyboardShown); typedKept = ((Get-Texts $nodes) -like '*survey*'); composerBox = (Node-Info 'play-composer'); submitBox = (Node-Info 'play-submit') }
  Note ('composer keyboard down: ' + ($script:result.composer.keyboardDown | ConvertTo-Json -Compress -Depth 5))
  Save-Shot (Join-Path $Out '09-composer-keyboard-down.png') | Out-Null
}

Note '--- stage D: one real turn against the mock'
$script:result.turn = [ordered]@{}
$script:result.turn.before = Get-Texts (Get-Nodes)
$script:result.turn.submitBox = Node-Info 'play-submit'
if (Tap-Id 'play-submit' 4) {
  Start-Sleep -Seconds 35
  $nodes = Get-Nodes
  Save-Shot (Join-Path $Out '10-after-turn.png') | Out-Null
  $script:result.turn.after = Get-Texts $nodes
  Note ('after turn: ' + $script:result.turn.after)
} else { Note 'play-submit NOT FOUND' }
$script:result.turn.mock = Get-MockSummary
Note ('mock after turn: ' + ($script:result.turn.mock | ConvertTo-Json -Compress))

Note '--- stage E: force-stop and reopen without a re-roll'
$script:result.restart = [ordered]@{}
Start-App
Start-Sleep -Seconds 4
$nodes = Get-Nodes
Save-Shot (Join-Path $Out '11-after-restart.png') | Out-Null
$script:result.restart.texts = Get-Texts $nodes
Note ('after restart: ' + $script:result.restart.texts)
$script:result.restart.mock = Get-MockSummary
# Reopen the same campaign from the home card or from 所有进度.
$reopened = $false
if (Tap-Id 'harbor-continue' 3) { Start-Sleep -Seconds 10; $reopened = $true }
if (-not $reopened) {
  if (Tap-Id 'campaigns-all-progress' 8) {
    Start-Sleep -Seconds 5
    Scroll-Top
    for ($i = 0; $i -lt 40 -and -not $reopened; $i++) {
      $nodes2 = OnScreen (Get-Nodes)
      $title2 = $nodes2 | Where-Object { $_.Text -like ('*' + $CampaignTitle + '*') } | Select-Object -First 1
      if ($title2) {
        $below2 = $nodes2 | Where-Object { $_.Id -like 'branch-continue-*' -and $_.Box[1] -ge $title2.Box[3] } | Sort-Object { $_.Box[1] } | Select-Object -First 1
        if ($below2) { Invoke-Tap $below2 | Out-Null; $reopened = $true; break }
      }
      Invoke-Adb @('shell', 'input', 'swipe', '700', '1250', '700', '350', '450') | Out-Null
      Start-Sleep -Milliseconds 800
    }
  }
  if ($reopened) { Start-Sleep -Seconds 10 }
}
$nodes = Get-Nodes
Save-Shot (Join-Path $Out '12-after-restart-open.png') | Out-Null
$script:result.restart.reopened = $reopened
$script:result.restart.reopenedTexts = Get-Texts $nodes
$script:result.restart.recoverBanner = [ordered]@{ turn = (Count-Id $nodes 'play-recover-turn'); later = (Count-Id $nodes 'play-recover-later'); composer = (Count-Id $nodes 'play-composer') }
$script:result.restart.mockAfterOpen = Get-MockSummary
Note ('reopened: ' + $reopened + ' banner=' + ($script:result.restart.recoverBanner | ConvertTo-Json -Compress) + ' mock=' + ($script:result.restart.mockAfterOpen | ConvertTo-Json -Compress))
Note ('reopened texts: ' + $script:result.restart.reopenedTexts)

if ($HoldPhase) {
  Note '--- stage F: narrator held, force-stop mid-flight, no automatic replay'
  $script:result.hold = [ordered]@{}
  if (Start-Mock $true) {
    if (Tap-Id 'play-write' 10) {
      Start-Sleep -Seconds 2
      if (Tap-Id 'play-composer' 8) {
        Start-Sleep -Seconds 2
        Invoke-Adb @('shell', 'input', 'text', 'checkalley') | Out-Null
        Start-Sleep -Seconds 2
        Close-Keyboard | Out-Null
        Start-Sleep -Seconds 2
        $script:result.hold.submitBox = Node-Info 'play-submit'
        $script:result.hold.mockBefore = Get-MockSummary
        if (Tap-Id 'play-submit' 4) {
          Start-Sleep -Seconds 15
          $nodes = Get-Nodes
          Save-Shot (Join-Path $Out '13-held.png') | Out-Null
          $script:result.hold.heldTexts = Get-Texts $nodes
          $script:result.hold.mockWhileHeld = Get-MockSummary
          Note ('while held: ' + $script:result.hold.heldTexts)
          Note ('while held mock: ' + ($script:result.hold.mockWhileHeld | ConvertTo-Json -Compress))
          Invoke-Adb @('shell', 'am', 'force-stop', 'com.shineword.app') | Out-Null
          Start-Sleep -Seconds 4
          Start-App
          Start-Sleep -Seconds 4
          $reopened2 = $false
          if (Tap-Id 'harbor-continue' 3) { Start-Sleep -Seconds 10; $reopened2 = $true }
          if (-not $reopened2) {
            if (Tap-Id 'campaigns-all-progress' 8) {
              Start-Sleep -Seconds 5
              Scroll-Top
              for ($i = 0; $i -lt 40 -and -not $reopened2; $i++) {
                $nodes3 = OnScreen (Get-Nodes)
                $title3 = $nodes3 | Where-Object { $_.Text -like ('*' + $CampaignTitle + '*') } | Select-Object -First 1
                if ($title3) {
                  $below3 = $nodes3 | Where-Object { $_.Id -like 'branch-continue-*' -and $_.Box[1] -ge $title3.Box[3] } | Sort-Object { $_.Box[1] } | Select-Object -First 1
                  if ($below3) { Invoke-Tap $below3 | Out-Null; $reopened2 = $true; break }
                }
                Invoke-Adb @('shell', 'input', 'swipe', '700', '1250', '700', '350', '450') | Out-Null
                Start-Sleep -Milliseconds 800
              }
            }
            if ($reopened2) { Start-Sleep -Seconds 10 }
          }
          $nodes = Get-Nodes
          Save-Shot (Join-Path $Out '14-after-kill.png') | Out-Null
          $script:result.hold.reopened = $reopened2
          $script:result.hold.afterKillTexts = Get-Texts $nodes
          $script:result.hold.afterKillBanner = [ordered]@{ turn = (Count-Id $nodes 'play-recover-turn'); later = (Count-Id $nodes 'play-recover-later'); composer = (Count-Id $nodes 'play-composer') }
          $script:result.hold.mockAfterKill = Get-MockSummary
          Note ('after kill banner=' + ($script:result.hold.afterKillBanner | ConvertTo-Json -Compress) + ' mock=' + ($script:result.hold.mockAfterKill | ConvertTo-Json -Compress))
          Note ('after kill texts: ' + $script:result.hold.afterKillTexts)
          Start-Sleep -Seconds 30
          $script:result.hold.mockAfterWait = Get-MockSummary
          Note ('mock after 30s wait: ' + ($script:result.hold.mockAfterWait | ConvertTo-Json -Compress))
        } else { Note 'stage F play-submit NOT FOUND' }
      } else { Note 'stage F play-composer NOT FOUND' }
    } else { Note 'stage F play-write NOT FOUND' }
  }
}

Save-Result 'b15-mock.json'
Set-Content -LiteralPath (Join-Path $Out 'b15-mock.log') -Value $script:log -Encoding UTF8
Stop-Mock
Write-Host 'b15 mock attempt written'
