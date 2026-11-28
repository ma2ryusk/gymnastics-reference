# Draws the "GYM / REF" icons (navy background, orange text) into ..\icons
# Run: powershell -ExecutionPolicy Bypass -File tools\make-icons.ps1
Add-Type -AssemblyName System.Drawing

$out = Join-Path $PSScriptRoot '..\icons'
New-Item -ItemType Directory -Force $out | Out-Null

$navy = [System.Drawing.ColorTranslator]::FromHtml('#0f2342')
$orange = [System.Drawing.ColorTranslator]::FromHtml('#ea580c')

function New-Icon([int]$size, [string]$name, [double]$textWidth, [bool]$rounded) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'
  $g.PixelOffsetMode = 'HighQuality'

  $bg = New-Object System.Drawing.SolidBrush $navy
  if ($rounded) {
    $d = [single]($size * 0.4)
    $max = [single]($size - $d)
    $shape = New-Object System.Drawing.Drawing2D.GraphicsPath
    $shape.AddArc(0, 0, $d, $d, 180, 90)
    $shape.AddArc($max, 0, $d, $d, 270, 90)
    $shape.AddArc($max, $max, $d, $d, 0, 90)
    $shape.AddArc(0, $max, $d, $d, 90, 90)
    $shape.CloseFigure()
    $g.FillPath($bg, $shape)
  } else {
    $g.FillRectangle($bg, 0, 0, $size, $size)
  }

  # Draw the two lines as outlines, then scale and center them exactly
  $family = New-Object System.Drawing.FontFamily 'Arial Black'
  $format = [System.Drawing.StringFormat]::GenericTypographic.Clone()
  $format.Alignment = 'Center'
  $text = New-Object System.Drawing.Drawing2D.GraphicsPath
  $text.AddString('GYM', $family, 0, 100, (New-Object System.Drawing.PointF 0, 0), $format)
  $text.AddString('REF', $family, 0, 100, (New-Object System.Drawing.PointF 0, 90), $format)
  $b = $text.GetBounds()
  $scale = [single](($size * $textWidth) / $b.Width)
  $m = New-Object System.Drawing.Drawing2D.Matrix
  $m.Translate([single]($size / 2), [single]($size / 2))
  $m.Scale($scale, $scale)
  $m.Translate([single](-($b.X + $b.Width / 2)), [single](-($b.Y + $b.Height / 2)))
  $text.Transform($m)
  $g.FillPath((New-Object System.Drawing.SolidBrush $orange), $text)

  $bmp.Save((Join-Path $out $name), [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose()
  $bmp.Dispose()
}

New-Icon 32  'favicon-32.png'       0.88 $true
New-Icon 180 'apple-touch-icon.png' 0.68 $false
New-Icon 192 'icon-192.png'         0.64 $false
New-Icon 512 'icon-512.png'         0.64 $false
