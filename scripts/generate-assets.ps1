Add-Type -AssemblyName System.Drawing

$appDir = Split-Path -Parent $PSScriptRoot
$assetsDir = Join-Path $appDir "assets"
$storeDir = "C:\Users\turan\.gemini\antigravity\scratch\android-store-kit\vitaldeck"
$oppoDir = "C:\Users\turan\.gemini\antigravity\scratch\android-store-kit\oppo\vitaldeck"
$hubIcon = "C:\Users\turan\.gemini\antigravity\scratch\deck-apps-hub\docs\icons\vitaldeck.png"
New-Item -ItemType Directory -Force -Path $assetsDir, $storeDir, $oppoDir | Out-Null

function Draw-VitalDeckIcon([int]$size, [bool]$rgb24, [string]$outPath) {
  $fmt = if ($rgb24) { [System.Drawing.Imaging.PixelFormat]::Format24bppRgb } else { [System.Drawing.Imaging.PixelFormat]::Format32bppArgb }
  $bmp = New-Object System.Drawing.Bitmap($size, $size, $fmt)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit

  $bg = [System.Drawing.Color]::FromArgb(255, 21, 20, 18) # #151412
  $g.Clear($bg)

  $s = $size / 512.0
  # Outer bezel stroke
  $bezelPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255, 46, 44, 40), [float](6 * $s))
  $g.DrawRectangle($bezelPen, [float](28 * $s), [float](28 * $s), [float](456 * $s), [float](456 * $s))

  # Background arc track
  $trackPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255, 44, 41, 37), [float](28 * $s))
  $g.DrawEllipse($trackPen, [float](110 * $s), [float](110 * $s), [float](292 * $s), [float](292 * $s))

  # International Orange readiness arc
  $orangePen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255, 255, 77, 28), [float](28 * $s))
  $orangePen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $orangePen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $g.DrawArc($orangePen, [float](110 * $s), [float](110 * $s), [float](292 * $s), [float](292 * $s), -90, 240)

  # Crisp bone-white ECG waveform
  $ecgPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255, 244, 241, 234), [float](20 * $s))
  $ecgPen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $ecgPen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $ecgPen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
  $pts = [System.Drawing.PointF[]]@(
    (New-Object System.Drawing.PointF ([float](116*$s)), ([float](262*$s))),
    (New-Object System.Drawing.PointF ([float](184*$s)), ([float](262*$s))),
    (New-Object System.Drawing.PointF ([float](214*$s)), ([float](196*$s))),
    (New-Object System.Drawing.PointF ([float](248*$s)), ([float](326*$s))),
    (New-Object System.Drawing.PointF ([float](284*$s)), ([float](184*$s))),
    (New-Object System.Drawing.PointF ([float](314*$s)), ([float](262*$s))),
    (New-Object System.Drawing.PointF ([float](392*$s)), ([float](262*$s)))
  )
  $g.DrawLines($ecgPen, $pts)

  # Live emerald sensor dot
  $emBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 16, 185, 129))
  $g.FillEllipse($emBrush, [float](384*$s), [float](248*$s), [float](28*$s), [float](28*$s))

  $g.Dispose()
  $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}

function Save-Ico([string]$pngPath, [string]$icoPath) {
  $bytes = [System.IO.File]::ReadAllBytes($pngPath)
  $fs = [System.IO.File]::Create($icoPath)
  $bw = New-Object System.IO.BinaryWriter($fs)
  $bw.Write([uint16]0) # reserved
  $bw.Write([uint16]1) # type icon
  $bw.Write([uint16]1) # count
  $bw.Write([byte]0)   # width 256
  $bw.Write([byte]0)   # height 256
  $bw.Write([byte]0)   # colors
  $bw.Write([byte]0)   # reserved
  $bw.Write([uint16]1) # planes
  $bw.Write([uint16]32)# bpp
  $bw.Write([uint32]$bytes.Length)
  $bw.Write([uint32]22)
  $bw.Write($bytes)
  $bw.Close()
  $fs.Close()
}

