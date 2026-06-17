# Creates Desktop + Startup shortcuts for the RWA Control Panel on this machine.
# Path-independent — uses wherever the repo currently lives. Run once:
#   powershell -ExecutionPolicy Bypass -File scripts\install-shortcuts.ps1

$repo = Split-Path -Parent $PSScriptRoot
$ws = New-Object -ComObject WScript.Shell
$desktop = [Environment]::GetFolderPath("Desktop")
$startup = [Environment]::GetFolderPath("Startup")

# Desktop: opens the control panel (with browser)
$d = $ws.CreateShortcut((Join-Path $desktop "RWA Control Panel.lnk"))
$d.TargetPath = "wscript.exe"
$d.Arguments = "`"$repo\control\launch-control.vbs`""
$d.WorkingDirectory = $repo
$d.IconLocation = "shell32.dll,13"
$d.Description = "Open the RWA Workflow control panel"
$d.Save()

# Startup: runs the control server hidden on login
$s = $ws.CreateShortcut((Join-Path $startup "RWA Control Panel.lnk"))
$s.TargetPath = "wscript.exe"
$s.Arguments = "`"$repo\control\autostart-control.vbs`""
$s.WorkingDirectory = $repo
$s.Save()

Write-Host "Installed shortcuts:"
Write-Host "  Desktop -> RWA Control Panel.lnk"
Write-Host "  Startup -> RWA Control Panel.lnk (auto-runs control server on login)"
