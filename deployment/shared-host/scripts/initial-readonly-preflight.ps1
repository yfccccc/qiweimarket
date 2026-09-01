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
$sql = Join-Path $profileRoot 'sql/synthetic-identity-count-readonly.sql'
$primaryFailure = 0
$secondaryFailure = 0
$failureLine = 0
$finalState = 'FAILED'
$finalMessage = ''
$activeCommandId = 'INITIAL_RO_000_HOST_PREFLIGHT'
$activeCommandLabel = 'sealed-initial-host-preflight-stdin'
$startedAt = [DateTime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ssZ')

if ($SshTarget -notmatch '^[A-Za-z0-9_.@-]+$') { throw 'SSH target is not an exact identifier' }
if ($DatabaseContainer -notmatch '^[A-Za-z0-9_.-]+$') { throw 'database container is not an exact identifier' }
New-Item -ItemType Directory -Path $EvidenceDirectory -Force | Out-Null

function Redact-Stderr([string]$Source, [string]$Destination) {
  $text = if (Test-Path -LiteralPath $Source) { [IO.File]::ReadAllText($Source) } else { '' }
  $text = $text -replace '(?i)(postgres(?:ql)?|mysql)://\S+', '$1://[REDACTED]'
  $text = $text -replace '(?i)((?:password|token|cookie|authorization|session)\s*[=:]\s*)\S+', '$1[REDACTED]'
  $text = $text -replace '(?i)(Basic\s+)[A-Za-z0-9+/=]+', '$1[REDACTED]'
  [IO.File]::WriteAllText($Destination, $text, [Text.UTF8Encoding]::new($false))
}

function Write-AtomicRecord([string]$CommandId, [string]$CommandLabel, [string]$State, [int]$ExitCode, [string]$RedactedStderr, [int]$CleanupExit, [int]$LineNumber) {
  $record = Join-Path $EvidenceDirectory "$CommandId.json"
  $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $RedactedStderr).Hash.ToLowerInvariant()
  $payload = [ordered]@{
    state = $State; started_at = $startedAt; completed_at = [DateTime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ssZ')
    stage_id = 'PRODUCTION_INITIAL_READONLY_GATE'; command_id = $CommandId
    command_label = $CommandLabel; script_name = 'initial-readonly-preflight.ps1'
    line_number = $LineNumber; exit_code = $ExitCode; pipeline_exit_codes = @($ExitCode)
    redacted_stderr_path = [IO.Path]::GetFileName($RedactedStderr); stderr_sha256 = $hash
    primary_failure_exit_code = $ExitCode; secondary_cleanup_exit_code = $CleanupExit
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

$hostStdout = Join-Path $EvidenceDirectory '.initial-host.stdout'
$hostStderr = Join-Path $EvidenceDirectory '.initial-host.stderr'
$queryStdout = Join-Path $EvidenceDirectory '.initial-query.stdout'
$queryStderr = Join-Path $EvidenceDirectory '.initial-query.stderr'
$redacted = Join-Path $EvidenceDirectory "$activeCommandId.stderr.redacted"

try {
  $hostCommandLine = (Get-PSCallStack)[0].ScriptLineNumber + 1
  $code = Invoke-SealedInput $hostGate $hostStdout $hostStderr @($SshTarget, 'sh -seu')
  if ($code -ne 0) { $failureLine = $hostCommandLine; $primaryFailure = $code; throw "sealed host preflight exited nonzero: $code" }
  $hostLines = @(Get-Content -LiteralPath $hostStdout)
  $expectedHost = @('host_preflight_schema=1','docker_available=true','socket_probe_available=true','mount_probe_available=true')
  if (Compare-Object $expectedHost $hostLines) { $failureLine = $hostCommandLine; $primaryFailure = 65; throw 'sealed host preflight output schema mismatch' }
  $hostRedacted = Join-Path $EvidenceDirectory 'INITIAL_RO_000_HOST_PREFLIGHT.stderr.redacted'
  Redact-Stderr $hostStderr $hostRedacted
  Write-AtomicRecord $activeCommandId $activeCommandLabel 'COMPLETED' 0 $hostRedacted 0 $hostCommandLine

  $activeCommandId = 'INITIAL_RO_001_SYNTHETIC_IDENTITY_COUNT'
  $activeCommandLabel = 'sealed-initial-synthetic-identity-query-stdin'
  $startedAt = [DateTime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ssZ')
  $redacted = Join-Path $EvidenceDirectory "$activeCommandId.stderr.redacted"
  $remoteQuery = "exec docker exec -i $DatabaseContainer sh -eu -c 'exec psql -X -qAt -v ON_ERROR_STOP=1 -U `"`$POSTGRES_USER`" -d `"`$POSTGRES_DB`"'"
  $queryCommandLine = (Get-PSCallStack)[0].ScriptLineNumber + 1
  $code = Invoke-SealedInput $sql $queryStdout $queryStderr @($SshTarget, $remoteQuery)
  if ($code -ne 0) { $failureLine = $queryCommandLine; $primaryFailure = $code; throw "sealed synthetic identity query exited nonzero: $code" }
  $queryLines = @(Get-Content -LiteralPath $queryStdout)
  if ($queryLines.Count -ne 1 -or $queryLines[0] -cne '0') { $failureLine = $queryCommandLine; $primaryFailure = 65; throw 'synthetic identity query output must be exactly one zero row' }
  $failureLine = $queryCommandLine
  $finalState = 'COMPLETED'
} catch {
  if ($failureLine -eq 0) { $failureLine = $_.InvocationInfo.ScriptLineNumber }
  if ($primaryFailure -eq 0) { $primaryFailure = 1 }
  $finalMessage = $_.Exception.Message
} finally {
  if ($env:MARKETCLAW_INJECT_INITIAL_READONLY_CLEANUP_FAILURE -eq 'true') { $secondaryFailure = 73 }
}

$sourceError = if (Test-Path -LiteralPath $queryStderr) { $queryStderr } else { $hostStderr }
try { Redact-Stderr $sourceError $redacted } catch { if ($secondaryFailure -eq 0) { $secondaryFailure = 1 } }
if (-not (Test-Path -LiteralPath $redacted)) { [IO.File]::WriteAllText($redacted, 'stderr redaction failed', [Text.UTF8Encoding]::new($false)) }
foreach ($path in @($hostStdout,$hostStderr,$queryStdout,$queryStderr)) {
  try { if (Test-Path -LiteralPath $path) { Remove-Item -LiteralPath $path -Force } } catch { if ($secondaryFailure -eq 0) { $secondaryFailure = 1 } }
}
if ($finalState -eq 'COMPLETED' -and $secondaryFailure -ne 0) { $primaryFailure = $secondaryFailure; $failureLine = (Get-PSCallStack)[0].ScriptLineNumber; $finalState = 'FAILED' }
try { Write-AtomicRecord $activeCommandId $activeCommandLabel $finalState $primaryFailure $redacted $secondaryFailure $failureLine } catch { if ($primaryFailure -eq 0) { $primaryFailure = 1 }; $finalState = 'FAILED' }
if ($finalState -ne 'COMPLETED') {
  Write-Error "initial readonly gate failed with preserved exit code $primaryFailure" -ErrorAction Continue
  exit $primaryFailure
}
Write-Output 'initialReadonlyGate=PASS syntheticIdentityCount=0 readonly=true'
exit 0