function Draw-EditorialCard([int]$w, [int]$h, [string]$kicker, [string]$title, [string]$subtitle, [string[]]$metrics, [string]$heroText, [System.Drawing.Color]$ringColor, [int]$sweepDeg, [string]$outPath) {
  $bmp = New-Object System.Drawing.Bitmap($w, $h, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit

  $paper = [System.Drawing.Color]::FromArgb(255, 242, 238, 228) # #f2eee4
  $carbon = [System.Drawing.Color]::FromArgb(255, 21, 20, 18)   # #151412
  $orange = [System.Drawing.Color]::FromArgb(255, 255, 77, 28)  # #ff4d1c
  $muted = [System.Drawing.Color]::FromArgb(255, 92, 87, 78)    # #5c574e
  $bone = [System.Drawing.Color]::FromArgb(255, 244, 241, 234)  # #f4f1ea

  $g.Clear($paper)
  $orangeBrush = New-Object System.Drawing.SolidBrush($orange)
  $carbonBrush = New-Object System.Drawing.SolidBrush($carbon)
  $mutedBrush = New-Object System.Drawing.SolidBrush($muted)
  $boneBrush = New-Object System.Drawing.SolidBrush($bone)

  $pad = [int]($w * 0.08)
  # Top rule
  $g.FillRectangle($orangeBrush, 0, 0, $w, [int]($h * 0.012))

  $fKick = New-Object System.Drawing.Font("Consolas", [float]($w * 0.024), [System.Drawing.FontStyle]::Bold)
  $fTitle = New-Object System.Drawing.Font("Georgia", [float]($w * 0.064), [System.Drawing.FontStyle]::Bold)
  $fSub = New-Object System.Drawing.Font("Segoe UI", [float]($w * 0.031), [System.Drawing.FontStyle]::Regular)
  $fMetric = New-Object System.Drawing.Font("Consolas", [float]($w * 0.0235), [System.Drawing.FontStyle]::Bold)

  $g.DrawString($kicker, $fKick, $orangeBrush, $pad, [int]($h * 0.07))
  $g.DrawString($title, $fTitle, $carbonBrush, (New-Object System.Drawing.RectangleF ([float]$pad), ([float]($h*0.11)), ([float]($w - 2*$pad)), ([float]($h*0.15))))
  $g.DrawString($subtitle, $fSub, $mutedBrush, (New-Object System.Drawing.RectangleF ([float]$pad), ([float]($h*0.26)), ([float]($w - 2*$pad)), ([float]($h*0.11))))

  # Matte-carbon hardware deck panel
  $deckY = [int]($h * 0.39)
  $deckH = [int]($h * 0.45)
  $g.FillRectangle($carbonBrush, $pad, $deckY, ($w - 2*$pad), $deckH)
  $bPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255, 48, 45, 40), 4)
  $g.DrawRectangle($bPen, $pad, $deckY, ($w - 2*$pad), $deckH)

  # Draw stylized readiness arc
  $cx = [int]($w / 2)
  $ringSize = [int]($w * 0.34)
  $ringY = $deckY + [int]($deckH * 0.12)
  $trackPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255, 44, 41, 37), [float]($w*0.02))
  $g.DrawEllipse($trackPen, ($cx - [int]($ringSize/2)), $ringY, $ringSize, $ringSize)
  $arcPen = New-Object System.Drawing.Pen($ringColor, [float]($w*0.02))
  $arcPen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $arcPen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $g.DrawArc($arcPen, ($cx - [int]($ringSize/2)), $ringY, $ringSize, $ringSize, -90, $sweepDeg)
  $fBig = New-Object System.Drawing.Font("Consolas", [float]($w * 0.064), [System.Drawing.FontStyle]::Bold)
  $sf = New-Object System.Drawing.StringFormat
  $sf.Alignment = [System.Drawing.StringAlignment]::Center
  $sf.LineAlignment = [System.Drawing.StringAlignment]::Center
  $g.DrawString($heroText, $fBig, $boneBrush, (New-Object System.Drawing.RectangleF ([float]($cx - $ringSize/2)), ([float]$ringY), ([float]$ringSize), ([float]$ringSize)), $sf)

  # Metric rows
  $my = [float]($deckY + [int]($deckH * 0.61))
  $mBoxW = [float]($w - 2 * $pad - 96)
  $mBoxH = [float]($deckH * 0.11)
  $mX = [float]($pad + 62)
  $leftSf = New-Object System.Drawing.StringFormat
  $leftSf.Alignment = [System.Drawing.StringAlignment]::Near
  $leftSf.LineAlignment = [System.Drawing.StringAlignment]::Near
  foreach ($m in $metrics) {
    $g.FillEllipse($orangeBrush, [float]($pad + 36), [float]($my + 10), [float]12, [float]12)
    $rect = New-Object System.Drawing.RectangleF($mX, $my, $mBoxW, $mBoxH)
    $g.DrawString([string]$m, $fMetric, $boneBrush, $rect, $leftSf)
    $my = [float]($my + [int]($deckH * 0.115))
  }

  $g.DrawString("FREE · AD-FREE · LOCAL-FIRST · HEALTH CONNECT", $fKick, $mutedBrush, $pad, [int]($h * 0.90))
  $g.Dispose()
  $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}

