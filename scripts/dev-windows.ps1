param(
  [ValidateSet('up','down','watch')][string]$Mode = 'up',
  [switch]$NoApp,
  [switch]$Production,
  [switch]$All,
  [int]$Port = 0
)
$ErrorActionPreference = 'Stop'
$projectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
Set-Location -LiteralPath $projectRoot
$statePath = Join-Path $projectRoot '.dev-windows-state.json'
$cachePath = Join-Path $projectRoot '.next'
$logRoot = Join-Path ([IO.Path]::GetTempPath()) 'mnw-local-dev'
[IO.Directory]::CreateDirectory($logRoot) | Out-Null

function Read-State {
  if (!(Test-Path -LiteralPath $statePath)) { return $null }
  try {
    $saved = Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
    if ($saved.Root -ne $projectRoot) { return $null }
    return $saved
  } catch { return $null }
}
function Owned-Process([int]$ProcessId) {
  $item = Get-CimInstance Win32_Process -Filter ("ProcessId = " + $ProcessId) -ErrorAction SilentlyContinue
  if (!$item -or $item.Name -ne 'node.exe') { return $null }
  $nextRoot = Join-Path $projectRoot 'node_modules\next\dist\'
  if (!$item.CommandLine -or $item.CommandLine.Replace('/','\').IndexOf($nextRoot,[StringComparison]::OrdinalIgnoreCase) -lt 0) { return $null }
  return $item
}
function Port-Owner([int]$Number) {
  $entry = Get-NetTCPConnection -LocalPort $Number -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($entry) { return [int]$entry.OwningProcess }
  return 0
}
function Current-Server {
  $saved = Read-State
  if (!$saved) { return $null }
  $process = Owned-Process ([int]$saved.Pid)
  if (!$process -or $process.CreationDate.ToUniversalTime().Ticks -ne [long]$saved.Created) { return $null }
  if ((Port-Owner ([int]$saved.Port)) -ne [int]$saved.Pid) { return $null }
  return $saved
}
function Clear-Cache {
  if (!(Test-Path -LiteralPath $cachePath)) { return }
  $resolved = (Resolve-Path -LiteralPath $cachePath).ProviderPath
  if ($resolved -ne (Join-Path $projectRoot '.next')) { throw 'Refused unexpected cache path' }
  $linked = Get-ChildItem -LiteralPath $cachePath -Recurse -Force -Attributes ReparsePoint -ErrorAction SilentlyContinue
  if ((Get-Item -LiteralPath $cachePath).Attributes -band [IO.FileAttributes]::ReparsePoint -or $linked) {
    Write-Output 'Cache contains linked paths; automatic clearing skipped'
    return
  }
  Remove-Item -LiteralPath $resolved -Recurse -Force
}
function Cache-Oversized {
  if (!(Test-Path -LiteralPath $cachePath)) { return $false }
  $bytes = (Get-ChildItem -LiteralPath $cachePath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum
  return $bytes -gt 4GB
}
function Stop-Server {
  $saved = Current-Server
  if ($saved) {
    Stop-Process -Id ([int]$saved.Pid) -ErrorAction SilentlyContinue
    Write-Output ("stopped  dev server on :" + $saved.Port)
  } else { Write-Output 'no owned dev server running' }
  Remove-Item -LiteralPath $statePath -Force -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath (Join-Path $projectRoot '.dev-port') -Force -ErrorAction SilentlyContinue
}
function Api-Ready {
  try {
    $result = Invoke-WebRequest -Uri 'http://127.0.0.1:54321/rest/v1/' -UseBasicParsing -TimeoutSec 3
    return $result.StatusCode -eq 200
  } catch {
    return $_.Exception.Response -and [int]$_.Exception.Response.StatusCode -eq 401
  }
}
function Start-Watchdog($Saved) {
  if ($Saved.WatchdogPid) {
    $watch = Get-CimInstance Win32_Process -Filter ("ProcessId = " + $Saved.WatchdogPid) -ErrorAction SilentlyContinue
    if ($watch -and $watch.CommandLine -and $watch.CommandLine.Contains($PSCommandPath)) { return }
  }
  $arguments = @('-NoProfile','-ExecutionPolicy','Bypass','-File',('"' + $PSCommandPath + '"'),'-Mode','watch')
  $watch = Start-Process -FilePath 'powershell.exe' -ArgumentList $arguments -WorkingDirectory $projectRoot -WindowStyle Hidden -PassThru
  $Saved | Add-Member -MemberType NoteProperty -Name WatchdogPid -Value $watch.Id -Force
  $Saved | ConvertTo-Json | Set-Content -LiteralPath $statePath -Encoding UTF8
}

if ($Mode -eq 'down') {
  Stop-Server
  if ($All) {
    $cli = Join-Path $projectRoot '.next/cache/carrier-audit-cli/package/bin/supabase.exe'
    if (Test-Path -LiteralPath $cli) { & $cli stop }
    else { & npx.cmd supabase stop }
    if ($LASTEXITCODE) { throw 'Local Supabase did not stop' }
  }
  exit 0
}
if ($Mode -eq 'watch') {
  $hot = 0
  $idle = 0
  $tick = 0
  $initial = Current-Server
  if (!$initial) { exit 0 }
  $previousCpu = (Get-Process -Id $initial.Pid).CPU
  $previousTime = [DateTime]::UtcNow
  while ($true) {
    Start-Sleep -Seconds 60
    $saved = Current-Server
    if (!$saved -or $saved.Pid -ne $initial.Pid -or $saved.Created -ne $initial.Created) { exit 0 }
    $process = Get-Process -Id $saved.Pid -ErrorAction SilentlyContinue
    if (!$process) { exit 0 }
    $now = [DateTime]::UtcNow
    $cpu = 100 * ($process.CPU - $previousCpu) / ($now - $previousTime).TotalSeconds
    $previousCpu = $process.CPU
    $previousTime = $now
    $connections = Get-NetTCPConnection -LocalPort $saved.Port -State Established -ErrorAction SilentlyContinue
    if ($connections) { $idle = 0 } else { $idle++ }
    if ($cpu -gt 300 -and !$connections) { $hot++ } else { $hot = 0 }
    $tick++
    $large = $tick % 10 -eq 0 -and (Cache-Oversized)
    if ($hot -ge 5 -or $idle -ge 45 -or $large) {
      Stop-Server
      if ($hot -ge 5 -or $large) { Clear-Cache }
      exit 0
    }
  }
}
docker info *> $null
if ($LASTEXITCODE) { throw 'Docker is unavailable; start Docker Desktop' }
Write-Output 'UP    docker'
if (!(Test-Path -LiteralPath '.env.local')) { throw '.env.local is missing' }
if (!(Select-String -LiteralPath '.env.local' -Pattern '^NEXT_PUBLIC_SUPABASE_URL=["'']?https?://(127\.0\.0\.1|localhost)(:|/)' -Quiet)) {
  throw 'Local Supabase URL required'
}
if (!(Api-Ready)) {
  $cli = Join-Path $projectRoot '.next/cache/carrier-audit-cli/package/bin/supabase.exe'
  if (Test-Path -LiteralPath $cli) { & $cli start *> (Join-Path $logRoot 'supabase.log') }
  else { & npx.cmd supabase start *> (Join-Path $logRoot 'supabase.log') }
  if ($LASTEXITCODE -or !(Api-Ready)) { throw 'Local Supabase did not start; inspect the local service log' }
}
Write-Output 'UP    supabase  http://127.0.0.1:54321'
Write-Output 'OK    .env.local'
if ($NoApp) { exit 0 }
$saved = Current-Server
$requestedMode = if ($Production) { 'start' } else { 'dev' }
if ($Production -and !(Test-Path -LiteralPath (Join-Path $projectRoot '.next/BUILD_ID'))) {
  throw 'Run the production build before starting build-serving mode'
}
if ($saved) {
  $savedMode = if ($saved.Mode) { $saved.Mode } else { 'dev' }
  if ($savedMode -ne $requestedMode) { throw 'Stop the owned server with scripts/dev-down.sh before changing its mode' }
}
if (!$saved) {
  if (!$Production -and (Cache-Oversized)) { Clear-Cache }
  $ports = 3000..3009
  if ($Port -gt 0) { $ports = @($Port) }
  elseif ($env:APP_PORT) { $ports = @([int]$env:APP_PORT) }
  $chosen = $null
  foreach ($candidate in $ports) {
    if (!(Port-Owner $candidate)) { $chosen = $candidate; break }
  }
  if (!$chosen) { throw 'No free app port in the requested range' }
  $node = (Get-Command node.exe).Source
  if ($Production) {
    $env:APP_URL = 'http://localhost:' + $chosen
    # Build-serving is still a local verification environment. It cannot enable
    # real integration delivery by inheriting hosting activation flags.
    $env:VERCEL_ENV = 'development'
    Remove-Item Env:VERCEL -ErrorAction SilentlyContinue
  }
  $next = Join-Path $projectRoot 'node_modules/next/dist/bin/next'
  $arguments = @(('"' + $next + '"'),$requestedMode,'--hostname','127.0.0.1','-p',[string]$chosen)
  $started = Start-Process -FilePath $node -ArgumentList $arguments -WorkingDirectory $projectRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $logRoot 'app.log') -RedirectStandardError (Join-Path $logRoot 'app-error.log')
  $ready = $false
  for ($attempt = 0; $attempt -lt 45; $attempt++) {
    Start-Sleep -Seconds 2
    $owner = Port-Owner $chosen
    $process = Owned-Process $owner
    if (!$process) { continue }
    try {
      $response = Invoke-WebRequest -Uri ("http://localhost:" + $chosen + "/login") -UseBasicParsing -TimeoutSec 5
      if ($response.StatusCode -eq 200) { $ready = $true; break }
    } catch { }
  }
  if (!$ready) {
    $process = Owned-Process $started.Id
    if ($process) { Stop-Process -Id $started.Id -ErrorAction SilentlyContinue }
    throw 'App startup failed; inspect the local app log'
  }
  $saved = [PSCustomObject]@{ Root = $projectRoot; Pid = $process.ProcessId; Created = $process.CreationDate.ToUniversalTime().Ticks; Port = $chosen; Mode = $requestedMode }
  $saved | ConvertTo-Json | Set-Content -LiteralPath $statePath -Encoding UTF8
}
Start-Watchdog $saved
Set-Content -LiteralPath (Join-Path $projectRoot '.dev-port') -Value $saved.Port
Write-Output ("UP    app       http://localhost:" + $saved.Port + "  (admin@seed.mnw - docs/TESTING.md)")

