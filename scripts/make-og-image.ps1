# Builds the public share image (1200x630) and small app icons from public/louie-icon.png.
# Run from the project root:  powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/make-og-image.ps1
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$public = Join-Path $root 'public'
$iconPath = Join-Path $public 'louie-icon.png'
if (-not (Test-Path $iconPath)) { throw "Missing icon: $iconPath" }

function New-Font([string[]]$names, [single]$size, [System.Drawing.FontStyle]$style = [System.Drawing.FontStyle]::Regular) {
  foreach ($n in $names) {
    try {
      $f = New-Object System.Drawing.Font($n, $size, $style, [System.Drawing.GraphicsUnit]::Pixel)
      if ($f.Name -ieq $n) { return $f }
      $f.Dispose()
    } catch { }
  }
  return New-Object System.Drawing.Font('Arial', $size, $style, [System.Drawing.GraphicsUnit]::Pixel)
}

function New-RoundRect([single]$x, [single]$y, [single]$w, [single]$h, [single]$r) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $r * 2
  $p.AddArc($x, $y, $d, $d, 180, 90)
  $p.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $p.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $p.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $p.CloseFigure()
  return $p
}

function Draw-Glow($g, [single]$cx, [single]$cy, [single]$radius, [System.Drawing.Color]$color, [int]$steps = 16) {
  $a = [Math]::Max(1, [int]($color.A / $steps))
  for ($i = $steps; $i -ge 1; $i--) {
    $r = $radius * $i / $steps
    $b = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb($a, $color.R, $color.G, $color.B))
    $g.FillEllipse($b, [single]($cx - $r), [single]($cy - $r), [single]($r * 2), [single]($r * 2))
    $b.Dispose()
  }
}

# --- Share image (1200 x 630) ---
$W = 1200; $H = 630
$bmp = New-Object System.Drawing.Bitmap($W, $H)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

$bg = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 5, 10, 20))
$g.FillRectangle($bg, 0, 0, $W, $H)
$bg.Dispose()

Draw-Glow $g 1010 -30 420 ([System.Drawing.Color]::FromArgb(90, 255, 77, 90))
Draw-Glow $g 120 660 500 ([System.Drawing.Color]::FromArgb(90, 77, 141, 255))
Draw-Glow $g 560 330 300 ([System.Drawing.Color]::FromArgb(40, 167, 139, 250))

$gridPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(13, 120, 160, 255), 1)
for ($x = 0; $x -le $W; $x += 44) { $g.DrawLine($gridPen, $x, 0, $x, $H) }
for ($y = 22; $y -le $H; $y += 44) { $g.DrawLine($gridPen, 0, $y, $W, $y) }
$gridPen.Dispose()

$bar = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
  (New-Object System.Drawing.Point(0, 0)),
  (New-Object System.Drawing.Point($W, 0)),
  [System.Drawing.Color]::FromArgb(255, 255, 77, 90),
  [System.Drawing.Color]::FromArgb(255, 77, 141, 255))
$blend = New-Object System.Drawing.Drawing2D.ColorBlend
$blend.Colors = @(
  [System.Drawing.Color]::FromArgb(255, 255, 77, 90),
  [System.Drawing.Color]::FromArgb(255, 242, 193, 78),
  [System.Drawing.Color]::FromArgb(255, 77, 141, 255))
$blend.Positions = @(0.0, 0.5, 1.0)
$bar.InterpolationColors = $blend
$g.FillRectangle($bar, 0, 0, $W, 8)
$bar.Dispose()

$eyebrowFont = New-Font @('Segoe UI') 19 ([System.Drawing.FontStyle]::Bold)
$eyebrowBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 255, 216, 148))
$g.DrawString('THE PRESIDENTIAL DEBATE UNIVERSITY', $eyebrowFont, $eyebrowBrush, 70, 72)
$eyebrowFont.Dispose(); $eyebrowBrush.Dispose()

$titleFont = New-Font @('Bahnschrift', 'Segoe UI') 98 ([System.Drawing.FontStyle]::Bold)
$whiteBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 238, 243, 255))
$redBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 255, 90, 102))
$blueBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 91, 155, 255))
$g.DrawString('PRESIDENT', $titleFont, $whiteBrush, 64, 112)
$g.DrawString('LOUIE', $titleFont, $redBrush, 64, 216)
$louieWidth = $g.MeasureString('LOUIE ', $titleFont).Width
$g.DrawString('AI', $titleFont, $blueBrush, 64 + $louieWidth - 18, 216)
$titleFont.Dispose(); $whiteBrush.Dispose(); $redBrush.Dispose(); $blueBrush.Dispose()