# Generate Icons
$icon512 = Join-Path $assetsDir "icon-512.png"
$icon256 = Join-Path $assetsDir "icon.png"
$icon114 = Join-Path $storeDir "icon-114.png"
Draw-VitalDeckIcon 512 $false $icon512
Draw-VitalDeckIcon 256 $false $icon256
Draw-VitalDeckIcon 114 $false $icon114
Draw-VitalDeckIcon 512 $true (Join-Path $oppoDir "icon-512-rgb24.png")
Copy-Item -Force $icon512 (Join-Path $storeDir "icon-512.png")
Copy-Item -Force $icon512 (Join-Path $oppoDir "icon-512-original.png")
Copy-Item -Force $icon512 $hubIcon
Save-Ico $icon256 (Join-Path $assetsDir "icon.ico")

# Feature graphic 1024x500 & OPPO cover 1080x594
function Draw-Banner([int]$w, [int]$h, [string]$outPath) {
  $bmp = New-Object System.Drawing.Bitmap($w, $h, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.Clear([System.Drawing.Color]::FromArgb(255, 21, 20, 18))
  $orange = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 255, 77, 28))
  $bone = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 244, 241, 234))
  $dim = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 163, 158, 147))
  $g.FillRectangle($orange, 0, 0, $w, 12)
  $fK = New-Object System.Drawing.Font("Consolas", [float]($h * 0.042), [System.Drawing.FontStyle]::Bold)
  $fT = New-Object System.Drawing.Font("Georgia", [float]($h * 0.16), [System.Drawing.FontStyle]::Bold)
  $fS = New-Object System.Drawing.Font("Segoe UI", [float]($h * 0.056))
  $g.DrawString("DECK SERIES // EVIDENCE PHYSIOLOGY LAB", $fK, $orange, 56, [int]($h*0.18))
  $g.DrawString("VitalDeck", $fT, $bone, 52, [int]($h*0.28))
  $g.DrawString("Oppo Watch X3 · Health Connect · Zero-Subscription Recovery & Sleep Science", $fS, $dim, 56, [int]($h*0.64))
  $g.Dispose()
  $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}

Draw-Banner 1024 500 (Join-Path $storeDir "feature-graphic-1024x500.png")
Draw-Banner 1080 594 (Join-Path $oppoDir "cover-1080x594.png")

# 3x strict 24-bit RGB editorial screenshots (1080x1920)
$cEm = [System.Drawing.Color]::FromArgb(255, 16, 185, 129)
$cBl = [System.Drawing.Color]::FromArgb(255, 96, 165, 250)
$cOr = [System.Drawing.Color]::FromArgb(255, 255, 87, 34)
Draw-EditorialCard 1080 1920 "VITALDECK // 01 RECOVERY" "Peer-Reviewed Readiness" "Transparent lnRMSSD z-scores, RHR, Skin ΔT & SWC bands — zero black-box subscriptions." @("lnRMSSD 7d Rolling + SWC (Plews 2013)", "Zero Black-Box Formula Audit Table", "Multi-Signal Physiological Deviation Alerts") "84%" $cEm 265 (Join-Path $oppoDir "screenshot-1-1080x1920.png")
Draw-EditorialCard 1080 1920 "VITALDECK // 02 SLEEP LAB" "Sleep Lab & SRI" "Interactive hypnogram, NSF quality criteria, Sleep Regularity Index & Social Jetlag." @("Hypnogram + Nocturnal HR Nadir", "SRI (Phillips 2017) & MSFsc (Roenneberg 2012)", "14d Debt (Van Dongen 2003) + PSG Caveats") "91" $cBl 305 (Join-Path $oppoDir "screenshot-2-1080x1920.png")
Draw-EditorialCard 1080 1920 "VITALDECK // 03 SYNC & AI" "Oppo Watch X3 + Desktop" "On-device Health Connect reader, LAN/Tailscale Desktop sync & evidence-grounded AI." @("16+ Health Connect Record Types + Audit", "Paired Phone ↔ Windows Desktop Sync", "Pearson r / BH-FDR / Cohen d Statistics") "16+" $cOr 245 (Join-Path $oppoDir "screenshot-3-1080x1920.png")
Copy-Item -Force (Join-Path $oppoDir "screenshot-1-1080x1920.png") (Join-Path $storeDir "screenshot-1-1080x1920.png")
Copy-Item -Force (Join-Path $oppoDir "screenshot-2-1080x1920.png") (Join-Path $storeDir "screenshot-2-1080x1920.png")

# Android adaptive mipmaps using existing workspace generator
& "C:\Users\turan\.gemini\antigravity\scratch\generate-android-icons.ps1" -SourceIcon $icon512 -AndroidResDir (Join-Path $appDir "android\app\src\main\res") -BgColorHex "#151412"
Write-Output "All VitalDeck icons and store assets generated!"
