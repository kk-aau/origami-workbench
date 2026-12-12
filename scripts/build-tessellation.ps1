#requires -Version 5.1
$ErrorActionPreference = 'Stop'
$taskRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
Set-Location -LiteralPath $taskRoot
$pythonExe = Join-Path $taskRoot '.venv/Scripts/python.exe'
if (-not (Test-Path -LiteralPath $pythonExe)) { throw 'Build-only Python environment missing. See README.' }
# PyInstaller can report a successful build even if a lazy runtime import is
# missing. Verify the photo stage's native modules before replacing the engine.
& $pythonExe -B -c "import cv2, cairo; from cairo import ImageSurface"
if ($LASTEXITCODE -ne 0) { throw 'Photo engine dependencies missing. Install requirements-lock.txt into the project .venv.' }
$packageArgs = @(
    '-m', 'PyInstaller', '--noconfirm', '--distpath', 'build/tessellation',
    '--workpath', 'build/pyinstaller', 'backend/zhezhi-tess.spec'
)
& $pythonExe @packageArgs
if ($LASTEXITCODE -ne 0) { throw 'Tessellation packaging failed.' }
