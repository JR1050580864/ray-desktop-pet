"""Build the offline Windows x64 Live2D pair from an already checked source tree."""
import argparse
import hashlib
from importlib.metadata import distribution
import json
import os
from pathlib import Path
import platform
import re
import shutil
import struct
import subprocess
import sys
import zipfile

from stage_live2d import stage


def build(repo, job, commit):
    if sys.platform != "win32" or platform.machine().lower() not in ("amd64", "x86_64") or struct.calcsize("P") != 8:
        raise RuntimeError("Use 64-bit Python on Windows x64")
    if not re.fullmatch(r"[0-9a-f]{40}", commit):
        raise ValueError("Expected full 40-character commit SHA")
    if not job.is_absolute() or not repo.is_absolute():
        raise ValueError("--source and --job must be absolute paths")
    job.mkdir(parents=True, exist_ok=True)
    if any(job.iterdir()):
        raise FileExistsError(f"Refusing to overwrite existing build: {job}")

    here = Path(__file__).resolve().parent
    runtime = repo / "runtime"
    modules = runtime / "node_modules"
    pkg = json.loads((runtime / "package.json").read_text(encoding="utf8"))
    version = pkg["version"]
    if not re.fullmatch(r"\d+\.\d+\.\d+", version) or any(int(i) > 65535 for i in version.split(".")):
        raise ValueError("Windows release version must be X.Y.Z with each number in 0–65535")
    name = f"RayPet-v{version}-Live2D-win-x64"
    dist = job / "dist"
    target = job / "payload"
    target.mkdir()
    print("Build directory", job, flush=True)
    for key in ("electron", "pngjs"):
        pin = pkg["dependencies"][key]
        found = json.loads((modules / key / "package.json").read_text(encoding="utf8"))["version"]
        if found != pin:
            raise RuntimeError(f"{key} version mismatch: {found} / {pin}")
    if (modules / "electron/dist/version").read_text().strip() != pkg["dependencies"]["electron"]:
        raise RuntimeError("Electron binary version mismatch")

    main, sheet = stage(repo, target, pkg)
    licenses = target / "licenses"
    licenses.mkdir()
    shutil.copyfile(Path(sys.base_prefix) / "LICENSE.txt", licenses / "Python.txt")
    p = distribution("pyinstaller")
    shutil.copyfile(next(p.locate_file(f) for f in p.files if f.name == "COPYING.txt"), licenses / "PyInstaller.txt")

    # Reuse the current app's PNG tray artwork for the Windows launcher.
    tray = main[main.index("function trayIcon()"):main.index("function failure(")]
    js = "const {PNG}=require('pngjs'),nativeImage={createFromBuffer:b=>b};\n"+tray+"\nprocess.stdout.write(trayIcon())"
    pic = subprocess.check_output(["node", "-e", js], cwd=runtime)
    if not pic.startswith(b"\x89PNG\r\n"):
        raise ValueError("Invalid tray icon")
    (job/"ray.ico").write_bytes(struct.pack("<HHHBBBBHHII",0,1,1,48,48,0,0,1,32,len(pic),22)+pic)
    ver = tuple(map(int,version.split(".")))+(0,)
    (job/"version.txt").write_text(f"""VSVersionInfo(
ffi=FixedFileInfo(filevers={ver}, prodvers={ver}, mask=63, flags=0, OS=0x40004, fileType=1, subtype=0, date=(0,0)),
kids=[StringFileInfo([StringTable('080404b0',[
 StringStruct('FileDescription','莱伊桌宠 · Live2D'),
 StringStruct('FileVersion','{version}.0'), StringStruct('InternalName','RayPet'),
 StringStruct('ProductName','莱伊桌宠'), StringStruct('ProductVersion','{version}'),
 StringStruct('OriginalFilename','RayPet.exe')])]),
 VarFileInfo([VarStruct('Translation',[2052,1200])])])""", encoding="utf8")
    outfits = "、".join(f"{key} {value}" for key, value in sheet["outfits"].items())
    info = fr"""莱伊桌宠    Live2D    v{version}    Windows x64
项目快照    {commit}

完整解压后，双击 RayPet.exe。请保留同目录的 _internal 文件夹。
无需另装 Python、Node.js 或 Electron。莱伊启动后会出现在主屏右下方。
如窗口不在视野内，单击系统托盘的兔子图标可复位。

操作
  右键人物或托盘图标可查看菜单。滚轮缩放，按住左键拖动移动。
  在头顶停留或轻轻来回抚摸。双击换装，点击角色后按 1、2、3、4 指定服饰。
  {outfits}。
  按 Esc 或在托盘菜单中选择退出。

本地数据
  配置和缓存位于 %LOCALAPPDATA%\RayDesktopPet。
  主程序和四套服饰均可离线运行。

组件许可
  _internal\pet\engine 下的 LICENSE 和 LICENSES.chromium.html
  _internal\pet\runtime\lib 中的 LICENSE-runtime 和 LICENSE-web
  _internal\pet\runtime\node_modules\pngjs 下的 LICENSE
  _internal\pet\licenses 中的 Python 与 PyInstaller 许可
"""
    env = dict(os.environ, RAY_BUILD_NAME=name, RAY_BUILD_JOB=str(job),
               PYINSTALLER_CONFIG_DIR=str(job/"cache"),PYTHONUTF8="1")
    subprocess.run([sys.executable, "-m", "PyInstaller", "--log-level=WARN",
                    "--distpath", str(dist), "--workpath", str(job/"work"), str(here/"RayPet.spec")],
                   check=True,cwd=repo,env=env)
    portable = dist/name
    (portable/"使用说明.txt").write_text(info,encoding="utf-8-sig")
    single = dist/(name+"-Single.exe")
    archive = dist/(name+"-Portable.zip")
    with zipfile.ZipFile(archive,"w",zipfile.ZIP_DEFLATED,compresslevel=6) as z:
        for file in sorted(portable.rglob("*")):
            if file.is_file():
                z.write(file,file.relative_to(dist))
    entries = []
    for file in [single,archive]:
        with file.open("rb") as f:
            entries.append(hashlib.file_digest(f,"sha256").hexdigest()+"  "+file.name)
        print(file.name,file.stat().st_size,flush=True)
    (dist/"SHA256SUMS.txt").write_text("\n".join(entries)+"\n",encoding="ascii",newline="\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--job", type=Path, required=True)
    parser.add_argument("--source", type=Path, required=True)
    parser.add_argument("--commit", required=True)
    args = parser.parse_args()
    build(args.source, args.job, args.commit)
