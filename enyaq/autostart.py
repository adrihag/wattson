"""'Démarrer avec Windows': a per-user Run registry entry (no admin rights, easy to toggle)."""

import sys
from pathlib import Path

from . import config

RUN_KEY = r"Software\Microsoft\Windows\CurrentVersion\Run"
NAME = "Wattson"
OLD_NAME = "EnyaqMonitor"   # entry written by the app before it was renamed


def command() -> str:
    """The packaged .exe, or pythonw.exe (no console window) running run.py, with absolute paths."""
    if config.FROZEN:
        return f'"{sys.executable}" --autostart'
    pythonw = config.ROOT / ".venv" / "Scripts" / "pythonw.exe"
    if not pythonw.exists():
        pythonw = Path(sys.executable).with_name("pythonw.exe")
    return f'"{pythonw}" "{config.ROOT / "run.py"}"'


def _winreg():
    if sys.platform != "win32":
        return None
    import winreg

    return winreg


def is_enabled() -> bool:
    reg = _winreg()
    if reg is None:
        return False
    try:
        with reg.OpenKey(reg.HKEY_CURRENT_USER, RUN_KEY) as k:
            value, _ = reg.QueryValueEx(k, NAME)
    except FileNotFoundError:
        return False
    return (sys.executable if config.FROZEN else str(config.ROOT / "run.py")) in value   # an entry left by another copy of the app doesn't count


def migrate() -> None:
    """Version < 2 registered itself as EnyaqMonitor: replace that entry by ours (only if it was there)."""
    reg = _winreg()
    if reg is None:
        return
    try:
        with reg.OpenKey(reg.HKEY_CURRENT_USER, RUN_KEY, 0, reg.KEY_SET_VALUE | reg.KEY_QUERY_VALUE) as k:
            reg.QueryValueEx(k, OLD_NAME)
            reg.DeleteValue(k, OLD_NAME)
    except (FileNotFoundError, OSError):
        return
    enable()


def enable() -> None:
    reg = _winreg()
    if reg is None:
        raise OSError("Windows uniquement")
    with reg.CreateKey(reg.HKEY_CURRENT_USER, RUN_KEY) as k:
        reg.SetValueEx(k, NAME, 0, reg.REG_SZ, command())


def disable() -> None:
    reg = _winreg()
    if reg is None:
        return
    try:
        with reg.OpenKey(reg.HKEY_CURRENT_USER, RUN_KEY, 0, reg.KEY_SET_VALUE) as k:
            reg.DeleteValue(k, NAME)
    except FileNotFoundError:
        pass
