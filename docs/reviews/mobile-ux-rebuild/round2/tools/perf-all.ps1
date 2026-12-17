# Runs the four E1/E2 conditions for one package, one after another.
param(
  [string]$Prefix = 'post',
  [int]$Campaigns = 7,
  [int]$Continues = 32
)
$ErrorActionPreference = 'Stop'
$script = 'docs/reviews/mobile-ux-rebuild/round2/tools/perf.ps1'
$conditions = @(
  @{ label = "$Prefix-exclusive-cold"; warm = $false; stressed = $false },
  @{ label = "$Prefix-exclusive-warm"; warm = $true; stressed = $false },
  @{ label = "$Prefix-stressed-cold"; warm = $false; stressed = $true },
  @{ label = "$Prefix-stressed-warm"; warm = $true; stressed = $true }
)
foreach ($condition in $conditions) {
  $arguments = @('-NoProfile', '-File', $script, '-Label', $condition.label,
    '-Campaigns', "$Campaigns", '-Continues', "$Continues")
  if ($condition.warm) { $arguments += '-Warm' }
  if ($condition.stressed) { $arguments += '-Stressed' }
  Write-Host ("=== {0} ===" -f $condition.label)
  & pwsh @arguments
  if ($LASTEXITCODE -ne 0) { throw ("{0} failed with exit {1}" -f $condition.label, $LASTEXITCODE) }
  Start-Sleep -Seconds 45
}
Write-Host 'all conditions finished'
