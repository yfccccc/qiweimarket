[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)][string]$SshTarget,
  [Parameter(Mandatory = $true)][string]$DatabaseContainer,
  [Parameter(Mandatory = $true)][string]$EvidenceDirectory
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$scriptRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$profileRoot = Split-Path -Parent $scriptRoot
$driver = Join-Path $profileRoot 'tools/sealed-ssh-stdin.js'
$hostGate = Join-Path $scriptRoot 'initial-readonly-host-gate.sh'
$authorityPath = Join-Path $profileRoot 'READONLY_QUERY_AUTHORITY.properties'
$authorityVerifier = Join-Path $profileRoot 'tools/verify-readonly-query-authority.js'
$initialPhase = 'PRODUCTION_INITIAL_READONLY_GATE'
$primaryFailure = 0
$finalMessage = ''

if ($SshTarget -notmatch '^[A-Za-z0-9_.@-]+$') { throw 'SSH target is not an exact identifier' }
if ($DatabaseContainer -notmatch '^[A-Za-z0-9_.-]+$') { throw 'database container is not an exact identifier' }
New-Item -ItemType Directory -Path $EvidenceDirectory -Force | Out-Null

function Read-Properties([string]$Path) {
  $values = @{}
  foreach ($line in [IO.File]::ReadAllLines($Path)) {
    if ([string]::IsNullOrWhiteSpace($line)) { continue }
    $at = $line.IndexOf('=')
    if ($at -lt 1) { throw 'readonly Authority is malformed' }
    $name = $line.Substring(0, $at)
    if ($values.ContainsKey($name)) { throw 'readonly Authority contains a duplicate property' }
    $values[$name] = $line.Substring($at + 1)
  }
  return $values
}

function Redact-Stderr([string]$Source, [string]$Destination) {
  $text = if (Test-Path -LiteralPath $Source) { [IO.File]::ReadAllText($Source) } else { '' }
  $text = $text -replace '(?i)(postgres(?:ql)?|mysql)://\S+', '$1://[REDACTED]'
  $text = $text -replace '(?i)((?:password|token|cookie|authorization|session)\s*[=:]\s*)\S+', '$1[REDACTED]'
  $text = $text -replace '(?i)(Basic\s+)[A-Za-z0-9+/=]+', '$1[REDACTED]'
  [IO.File]::WriteAllText($Destination, $text, [Text.UTF8Encoding]::new($false))
}

