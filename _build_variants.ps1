$ErrorActionPreference = "Stop"
Set-Location -LiteralPath $PSScriptRoot

$version = (Get-Content extension/manifest.json -Raw -Encoding UTF8 | ConvertFrom-Json).version
$dist = Join-Path (Get-Location) "dist"
$stageRoot = Join-Path $dist "_variants"
New-Item -ItemType Directory -Force $dist | Out-Null
if (Test-Path $stageRoot) { Remove-Item $stageRoot -Recurse -Force }
New-Item -ItemType Directory -Path $stageRoot | Out-Null

Add-Type -AssemblyName System.IO.Compression.FileSystem
Add-Type -AssemblyName System.IO.Compression

function Copy-Extension {
  param([string]$Target)
  $stage = Join-Path $stageRoot $Target
  New-Item -ItemType Directory -Path $stage | Out-Null
  Copy-Item extension/manifest.json, extension/background.js $stage
  Copy-Item extension/content, extension/data, extension/icons, extension/options, extension/popup, extension/sidepanel, extension/vendor $stage -Recurse
  return $stage
}

function Rename-DictionariesForStore {
  param([string]$Stage)
  $dir = Join-Path $Stage "data/dictionaries"
  Get-ChildItem -LiteralPath $dir -File |
    Where-Object { $_.Extension -in ".aff", ".dic" } |
    ForEach-Object {
      Rename-Item -LiteralPath $_.FullName -NewName ($_.Name + ".txt")
    }
}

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

function New-Zip {
  param([string]$Stage, [string]$Name)
  $zip = Join-Path $dist $Name
  New-ZipFromDirectory $Stage $zip
  Get-Item $zip | ForEach-Object { "{0} {1:N2} MB" -f $_.Name, ($_.Length / 1MB) }
}

# ---------------------------------------------------------------- Firefox ---
# Gecko build: sidebar_action instead of side_panel, event page instead of a
# service worker, and the data-collection declaration required by AMO.
$ffStage = Copy-Extension "firefox"
Copy-Item (Join-Path $PSScriptRoot "variants/firefox-shim.js") $ffStage

$ff = Get-Content extension/manifest.json -Raw -Encoding UTF8 | ConvertFrom-Json
$ff.PSObject.Properties.Remove("minimum_chrome_version")
$ff.PSObject.Properties.Remove("side_panel")
$ff.permissions = @($ff.permissions | Where-Object { $_ -ne "sidePanel" })

$icons = [ordered]@{
  "16" = "icons/icon16.png"
  "32" = "icons/icon32.png"
  "48" = "icons/icon48.png"
  "128" = "icons/icon128.png"
}
$ff | Add-Member -NotePropertyName "sidebar_action" -NotePropertyValue ([pscustomobject]@{
  default_panel = "sidepanel/sidepanel.html"
  default_title = "HoYoWiki Reward Check"
  default_icon = [pscustomobject]$icons
  open_at_install = $false
})
$ff.background = [pscustomobject]@{
  scripts = @("firefox-shim.js", "background.js")
}
$ff | Add-Member -NotePropertyName "browser_specific_settings" -NotePropertyValue ([pscustomobject]@{
  gecko = [pscustomobject]@{
    id = "hoyowiki-reward-check@soulmatesneverdie.github.io"
    strict_min_version = "140.0"
    data_collection_permissions = [pscustomobject]@{
      required = @("websiteContent")
    }
  }
})
$ffJson = $ff | ConvertTo-Json -Depth 40
[System.IO.File]::WriteAllText((Join-Path $ffStage "manifest.json"), $ffJson, (New-Object System.Text.UTF8Encoding($false)))
New-Zip $ffStage "hoyowiki-grammar-checker-$version-firefox.zip"

# ----------------------------------------------------------------- Opera ---
# Chromium without the Side Panel API: the panel opens as a floating window.
$operaStage = Copy-Extension "opera"
Rename-DictionariesForStore $operaStage
$opera = Get-Content extension/manifest.json -Raw -Encoding UTF8 | ConvertFrom-Json
$opera.PSObject.Properties.Remove("side_panel")
$opera.PSObject.Properties.Remove("minimum_chrome_version")
$opera.permissions = @($opera.permissions | Where-Object { $_ -ne "sidePanel" })
$operaJson = $opera | ConvertTo-Json -Depth 40
[System.IO.File]::WriteAllText((Join-Path $operaStage "manifest.json"), $operaJson, (New-Object System.Text.UTF8Encoding($false)))
New-Zip $operaStage "hoyowiki-grammar-checker-$version-opera.zip"

# ---------------------------------------------------------------- Yandex ---
# Same compatibility build as Opera: Yandex Browser versions differ in their
# Side Panel support, so the floating window works everywhere.
$yandexStage = Copy-Extension "yandex"
Rename-DictionariesForStore $yandexStage
$yandex = Get-Content extension/manifest.json -Raw -Encoding UTF8 | ConvertFrom-Json
$yandex.PSObject.Properties.Remove("side_panel")
$yandex.PSObject.Properties.Remove("minimum_chrome_version")
$yandex.permissions = @($yandex.permissions | Where-Object { $_ -ne "sidePanel" })
$yandexJson = $yandex | ConvertTo-Json -Depth 40
[System.IO.File]::WriteAllText((Join-Path $yandexStage "manifest.json"), $yandexJson, (New-Object System.Text.UTF8Encoding($false)))
New-Zip $yandexStage "hoyowiki-grammar-checker-$version-yandex.zip"

Write-Output "variants built: $version"
