$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$root = $PSScriptRoot
$shots = Join-Path $root "store\screenshots"
$srcDir = "C:\Users\annia\OneDrive\Documents\ShareX\Screenshots\2026-12"

function New-StoreShot {
  param(
    [string]$Source,
    [string]$Out,
    [string]$Title,
    [string]$Subtitle,
    [string]$FooterLeft,
    [string]$FooterRight
  )

  $img = [System.Drawing.Image]::FromFile($Source)

  $canvas = New-Object System.Drawing.Bitmap 1280, 800
  $g = [System.Drawing.Graphics]::FromImage($canvas)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::ClearTypeGridFit

  $rect = New-Object System.Drawing.Rectangle 0, 0, 1280, 800
  $bg = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    $rect,
    [System.Drawing.Color]::FromArgb(255, 10, 17, 30),
    [System.Drawing.Color]::FromArgb(255, 23, 35, 58),
    20.0
  )
  $g.FillRectangle($bg, $rect)

  # Soft glow in the top-right corner.
  $glow = New-Object System.Drawing.Drawing2D.GraphicsPath
  $glow.AddEllipse(760, -260, 760, 620)
  $glowBrush = New-Object System.Drawing.Drawing2D.PathGradientBrush $glow
  $glowBrush.CenterColor = [System.Drawing.Color]::FromArgb(70, 109, 130, 237)
  $glowBrush.SurroundColors = @([System.Drawing.Color]::FromArgb(0, 109, 130, 237))
  $g.FillPath($glowBrush, $glow)

  $titleFont = New-Object System.Drawing.Font("Segoe UI", 26, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
  $subFont = New-Object System.Drawing.Font("Segoe UI", 15, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
  $footFont = New-Object System.Drawing.Font("Segoe UI", 13, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
  $titleBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 238, 243, 252))
  $subBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 159, 176, 200))
  $footBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 127, 140, 163))

  $g.DrawString($Title, $titleFont, $titleBrush, 64, 62)
  $g.DrawString($Subtitle, $subFont, $subBrush, 64, 102)

  # Scale the screenshot to 1200 px wide and centre it.
  $targetW = 1200
  $targetH = [int][math]::Round($img.Height * ($targetW / $img.Width))
  $x = [int]((1280 - $targetW) / 2)
  $y = 160
  $dest = New-Object System.Drawing.Rectangle $x, $y, $targetW, $targetH
  $g.DrawImage($img, $dest)

  $border = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255, 52, 70, 105), 1)
  $g.DrawRectangle($border, $dest)

  $footerY = [math]::Max($y + $targetH + 28, 730)
  $g.DrawString($FooterLeft, $footFont, $footBrush, 64, $footerY)
  $size = $g.MeasureString($FooterRight, $footFont)
  $g.DrawString($FooterRight, $footFont, $footBrush, 1216 - $size.Width, $footerY)

  $ms = New-Object System.IO.MemoryStream
  $canvas.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
  [System.IO.File]::WriteAllBytes($Out, $ms.ToArray())
  $ms.Dispose()

  $border.Dispose()
  $titleFont.Dispose(); $subFont.Dispose(); $footFont.Dispose()
  $titleBrush.Dispose(); $subBrush.Dispose(); $footBrush.Dispose()
  $bg.Dispose(); $glowBrush.Dispose(); $glow.Dispose()
  $g.Dispose(); $canvas.Dispose(); $img.Dispose()
}

New-StoreShot `
  -Source (Join-Path $srcDir "msedge_2026-12-01_11-30-30.png") `
  -Out (Join-Path $shots "reward-article-en-1280x800.png") `
  -Title "Article reward - 1,010 / 620" `
  -Subtitle "Rewards 2.2: modules, media and localization in one panel" `
  -FooterLeft "HoYoWiki Reward Check" `
  -FooterRight "Original and localization calculated separately"

New-StoreShot `
  -Source (Join-Path $srcDir "msedge_2026-12-01_11-30-53.png") `
  -Out (Join-Path $shots "reward-event-en-1280x800.png") `
  -Title "Event reward - 2,170 / 1,970" `
  -Subtitle "Definitions, gallery, videos and lore scored by the rules" `
  -FooterLeft "HoYoWiki Reward Check" `
  -FooterRight "First fill and content addition"

