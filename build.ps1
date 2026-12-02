# Builds dist\Wattson.exe (needs the project venv with requirements + pyinstaller).
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
.\.venv\Scripts\python -m pytest -q
.\.venv\Scripts\python -m PyInstaller --noconfirm --clean --distpath dist --workpath build packaging\wattson.spec
$exe = "dist\Wattson.exe"
$h = (Get-FileHash $exe -Algorithm SHA256).Hash.ToLower()
"$h  Wattson.exe" | Set-Content -Encoding ascii "dist\Wattson.exe.sha256"
"{0:N1} Mo - sha256 {1}" -f ((Get-Item $exe).Length / 1MB), $h