function Write-AtomicRecord(
  [string]$CommandId,
  [string]$CommandLabel,
  [string]$QueryId,
  [string]$Phase,
  [string]$State,
  [int]$ExitCode,
  [string]$StartedAt,
  [string]$RedactedStderr,
  [int]$CleanupExit,
  [int]$LineNumber
) {
  $recordName = if ($State -ceq 'STARTED') { "$CommandId.started.json" } else { "$CommandId.json" }
  $record = Join-Path $EvidenceDirectory $recordName
  $payload = [ordered]@{
    state = $State
    started_at = $StartedAt
    completed_at = if ($State -ceq 'STARTED') { $null } else { [DateTime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ssZ') }
    stage_id = $Phase
    lifecycle_phase = $Phase
    command_id = $CommandId
    command_label = $CommandLabel
    query_id = if ([string]::IsNullOrEmpty($QueryId)) { $null } else { $QueryId }
    script_name = 'initial-readonly-preflight.ps1'
    line_number = $LineNumber
    exit_code = if ($State -ceq 'STARTED') { $null } else { $ExitCode }
    pipeline_exit_codes = if ($State -ceq 'STARTED') { @() } else { @($ExitCode) }
    primary_failure_exit_code = if ($State -ceq 'STARTED') { $null } elseif ($CleanupExit -ne 0 -and $ExitCode -eq $CleanupExit) { 0 } else { $ExitCode }
    secondary_cleanup_exit_code = if ($State -ceq 'STARTED') { $null } else { $CleanupExit }
    redacted_stderr_path = if ($State -ceq 'STARTED') { $null } else { [IO.Path]::GetFileName($RedactedStderr) }
    stderr_sha256 = if ($State -ceq 'STARTED') { $null } else { (Get-FileHash -Algorithm SHA256 -LiteralPath $RedactedStderr).Hash.ToLowerInvariant() }
  }
  $temporary = "$record.tmp-$PID"
  [IO.File]::WriteAllText($temporary, ($payload | ConvertTo-Json -Compress) + "`n", [Text.UTF8Encoding]::new($false))
  Move-Item -LiteralPath $temporary -Destination $record -Force
}

function Invoke-SealedInput([string]$InputFile, [string]$OutputFile, [string]$ErrorFile, [string[]]$SshArguments) {
  & node $driver $InputFile $OutputFile $ErrorFile -- @SshArguments
  $code = $LASTEXITCODE
  return $code
}

function Test-QueryOutput([string]$Schema, [string[]]$Rows) {
  $items = @($Rows)
  switch ($Schema) {
    'EXACT_ZERO' { return $items.Count -eq 1 -and $items[0] -ceq '0' }
    'NONNEGATIVE_INTEGER' { return $items.Count -eq 1 -and $items[0] -match '^[0-9]+$' }
    'POSITIVE_INTEGER' { return $items.Count -eq 1 -and $items[0] -match '^[0-9]+$' -and [uint64]$items[0] -gt 0 }
    'NONNEGATIVE_INTEGER_TRIPLET' { return $items.Count -eq 1 -and $items[0] -match '^[0-9]+\|[0-9]+\|[0-9]+$' }
    'SORTED_UNIQUE_NAMES' {
      if ($items.Count -eq 0) { return $false }
      for ($index = 0; $index -lt $items.Count; $index += 1) {
        if ($items[$index] -notmatch '^[A-Za-z0-9_.-]+$') { return $false }
        if ($index -gt 0 -and [string]::CompareOrdinal($items[$index - 1], $items[$index]) -ge 0) { return $false }
      }
      return $true
    }
    default { return $false }
  }
}

& node $authorityVerifier check $profileRoot $authorityPath | Out-Null
$authorityExit = $LASTEXITCODE
if ($authorityExit -ne 0) { throw "readonly Authority verification failed: $authorityExit" }
$authority = Read-Properties $authorityPath
if ($authority['readonly_query_authority_schema_version'] -cne '2') { throw 'readonly Authority schema version is not supported' }
$queryCount = [int]$authority['readonly_query_entry_count']
$expectedInitialCount = [int]$authority['initial_phase_query_count']
$sqlRoot = [IO.Path]::GetFullPath((Join-Path $profileRoot 'sql')) + [IO.Path]::DirectorySeparatorChar
$initialQueries = @()
for ($index = 1; $index -le $queryCount; $index += 1) {
  $key = 'query.{0:D3}' -f $index
  $queryPhase = $authority["$key.phase"]
  if ($queryPhase -cne $initialPhase) { continue }
  $relativeSql = $authority["$key.sql"]
  if ($relativeSql -notmatch '^sql/[A-Za-z0-9_.-]+\.sql$') { throw 'initial readonly SQL path is not a sealed relative SQL path' }
  $sqlPath = [IO.Path]::GetFullPath((Join-Path $profileRoot ($relativeSql -replace '/', [IO.Path]::DirectorySeparatorChar)))
  if (-not $sqlPath.StartsWith($sqlRoot, [StringComparison]::OrdinalIgnoreCase)) { throw 'initial readonly SQL escaped the sealed SQL root' }
  $sqlItem = Get-Item -LiteralPath $sqlPath
  if (($sqlItem.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'initial readonly SQL cannot be a reparse point' }
  $initialQueries += [pscustomobject]@{
    QueryId = $authority["$key.id"]
    Phase = $queryPhase
    SqlPath = $sqlPath
    ResultSchema = $authority["$key.result_schema"]
    CommandId = $authority["$key.command_id"]
    CommandLabel = $authority["$key.command_label"]
    DatabaseTarget = $authority["$key.database_target"]
  }
}
if ($initialQueries.Count -ne $expectedInitialCount -or $expectedInitialCount -lt 1) { throw 'initial readonly Authority coverage count mismatch' }
if (@($initialQueries | Where-Object { $_.DatabaseTarget -cne 'EXISTING_PRODUCTION_DATABASE' }).Count -ne 0) { throw 'initial readonly query targets an unavailable database lifecycle' }

$hostStdout = Join-Path $EvidenceDirectory '.initial-host.stdout'
$hostStderr = Join-Path $EvidenceDirectory '.initial-host.stderr'
try {
  $hostStartedAt = [DateTime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ssZ')
  $hostLine = (Get-PSCallStack)[0].ScriptLineNumber + 1
  Write-AtomicRecord 'INITIAL_RO_000_HOST_PREFLIGHT' 'sealed-initial-host-preflight-stdin' '' $initialPhase 'STARTED' 0 $hostStartedAt '' 0 $hostLine
  $hostCode = Invoke-SealedInput $hostGate $hostStdout $hostStderr @($SshTarget, 'sh -seu')
  $hostLines = if (Test-Path -LiteralPath $hostStdout) { @(Get-Content -LiteralPath $hostStdout) } else { @() }
  $expectedHost = @('host_preflight_schema=1','docker_available=true','socket_probe_available=true','mount_probe_available=true')
  if ($hostCode -eq 0 -and (Compare-Object $expectedHost $hostLines)) { $hostCode = 65 }
  $hostCleanup = 0
  $hostRedacted = Join-Path $EvidenceDirectory 'INITIAL_RO_000_HOST_PREFLIGHT.stderr.redacted'
  Redact-Stderr $hostStderr $hostRedacted
  $hostFinalExit = if ($hostCode -ne 0) { $hostCode } elseif ($hostCleanup -ne 0) { $hostCleanup } else { 0 }
  Write-AtomicRecord 'INITIAL_RO_000_HOST_PREFLIGHT' 'sealed-initial-host-preflight-stdin' '' $initialPhase $(if ($hostFinalExit -eq 0) { 'COMPLETED' } else { 'FAILED' }) $hostFinalExit $hostStartedAt $hostRedacted $hostCleanup $hostLine
  foreach ($path in @($hostStdout, $hostStderr)) { if (Test-Path -LiteralPath $path) { Remove-Item -LiteralPath $path -Force } }
  if ($hostFinalExit -ne 0) { $primaryFailure = $hostFinalExit; throw "sealed host preflight exited nonzero: $hostFinalExit" }

  foreach ($query in $initialQueries) {
    $queryStartedAt = [DateTime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ssZ')
    $queryStdout = Join-Path $EvidenceDirectory ".$($query.CommandId).stdout"
    $queryStderr = Join-Path $EvidenceDirectory ".$($query.CommandId).stderr"
    $queryRedacted = Join-Path $EvidenceDirectory "$($query.CommandId).stderr.redacted"
    $queryLine = (Get-PSCallStack)[0].ScriptLineNumber + 1
    Write-AtomicRecord $query.CommandId $query.CommandLabel $query.QueryId $query.Phase 'STARTED' 0 $queryStartedAt '' 0 $queryLine
    $remoteQuery = "exec docker exec -i $DatabaseContainer sh -eu -c 'exec psql -X -qAt -v ON_ERROR_STOP=1 -U `"`$POSTGRES_USER`" -d `"`$POSTGRES_DB`"'"
    $queryCode = Invoke-SealedInput $query.SqlPath $queryStdout $queryStderr @($SshTarget, $remoteQuery)
    $queryRows = if (Test-Path -LiteralPath $queryStdout) { @(Get-Content -LiteralPath $queryStdout) } else { @() }
    if ($queryCode -eq 0 -and -not (Test-QueryOutput $query.ResultSchema $queryRows)) { $queryCode = 65 }
    $queryCleanup = if ($env:MARKETCLAW_INJECT_INITIAL_READONLY_CLEANUP_FAILURE -eq 'true') { 73 } else { 0 }
    Redact-Stderr $queryStderr $queryRedacted
    $queryFinalExit = if ($queryCode -ne 0) { $queryCode } elseif ($queryCleanup -ne 0) { $queryCleanup } else { 0 }
    Write-AtomicRecord $query.CommandId $query.CommandLabel $query.QueryId $query.Phase $(if ($queryFinalExit -eq 0) { 'COMPLETED' } else { 'FAILED' }) $queryFinalExit $queryStartedAt $queryRedacted $queryCleanup $queryLine
    foreach ($path in @($queryStdout, $queryStderr)) { if (Test-Path -LiteralPath $path) { Remove-Item -LiteralPath $path -Force } }
    if ($queryFinalExit -ne 0) { $primaryFailure = $queryFinalExit; throw "sealed initial readonly query exited nonzero: $queryFinalExit" }
  }
} catch {
  if ($primaryFailure -eq 0) { $primaryFailure = 1 }
  $finalMessage = $_.Exception.Message
}

if ($primaryFailure -ne 0) {
  Write-Error "initial readonly gate failed with preserved exit code $primaryFailure ($finalMessage)" -ErrorAction Continue
  exit $primaryFailure
}
Write-Output "initialReadonlyGate=PASS initialPhase=$initialPhase initialQueryCount=$($initialQueries.Count) readonly=true"
exit 0
