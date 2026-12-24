Set WshShell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
appDir = fso.GetParentFolderName(WScript.ScriptFullName)
electronExe = appDir & "\node_modules\electron\dist\electron.exe"
If fso.FileExists(electronExe) Then
  WshShell.CurrentDirectory = appDir
  WshShell.Run """" & electronExe & """ """ & appDir & """", 0, False
Else
  MsgBox "Electron binary not found. Run: node node_modules/electron/install.js", 16, "VitalDeck"
End If
