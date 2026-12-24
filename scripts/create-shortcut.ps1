$appDir = Split-Path -Parent $PSScriptRoot
$wsh = New-Object -ComObject WScript.Shell
$ico = Join-Path $appDir "assets\icon.ico"
$vbs = Join-Path $appDir "launch.vbs"

foreach ($folder in @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'))) {
  $lnkPath = Join-Path $folder "VitalDeck.lnk"
  $sc = $wsh.CreateShortcut($lnkPath)
  $sc.TargetPath = "C:\Windows\System32\wscript.exe"
  $sc.Arguments = "`"$vbs`""
  $sc.WorkingDirectory = $appDir
  if (Test-Path $ico) { $sc.IconLocation = "$ico,0" }
  $sc.Description = "VitalDeck — Physiological Telemetry & Recovery Lab"
  $sc.Save()
  Write-Output "Created shortcut: $lnkPath"
}
