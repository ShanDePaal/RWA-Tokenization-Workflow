' Double-click to open the RWA Control Panel with no terminal window.
' Path-independent: works wherever the repo lives.
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
repo = fso.GetParentFolderName(fso.GetParentFolderName(WScript.ScriptFullName))
sh.CurrentDirectory = repo
sh.Run "node control\control.mjs", 0, False
WScript.Sleep 1500
sh.Run "http://localhost:4000"
