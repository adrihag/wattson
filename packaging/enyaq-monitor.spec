# PyInstaller spec: one windowed .exe, bundling the dashboard (static/) and the dynamic imports.
from PyInstaller.utils.hooks import collect_submodules

hidden = (collect_submodules("uvicorn") + collect_submodules("myskoda") + collect_submodules("keyring.backends")
          + ["pystray._win32", "httptools", "websockets"])

a = Analysis(["../run.py"], pathex=[".."], datas=[("../static", "static")], hiddenimports=hidden,
             excludes=["tkinter", "pytest"])
pyz = PYZ(a.pure)
exe = EXE(pyz, a.scripts, a.binaries, a.datas, [], name="EnyaqMonitor", icon="icon.ico",
          console=False, upx=False)
