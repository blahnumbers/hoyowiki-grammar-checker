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

Add-Type -AssemblyName System.IO.Compression.FileSystem
Add-Type -AssemblyName System.IO.Compression

# Windows PowerShell's CreateFromDirectory writes backslashes into entry names;
# Firefox and some other stores reject such archives.  Write forward slashes.
function New-ZipFromDirectory {
  param([string]$Source, [string]$Destination)
  if (Test-Path $Destination) { Remove-Item $Destination -Force }
  $root = (Resolve-Path -LiteralPath $Source).Path
  $archive = [System.IO.Compression.ZipFile]::Open(
    $Destination,
    [System.IO.Compression.ZipArchiveMode]::Create
  )
  try {
    Get-ChildItem -LiteralPath $Source -Recurse -File | ForEach-Object {
      $relative = $_.FullName.Substring($root.Length + 1).Replace("\", "/")
      $entry = $archive.CreateEntry(
        $relative,
        [System.IO.Compression.CompressionLevel]::Optimal
      )
      $entryStream = $entry.Open()
      try {
        $fileStream = [System.IO.File]::OpenRead($_.FullName)
        try { $fileStream.CopyTo($entryStream) } finally { $fileStream.Dispose() }
      } finally {
        $entryStream.Dispose()
      }
    }
  } finally {
    $archive.Dispose()
  }
}

$zip = Join-Path $dist "hoyowiki-grammar-checker-$version-store.zip"
New-ZipFromDirectory $stage $zip
Get-Item $zip | ForEach-Object { "{0} {1:N2} MB" -f $_.FullName, ($_.Length / 1MB) }
