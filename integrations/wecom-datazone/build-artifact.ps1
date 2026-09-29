param(
  [string]$OutputPath = "artifacts/marketclaw-datazone-program-v1.tar"
)

$ErrorActionPreference = "Stop"
$image = "marketclaw-datazone-program:artifact-v1"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$output = Join-Path $root $OutputPath

if (Test-Path -LiteralPath $output) {
  throw "Refusing to overwrite existing artifact: $output"
}

docker build --pull --platform linux/amd64 --tag $image $root
$containerId = docker create $image
try {
  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $output) | Out-Null
  docker export --output $output $containerId
} finally {
  docker rm $containerId | Out-Null
}

Get-FileHash -Algorithm SHA256 -LiteralPath $output