New-StoreShot `
  -Source (Join-Path $srcDir "msedge_2026-12-01_11-31-32.png") `
  -Out (Join-Path $shots "check-article-en-1280x800.png") `
  -Title "Article check - 12 issues" `
  -Subtitle "Grammar, spelling and terminology with ready replacements" `
  -FooterLeft "HoYoWiki Reward Check" `
  -FooterRight "LanguageTool - Hunspell - glossary"

New-StoreShot `
  -Source (Join-Path $srcDir "msedge_2026-12-01_11-41-55.png") `
  -Out (Join-Path $shots "check-docs-en-1280x800.png") `
  -Title "Google Docs check - 12 issues" `
  -Subtitle "Check a document without leaving the editor" `
  -FooterLeft "HoYoWiki Reward Check" `
  -FooterRight "Grammar, spelling and terms"

New-StoreShot `
  -Source (Join-Path $srcDir "msedge_2026-12-01_11-45-09.png") `
  -Out (Join-Path $shots "audit-versions-en-1280x800.png") `
  -Title "Version review - 510 / 310" `
  -Subtitle "Review the pending version module by module" `
  -FooterLeft "HoYoWiki Reward Check" `
  -FooterRight "Added, first edit, links and records"

New-StoreShot `
  -Source (Join-Path $srcDir "msedge_2026-12-01_11-55-21.png") `
  -Out (Join-Path $shots "editor-delta-en-1280x800.png") `
  -Title "Writer mode - 10 points" `
  -Subtitle "Preview the reward for an edit before submitting" `
  -FooterLeft "HoYoWiki Reward Check" `
  -FooterRight "Set a baseline, then add content"

# Small promo tile for Chrome (440x280).
$tile = New-Object System.Drawing.Bitmap 440, 280
$tg = [System.Drawing.Graphics]::FromImage($tile)
$tg.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$tg.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$tg.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::ClearTypeGridFit
$trect = New-Object System.Drawing.Rectangle 0, 0, 440, 280
$tbg = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
  $trect,
  [System.Drawing.Color]::FromArgb(255, 10, 17, 30),
  [System.Drawing.Color]::FromArgb(255, 27, 41, 68),
  20.0
)
$tg.FillRectangle($tbg, $trect)

$glow2 = New-Object System.Drawing.Drawing2D.GraphicsPath
$glow2.AddEllipse(250, -110, 320, 320)
$glowBrush2 = New-Object System.Drawing.Drawing2D.PathGradientBrush $glow2
$glowBrush2.CenterColor = [System.Drawing.Color]::FromArgb(85, 109, 130, 237)
$glowBrush2.SurroundColors = @([System.Drawing.Color]::FromArgb(0, 109, 130, 237))
$tg.FillPath($glowBrush2, $glow2)

$icon = [System.Drawing.Image]::FromFile((Join-Path $root "extension\icons\icon128.png"))
$tg.DrawImage($icon, (New-Object System.Drawing.Rectangle 32, 40, 96, 96))

$t1 = New-Object System.Drawing.Font("Segoe UI", 21, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$t2 = New-Object System.Drawing.Font("Segoe UI", 13, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
$b1 = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 238, 243, 252))
$b2 = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 159, 176, 200))
$b3 = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 140, 170, 255))
$tg.DrawString("HoYoWiki", $t1, $b1, 32, 156)
$tg.DrawString("Reward Check", $t1, $b3, 32, 182)
$tg.DrawString("Rewards 2.2  ·  grammar  ·  terms", $t2, $b2, 32, 224)
$ms2 = New-Object System.IO.MemoryStream
$tile.Save($ms2, [System.Drawing.Imaging.ImageFormat]::Png)
[System.IO.File]::WriteAllBytes((Join-Path $root "store\promo-440x280.png"), $ms2.ToArray())
$ms2.Dispose()

$t1.Dispose(); $t2.Dispose(); $b1.Dispose(); $b2.Dispose(); $b3.Dispose()
$tbg.Dispose(); $glowBrush2.Dispose(); $glow2.Dispose(); $icon.Dispose()
$tg.Dispose(); $tile.Dispose()

Write-Output "store shots composed"
