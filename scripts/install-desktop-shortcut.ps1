$ErrorActionPreference = 'Stop'

$desktop = [Environment]::GetFolderPath('DesktopDirectory')
if (-not $desktop -or -not (Test-Path -LiteralPath $desktop -PathType Container)) {
    throw 'Windows did not report a usable desktop folder.'
}

$launcher = Join-Path $PSScriptRoot 'launch-fesm.cmd'
$shortcutPath = Join-Path $desktop 'FESM.lnk'
if (Test-Path -LiteralPath $shortcutPath) {
    throw "A shortcut already exists at $shortcutPath. Move or rename it before installing again."
}

$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = $env:ComSpec
$shortcut.Arguments = '/d /c ""' + $launcher + '""'
$shortcut.WorkingDirectory = Split-Path -Parent $PSScriptRoot
$shortcut.Description = 'Start the local FESM server and open it in your browser'
$shortcut.Save()
Write-Host "Created $shortcutPath"
