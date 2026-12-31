"""Promote a verified build to the checkout's dist folder before any upload."""
from pathlib import Path
import re
import shutil
import tempfile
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
    if all((dist / n).is_file() and digest(dist / n) == expected[n][1] for n in names[1:]):
        if _portable_matches(dist / stem, dist / portable):
            return dist

    previous = set()
    manifest = dist / "SHA256SUMS.txt"
    if manifest.is_file():
        for old in re.findall(r"(?m)^[0-9a-f]{64}  (RayPet-v\d+\.\d+\.\d+-Live2D-win-x64)-Portable\.zip$",
                              manifest.read_text(encoding="ascii", errors="ignore")):
            previous.update((old, old + "-Portable.zip", old + "-Single.exe"))
    managed = [_safe(dist / n, dist) for n in sorted(previous.union(names))]
    with tempfile.TemporaryDirectory(dir=job, prefix="dist-stage-") as tmp:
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
        except BaseException:
            for path in reversed(installed):
                path.rename(stage / path.name)
            for path in reversed(moved):
                (backup / path.name).rename(path)
            raise
    return dist
