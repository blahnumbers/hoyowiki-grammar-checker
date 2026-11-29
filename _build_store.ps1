$ErrorActionPreference = "Stop"
Set-Location -LiteralPath $PSScriptRoot

$version = (Get-Content extension/manifest.json -Raw | ConvertFrom-Json).version
$dist = Join-Path (Get-Location) "dist"
$stage = Join-Path $dist "_store_stage"
if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
New-Item -ItemType Directory -Path $stage | Out-Null

# Store packages must have manifest.json at the ZIP root (no wrapper folder).
Copy-Item extension/manifest.json, extension/background.js $stage
Copy-Item extension/content, extension/data, extension/icons, extension/options, extension/popup, extension/sidepanel, extension/vendor $stage -Recurse

$zip = Join-Path $dist "hoyowiki-grammar-checker-$version-store.zip"
if (Test-Path $zip) { Remove-Item $zip -Force }
Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::CreateFromDirectory(
  $stage,
  $zip,
  [System.IO.Compression.CompressionLevel]::Optimal,
  $false
)
Get-Item $zip | ForEach-Object { "{0} {1:N2} MB" -f $_.FullName, ($_.Length / 1MB) }
