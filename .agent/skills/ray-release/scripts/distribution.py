"""Promote a verified build to the checkout's dist folder before any upload."""
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import time
import zipfile

from github_release import digest, require, version_assets


def inventory(folder, tag):
    return {p.name: [p.stat().st_size, digest(p)] for p in version_assets(folder, tag)}


def _safe(path, parent):
    require(path.parent == parent and path.resolve() == parent / path.name
            and not path.is_symlink() and not path.is_junction(), f"请核对目录或链接 {path}")
    return path


def _portable_matches(directory, archive):
    if not directory.is_dir():
        return False
    with zipfile.ZipFile(archive) as z:
        names = set(z.namelist())
        if names != {p.relative_to(directory.parent).as_posix() for p in directory.rglob("*") if p.is_file()}:
            return False
        for name in names:
            file = directory.parent / name
            if not file.resolve().is_relative_to(directory) or file.stat().st_size != z.getinfo(name).file_size:
                return False
            with z.open(name) as saved, file.open("rb") as current:
                while block := saved.read(1024 * 1024):
                    if block != current.read(len(block)):
                        return False
    return True


def _stage_parent(job, dist):
    # Prepare the Windows install in the user's normal application staging
    # area. A build workspace may be low-integrity, even on a developer PC.
    # Use same-volume rename for the verified files, never edit system ACLs.
    if os.name == "nt":
        local = Path(os.environ["LOCALAPPDATA"]).resolve(strict=True)
        if local.stat().st_dev == dist.stat().st_dev:
            app = _safe(local / "RayDesktopPet", local)
            stage = _safe(app / "Staging", app)
            stage.mkdir(parents=True, exist_ok=True)
            return stage
    return job


def _installed_files(dist, stem):
    return [dist / (stem + "-Single.exe"), dist / stem / "RayPet.exe"]


def _identity(dist, stem, files):
    paths = _installed_files(dist, stem) + [dist / stem / "_internal/pet/engine/electron.exe"]
    def identity(path):
        stat = path.stat()
        return [stat.st_dev, stat.st_ino, stat.st_mtime_ns]
    return {"path": str(dist), "files": files, "installed": [identity(path) for path in paths]}


def _check_launch(job, dist, stem, tag, files):
    # Exercise the actual deliverables in place with the user's normal Windows
    # temp and data directories. Only the application's test profile is used.
    catalog = json.loads((job / "catalog.json").read_bytes())
    report = Path(os.environ["LOCALAPPDATA"]) / "RayDesktopPet/test-session/checks/report.json"
    proof = _identity(dist, stem, files)
    timings = proof["tests"] = {}
    for exe in _installed_files(dist, stem):
        timings[exe.name] = {}
        for mode in ("--qa", "--smoke"):
            previous = report.stat().st_mtime_ns if report.is_file() else None
            started = time.monotonic()
            print("原路径启动检查", exe, mode, flush=True)
            subprocess.run([exe, mode], cwd=exe.parent, check=True, timeout=180,
                           creationflags=subprocess.CREATE_NO_WINDOW)
            timings[exe.name][mode] = round(time.monotonic() - started, 2)
            if mode == "--qa":
                require(report.is_file() and report.stat().st_mtime_ns != previous,
                        f"{exe.name} 未生成新的渲染报告。")
                rendered = json.loads(report.read_bytes())
                require(rendered.keys() == catalog.keys() and all(
                    {"front", "gaze", "blink", "hover", "pet"} == entry["shots"].keys()
                    for entry in rendered.values()), f"{exe.name} 实际加载的皮肤或姿态不完整。")
    require(inventory(dist, tag) == files, "测试期间发行附件发生变化。")
    (job / "dist-launch.json").write_text(json.dumps(proof, ensure_ascii=False, indent=2), encoding="utf8")


def promote(root, job, tag, expected):
    """Replace only managed outputs. Keep old files for recovery outside dist."""
    root = root.resolve(strict=True)
    dist = _safe(root / "dist", root)
    dist.mkdir(exist_ok=True)
    job = job.resolve(strict=True)
    require(job.is_relative_to(root / ".tools/packaging/builds"), "意外的构建目录。")
    source = job / "dist"
    require(inventory(source, tag) == expected, "构建文件与验收记录不符。")
    stem = f"RayPet-{tag}-Live2D-win-x64"
    portable = stem + "-Portable.zip"
    names = [stem, stem + "-Single.exe", portable, "SHA256SUMS.txt"]
    for name in names:
        _safe(dist / name, dist)
    proof = job / "dist-launch.json"
    if proof.is_file() and all((dist / n).is_file() and digest(dist / n) == expected[n][1] for n in names[1:]):
        if _portable_matches(dist / stem, dist / portable):
            last = json.loads(proof.read_bytes())
            if all(last.get(k) == v for k, v in _identity(dist, stem, expected).items()):
                return dist

    previous = set()
    manifest = dist / "SHA256SUMS.txt"
    if manifest.is_file():
        for old in re.findall(r"(?m)^[0-9a-f]{64}  (RayPet-v\d+\.\d+\.\d+-Live2D-win-x64)-Portable\.zip$",
                              manifest.read_text(encoding="ascii", errors="ignore")):
            previous.update((old, old + "-Portable.zip", old + "-Single.exe"))
    managed = [_safe(dist / n, dist) for n in sorted(previous.union(names))]
    with tempfile.TemporaryDirectory(dir=_stage_parent(job, dist), prefix="dist-stage-") as tmp:
        stage = Path(tmp).resolve(strict=True)
        for name in names[1:]:
            shutil.copy2(source / name, stage / name)
        require(inventory(stage, tag) == expected, "复制后的校验值与验收记录不符。")
        with zipfile.ZipFile(stage / portable) as z:
            require(all(name.startswith(stem + "/") and "\\" not in name and ":" not in name
                        and ".." not in name.split("/") for name in z.namelist()), "便携版目录异常。")
            z.extractall(stage)
        require((stage / stem / "RayPet.exe").is_file(), "便携目录缺少启动程序。")
        backup = Path(tempfile.mkdtemp(dir=job, prefix="previous-dist-")).resolve(strict=True)
        moved, installed = [], []
        try:
            for path in managed:
                if path.exists():
                    path.rename(backup / path.name)
                    moved.append(path)
            for name in names:
                (stage / name).rename(dist / name)
                installed.append(dist / name)
            require(inventory(dist, tag) == expected, "根目录 dist 的文件校验失败。")
            _check_launch(job, dist, stem, tag, expected)
        except BaseException:
            for path in reversed(installed):
                path.rename(stage / path.name)
            for path in reversed(moved):
                (backup / path.name).rename(path)
            raise
    return dist
