# PyInstaller spec: one windowed .exe, bundling the dashboard (static/) and the dynamic imports.
from PyInstaller.utils.hooks import collect_data_files, collect_submodules

# Volkswagen group: CarConnectivity finds its connectors with pkgutil, so they must be bundled explicitly
hidden = (collect_submodules("uvicorn") + collect_submodules("myskoda") + collect_submodules("keyring.backends")
          + collect_submodules("carconnectivity") + collect_submodules("carconnectivity_connectors")
          + collect_submodules("carconnectivity_plugins") + ["pystray._win32", "httptools", "websockets"])
data = [("../static", "static")] + collect_data_files("carconnectivity") + collect_data_files("carconnectivity_connectors")

a = Analysis(["../run.py"], pathex=[".."], datas=data, hiddenimports=hidden,
             excludes=["tkinter", "pytest"])
pyz = PYZ(a.pure)
exe = EXE(pyz, a.scripts, a.binaries, a.datas, [], name="EnyaqMonitor", icon="icon.ico",
          console=False, upx=False)
