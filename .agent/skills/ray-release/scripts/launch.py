"""Run the packaged Electron app from PyInstaller's private payload tree."""
import ctypes
import os
from pathlib import Path
import subprocess
import sys


def start():
    root = Path(sys._MEIPASS) / "pet"
    exe = root / "engine" / "electron.exe"
    cwd = root / "runtime"
    mode = next((arg for arg in sys.argv[1:] if arg in ("--smoke", "--qa", "--2d")), "--2d")
    if not exe.is_file() or not (cwd / "main.cjs").is_file():
        raise FileNotFoundError("缺少运行文件。请将发行包完整解压到同一目录后重试。")
    env = os.environ.copy()
    for key in ("ELECTRON_RUN_AS_NODE", "NODE_OPTIONS", "NODE_PATH", "ELECTRON_NO_ASAR"):
        env.pop(key, None)
    base = Path(env["LOCALAPPDATA"]) / "RayDesktopPet"
    session = base / ("test-session" if mode in ("--qa", "--smoke") else "session")
    session.mkdir(parents=True, exist_ok=True)
    env["RAY_PACKAGED_DATA"] = str(session)
    # The child needs Electron's own DLL search order. Keep the bootloader
    # alive until it exits, including when running from a temporary folder.
    if not ctypes.windll.kernel32.SetDllDirectoryW(None):
        raise ctypes.WinError()
    return subprocess.run([str(exe), str(cwd), mode], cwd=cwd, env=env,
                          creationflags=subprocess.CREATE_NO_WINDOW).returncode


if __name__ == "__main__":
    try:
        code = start()
    except Exception as exc:
        if not any(s in sys.argv for s in ("--smoke", "--qa")):
            ctypes.windll.user32.MessageBoxW(None, str(exc), "莱伊桌宠启动失败", 0x10)
        code = 1
    sys.exit(code)
