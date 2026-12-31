param([ValidateRange(10000,60000)][int]$ApiPort = 17321)
$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
Set-Location -LiteralPath $root
$cli = Join-Path $root '.next/cache/carrier-audit-cli/package/bin/supabase.exe'
if (!(Test-Path -LiteralPath $cli)) { throw 'Official local Supabase CLI is required at .next/cache/carrier-audit-cli/package/bin/supabase.exe' }
$project = 'audit-' + [Guid]::NewGuid().ToString('N').Substring(0,12)
$target = Join-Path $root ('.next/cache/' + $project)
$schema = Join-Path $target 'supabase'
[IO.Directory]::CreateDirectory($schema) | Out-Null
$files = @(Get-ChildItem -LiteralPath (Join-Path $root 'supabase/migrations') -Filter '*.sql' | Sort-Object Name)
if (!$files.Count) { throw 'No migrations found' }
$expected = @($files | ForEach-Object { $_.Name.Split('_')[0] })
if (@($expected | Select-Object -Unique).Count -ne $expected.Count) { throw 'Duplicate migration versions' }
$ports = @(($ApiPort-1),$ApiPort,($ApiPort+1),($ApiPort+2),($ApiPort+3),($ApiPort+8))
foreach ($number in $ports) {
  if (Get-NetTCPConnection -LocalPort $number -State Listen -ErrorAction SilentlyContinue) { throw "Port $number is already in use" }
}
$config = Get-Content -LiteralPath 'supabase/config.toml' -Raw
$config = $config.Replace('project_id = "mnw-erp"', ('project_id = "' + $project + '"'))
if (!$config.Contains('project_id = "' + $project + '"')) { throw 'Unexpected project config' }
$mapping = @{54320=($ApiPort-1);54321=$ApiPort;54322=($ApiPort+1);54323=($ApiPort+2);54324=($ApiPort+3);54329=($ApiPort+8)}
foreach ($number in $mapping.Keys) { $config = $config.Replace([string]$number,[string]$mapping[$number]) }
[IO.File]::WriteAllText((Join-Path $schema 'config.toml'),$config)
[IO.File]::WriteAllText((Join-Path $schema 'seed.sql'),'-- Disposable replay deliberately contains no development fixtures.')
Copy-Item -LiteralPath 'supabase/migrations' -Destination (Join-Path $schema 'migrations') -Recurse
$container = 'supabase_db_' + $project
$previousEnvironment = @{}
foreach ($name in @('LOCAL_SUPABASE_URL','LOCAL_SUPABASE_SERVICE_ROLE_KEY','LOCAL_SUPABASE_ANON_KEY','LOCAL_DB_CONTAINER')) {
  $previousEnvironment[$name] = [Environment]::GetEnvironmentVariable($name,'Process')
}
$evidence = [ordered]@{ project=$project; through=$files[-1].Name; files=$files.Count; ledger='PENDING'; types='PENDING'; fixtures='PENDING'; integration='PENDING'; catalog='PENDING'; cleanup='PENDING' }
try {
  $startupLog = Join-Path $target 'start.log'
  & $cli start --workdir $target --exclude 'realtime,storage-api,imgproxy,mailpit,postgres-meta,studio,edge-runtime,logflare,vector,supavisor' *> $startupLog
  $startupExit = $LASTEXITCODE
  # CLI3 prints generated local credentials with its startup JSON. They are not
  # verification evidence and must not remain in a diagnostic log.
  $startupLines = @(Get-Content -LiteralPath $startupLog | ForEach-Object {
    if ($_ -match '"(?:SERVICE_ROLE_KEY|SECRET_KEY|JWT_SECRET|ANON_KEY|PUBLISHABLE_KEY)"\s*:') { '[Local runtime configuration redacted]' } else { $_ }
  })
  [IO.File]::WriteAllLines($startupLog, $startupLines)
  if ($startupExit) { throw "Fresh startup failed. Inspect $target/start.log locally" }
  $actual = @(& docker exec $container psql -X -U postgres -d postgres -Atc 'select version from supabase_migrations.schema_migrations order by version;')
  if ($LASTEXITCODE -or (Compare-Object $expected $actual)) { throw 'Migration ledger differs from copied files' }
  $evidence.ledger = 'PASS'
  $generated = @(& $cli gen types typescript --local --workdir $target 2> (Join-Path $target 'types.log'))
  if ($LASTEXITCODE) { throw 'Fresh type generation failed' }
  $fresh = ($generated -join "`n").Trim()
  $current = (Get-Content -LiteralPath 'src/lib/supabase/database.types.ts' -Raw).Replace("`r`n","`n").Trim()
  if ($fresh -ne $current) { throw 'Fresh schema types differ from authoritative generated types' }
  $evidence.types = 'PASS'
  foreach ($fixture in @('check-store-checkout.sql','check-store-fulfillment.sql')) {
    Get-Content -LiteralPath (Join-Path $PSScriptRoot $fixture) -Raw | & docker exec -i $container psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres *> (Join-Path $target ($fixture + '.log'))
    if ($LASTEXITCODE) { throw "Rollback fixture $fixture failed" }
  }
  $evidence.fixtures = 'PASS'
  # Only this child process receives the disposable project's keys and container.
  # The values are never included in evidence or console output.
  $settings = (& $cli status -o json --workdir $target 2> (Join-Path $target 'status.log') | Out-String | ConvertFrom-Json)
  if ($LASTEXITCODE -or !$settings.SERVICE_ROLE_KEY -or !$settings.ANON_KEY -or $settings.API_URL -ne ('http://127.0.0.1:' + $ApiPort)) { throw 'Unexpected disposable service configuration' }
  $env:LOCAL_SUPABASE_URL = $settings.API_URL
  $env:LOCAL_SUPABASE_SERVICE_ROLE_KEY = $settings.SERVICE_ROLE_KEY
  $env:LOCAL_SUPABASE_ANON_KEY = $settings.ANON_KEY
  $env:LOCAL_DB_CONTAINER = $container
  & node node_modules/vitest/vitest.mjs run src/lib/order-callbacks.rls.test.ts src/lib/order-views.rls.test.ts src/lib/task-comments.rls.test.ts src/lib/integrations/carrier-test-fixtures.rls.test.ts src/lib/integrations/team-notifications.rls.test.ts src/lib/integrations/meta-admin.rls.test.ts src/lib/integrations/meta-retry.rls.test.ts src/lib/store/domains.rls.test.ts src/lib/store/clarity.rls.test.ts src/lib/store/protection.rls.test.ts src/lib/operational-status-labels.rls.test.ts *> (Join-Path $target 'integration.log')
  if ($LASTEXITCODE) { throw "Fresh integration tests failed. Inspect $target/integration.log locally" }
  $evidence.integration = 'PASS'
  $sql = @'
select case when exists(select from public.workspaces) then 1 else 0 end;
select case when exists(select from auth.users) then 1 else 0 end;
select count(*) from pg_tables t join pg_class c on c.relname=t.tablename join pg_namespace n on n.oid=c.relnamespace and n.nspname=t.schemaname where t.schemaname='public' and not c.relrowsecurity;
select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosecdef and not exists(select from unnest(coalesce(p.proconfig,'{}')) c where c like 'search_path=%pg_temp%');
'@
  $checks = @($sql | & docker exec -i $container psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres -At)
  if ($LASTEXITCODE -or ($checks -join ',') -ne '0,0,0,0') { throw ('Fresh catalog/fixture isolation checks failed: ' + ($checks -join ',')) }
  $evidence.catalog = 'PASS'
} finally {
  foreach ($name in $previousEnvironment.Keys) {
    [Environment]::SetEnvironmentVariable($name,$previousEnvironment[$name],'Process')
  }
  & $cli stop --project-id $project --no-backup --workdir $target *> (Join-Path $target 'stop.log')
  $evidence.cleanup = if ($LASTEXITCODE) { 'FAIL' } else { 'PASS' }
  $evidence | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $target 'evidence.json')
  $evidence | ConvertTo-Json | Write-Output
  if ($evidence.cleanup -ne 'PASS') { throw 'Disposable project cleanup failed' }
}
