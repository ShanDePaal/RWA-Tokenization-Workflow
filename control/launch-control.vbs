' Double-click to open the RWA Control Panel with no terminal window.
' Starts the control server hidden (if not already running) and opens the page.
Set sh = CreateObject("WScript.Shell")
sh.CurrentDirectory = "D:\RWA-Tokenization-Workflow"
sh.Run "node control\control.mjs", 0, False
WScript.Sleep 1500
sh.Run "http://localhost:4000"
