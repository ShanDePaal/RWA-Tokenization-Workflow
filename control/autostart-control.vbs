' Runs the RWA Control Panel server hidden on login (no browser, no terminal).
' Path-independent: works wherever the repo lives. Put a shortcut to this in the
' Windows Startup folder so the control page is always available at localhost:4000.
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
repo = fso.GetParentFolderName(fso.GetParentFolderName(WScript.ScriptFullName))
sh.CurrentDirectory = repo
sh.Run "node control\control.mjs", 0, False
