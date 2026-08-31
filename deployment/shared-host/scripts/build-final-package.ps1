[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)][string]$Archive,
  [Parameter(Mandatory = $true)][string]$Manifest,
  [Parameter(Mandatory = $true)][string]$Status
)

$ErrorActionPreference = 'Stop'

function Convert-ToGitBashPath([string]$Value) {
  $full = [IO.Path]::GetFullPath($Value)
  if ($full -notmatch '^([A-Za-z]):\\(.*)$') { throw "unsupported path: $full" }
  return ('/' + $Matches[1].ToLowerInvariant() + '/' + $Matches[2].Replace('\', '/'))
}

$bash = if ($env:MARKETCLAW_PACKAGE_BASH) { $env:MARKETCLAW_PACKAGE_BASH } else { 'C:\Program Files\Git\bin\bash.exe' }
if (!(Test-Path -LiteralPath $bash -PathType Leaf)) { throw "bash not found: $bash" }
$script = Join-Path $PSScriptRoot 'build-final-package.sh'
$scriptBash = Convert-ToGitBashPath $script
$archiveBash = Convert-ToGitBashPath $Archive
$manifestBash = Convert-ToGitBashPath $Manifest
$statusBash = Convert-ToGitBashPath $Status
$env:MARKETCLAW_PACKAGE_SCRIPT_ARG = $scriptBash
$env:MARKETCLAW_PACKAGE_ARCHIVE_ARG = $archiveBash
$env:MARKETCLAW_PACKAGE_MANIFEST_ARG = $manifestBash
$env:MARKETCLAW_PACKAGE_STATUS_ARG = $statusBash

$bashInput = @'
export PATH=/usr/bin:/mingw64/bin:$PATH
exec bash "$MARKETCLAW_PACKAGE_SCRIPT_ARG" "$MARKETCLAW_PACKAGE_ARCHIVE_ARG" "$MARKETCLAW_PACKAGE_MANIFEST_ARG" "$MARKETCLAW_PACKAGE_STATUS_ARG"
'@
$bashInput | & $bash --noprofile --norc -s
$exitCode = $LASTEXITCODE
if ($exitCode -ne 0) { Write-Error "build-final-package.sh failed with exit code $exitCode" -ErrorAction Continue }
exit $exitCode