$tagFont = New-Font @('Segoe UI') 27
$tagBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 200, 213, 234))
$g.DrawString('Think clearly. Argue sharply. Win with logic.', $tagFont, $tagBrush, 70, 352)
$tagFont.Dispose(); $tagBrush.Dispose()

$chipFont = New-Font @('Segoe UI') 18 ([System.Drawing.FontStyle]::Bold)
$chipText = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 219, 231, 255))
$chipFill = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(190, 12, 28, 54))
$chipPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(110, 128, 164, 255), 1.5)
$cx = [single]70
foreach ($label in @('227 lessons', 'The Big 100', 'Logic Lab', 'Debate tools')) {
  $tw = $g.MeasureString($label, $chipFont).Width
  $cw = [single]($tw + 12)
  $path = New-RoundRect $cx 418 $cw 44 22
  $g.FillPath($chipFill, $path)
  $g.DrawPath($chipPen, $path)
  $path.Dispose()
  $g.DrawString($label, $chipFont, $chipText, [single]($cx + 8), 430)
  $cx += $cw + 12
}
$chipFont.Dispose(); $chipText.Dispose(); $chipFill.Dispose(); $chipPen.Dispose()

$urlFont = New-Font @('Segoe UI') 25 ([System.Drawing.FontStyle]::Bold)
$urlBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 242, 193, 78))
$g.DrawString('presidentlouie-ai.pages.dev', $urlFont, $urlBrush, 70, 522)
$urlFont.Dispose(); $urlBrush.Dispose()

$smallFont = New-Font @('Segoe UI') 18
$smallBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 143, 163, 196))
$g.DrawString('Free to use. Works on phones and computers.', $smallFont, $smallBrush, 70, 564)
$smallFont.Dispose(); $smallBrush.Dispose()

# Medallion with the real Louie icon.
$mcx = [single]965; $mcy = [single]296
Draw-Glow $g $mcx $mcy 250 ([System.Drawing.Color]::FromArgb(70, 77, 141, 255)) 10
$discBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 10, 24, 46))
$g.FillEllipse($discBrush, $mcx - 186, $mcy - 186, 372, 372)
$discBrush.Dispose()
$ringPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(235, 242, 193, 78), 6)
$g.DrawEllipse($ringPen, $mcx - 190, $mcy - 190, 380, 380)
$ringPen.Dispose()
$icon = [System.Drawing.Image]::FromFile($iconPath)
$clipPath = New-Object System.Drawing.Drawing2D.GraphicsPath
$clipPath.AddEllipse($mcx - 176, $mcy - 176, 352, 352)
$g.SetClip($clipPath)
$g.DrawImage($icon, [single]($mcx - 176), [single]($mcy - 176), 352, 352)
$g.ResetClip()
$clipPath.Dispose()
$icon.Dispose()

$nameFont = New-Font @('Segoe UI') 21 ([System.Drawing.FontStyle]::Bold)
$nameBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 255, 226, 176))
$nameFormat = New-Object System.Drawing.StringFormat
$nameFormat.Alignment = [System.Drawing.StringAlignment]::Center
$g.DrawString('Professor Louie', $nameFont, $nameBrush, [single]($mcx - 200), 508, $nameFormat)
$nameFont.Dispose(); $nameBrush.Dispose(); $nameFormat.Dispose()

$g.Dispose()
$ogPath = Join-Path $public 'og-image.png'
$bmp.Save($ogPath, [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()

# --- Small icons ---
function Save-ResizedIcon([int]$size, [string]$name) {
  $src = [System.Drawing.Image]::FromFile($iconPath)
  $out = New-Object System.Drawing.Bitmap($size, $size)
  $og = [System.Drawing.Graphics]::FromImage($out)
  $og.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $og.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $og.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $og.DrawImage($src, 0, 0, $size, $size)
  $og.Dispose(); $src.Dispose()
  $out.Save((Join-Path $public $name), [System.Drawing.Imaging.ImageFormat]::Png)
  $out.Dispose()
}
Save-ResizedIcon 192 'louie-icon-192.png'
Save-ResizedIcon 180 'apple-touch-icon.png'

$ogInfo = Get-Item $ogPath
Write-Output "Wrote $($ogInfo.Name) ($($ogInfo.Length) bytes) and app icons."
