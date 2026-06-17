' Runs the RWA Control Panel server hidden on login (no browser, no terminal).
' Placed in the Windows Startup folder so the control page is always available
' at http://localhost:4000. It does NOT start the app itself — you click Start.
Set sh = CreateObject("WScript.Shell")
sh.CurrentDirectory = "D:\RWA-Tokenization-Workflow"
sh.Run "node control\control.mjs", 0, False
