"""Verify both offline Live2D releases, then publish their raw QA reports locally."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import time
import zipfile

from PyInstaller.archive.readers import CArchiveReader


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def check_assets(job):
    dist = job / "dist"
    pkg = json.loads((job / "payload/runtime/package.json").read_text(encoding="utf8"))
    version = pkg["version"]
    require(re.fullmatch(r"\d+\.\d+\.\d+", version), "Invalid version")
    name = f"RayPet-v{version}-Live2D-win-x64"
    single = dist / (name + "-Single.exe")
    portable = dist / (name + "-Portable.zip")
    checksums = []
    for asset in (single, portable):
        with asset.open("rb") as stream:
            digest = hashlib.file_digest(stream, "sha256").hexdigest()
        checksums.append(digest + "  " + asset.name)
    require((dist / "SHA256SUMS.txt").read_text(encoding="ascii").splitlines() == checksums,
            "Release files do not match SHA256SUMS.txt")
    return name, single, portable


def check_payload(name, single, portable, work):
    forbidden_path = re.compile(
        r"(?i)(?:^|/)(?:3D|three|\.session[^/]*|\.qa|ink\.mjs|solid\.mjs)(?:/|$)"
        r"|(?:^|/)Live2D/(?![ABCD]/)|(?:^|/)shared/(?!ray\.json$)"
        r"|(?:^|/)runtime/(?:outfit-e|material-e|operator-player|amiya|chen|lemuen)\b"
        r"|\.(?:gltf|glb|fbx|obj|blend|psd|mp4|mov|webm)$"
    )
    forbidden_text = re.compile(
        r"""(?i)\b3d\b|\.glb|solid\.mjs|ink\.mjs|\bthree\b|三维模式|['"]Tab['"]|turnBase"""
        r"""|切换干员|--operator=|(?:operators|live2d)\.json|(?:outfit-e|material-e|operator-player)\.mjs"""
    )
    required = {
        "runtime/lib/LICENSE-runtime", "runtime/lib/LICENSE-web", "runtime/node_modules/pngjs/LICENSE",
        "engine/LICENSE", "engine/LICENSES.chromium.html", "licenses/Python.txt", "licenses/PyInstaller.txt",
        "runtime/main.cjs", "runtime/index.html", "runtime/renderer.mjs", "runtime/validate.mjs",
        "runtime/smoke.mjs", "runtime/wardrobe.mjs", "shared/ray.json", "engine/electron.exe",
        *(f"Live2D/{key}/export/{key}.p2lrt" for key in "ABCD")
    }
    embedded = CArchiveReader(str(single))
    exe_files = {}
    for key in embedded.toc:
        path = key.replace("\\", "/")
        require(not forbidden_path.search(path), f"Unexpected single EXE file: {path}")
        if path.startswith("pet/"):
            exe_files[path[4:]] = key

    prefix = name + "/_internal/pet/"
    zip_files = {}
    with zipfile.ZipFile(portable) as z:
        for path in z.namelist():
            require(path.startswith(name + "/") and "\\" not in path and ":" not in path and ".." not in path.split("/"),
                    f"Unexpected archive path: {path}")
            require(not forbidden_path.search(path), f"Unexpected portable file: {path}")
            if path.startswith(prefix):
                zip_files[path[len(prefix):]] = path
        require(len(z.namelist()) == len(set(z.namelist())), "Duplicate ZIP entry")
        require(required <= zip_files.keys(), f"Missing bundled files: {required - zip_files.keys()}")
        require(zip_files.keys() == exe_files.keys(), "Different payload trees in the EXE and ZIP")
        for path in zip_files:
            # Both archives must contain the exact same application and art.
            # Skip Chromium's large platform binaries, checked at startup.
            if path.startswith("engine/"):
                continue
            data = z.read(zip_files[path])
            require(data == embedded.extract(exe_files[path]), f"Package contents differ: {path}")
            if path == "shared/ray.json":
                sheet = json.loads(data)
                require(list(sheet["outfits"]) == list("ABCD") and sheet["defaultMode"] == "2D"
                        and not {"live2D", "operators", "slots", "model"} & sheet.keys(), "Unexpected release catalog")
            if path.startswith(("runtime/", "shared/")) and path.endswith((".cjs", ".mjs", ".html", ".json")):
                require(not forbidden_text.search(data.decode("utf8")), f"Mixed-mode runtime in {path}")
        guide = z.read(name + "/使用说明.txt").decode("utf-8-sig")
        require(not forbidden_text.search(guide), "Mixed-mode instructions")
        z.extractall(work)
    print(f"Both payloads checked ({len(zip_files)} files each), Live2D only", flush=True)


def check_report(check):
    report = json.loads((check / "report.json").read_text(encoding="utf8"))
    require(set(report) == {"2D-" + key for key in "ABCD"}, "Expected Live2D A/B/C/D only")
    for key, model in report.items():
        require(model.get("version") and model.get("parameters") and model.get("meshes"), f"Incomplete model: {key}")
        poses = model["shots"]
        require({"front", "gaze", "blink", "hover", "pet"} <= poses.keys(), f"Missing pose: {key}")
        for pose, sample in poses.items():
            image = check / f"{key}-{pose}.png"
            require(image.is_file() and image.stat().st_size > 0 and sample["coverage"] > 0, f"Invalid frame: {image}")
            require(pose == "front" or sample["changed"] > 0, f"Static pose: {key} {pose}")
    print(sum(len(m["shots"]) for m in report.values()), "poses verified,", len(list(check.glob("*.png"))),
          "images", flush=True)
    return report


def exercise(work, label, exe):
    env = os.environ.copy()
    for key in ("NODE_PATH", "NODE_OPTIONS", "PYTHONHOME", "PYTHONPATH", "ELECTRON_RUN_AS_NODE", "RAY_PACKAGED_DATA"):
        env.pop(key, None)
    system = env["SYSTEMROOT"]
    env["PATH"] = system + "\\System32;" + system
    env["LOCALAPPDATA"] = str(work / label)
    env["TEMP"] = env["TMP"] = str(work / label / "temp")
    Path(env["TEMP"]).mkdir(parents=True)
    check = work / label / "RayDesktopPet/test-session/checks"
    for test in ("--qa", "--smoke"):
        start = time.monotonic()
        process = subprocess.run([str(exe), test], env=env, cwd=work, stdout=subprocess.DEVNULL,
                                 stderr=subprocess.DEVNULL, timeout=180, creationflags=subprocess.CREATE_NO_WINDOW)
        print(label, test, "exit", process.returncode, round(time.monotonic()-start, 2), "s", flush=True)
        failure = check / "failure.txt"
        if failure.is_file():
            raise RuntimeError(failure.read_text(encoding="utf8")[:1000])
        process.check_returncode()
        if test == "--qa":
            report = check_report(check)
    return report


def verify(job):
    name, single, portable = check_assets(job)
    with tempfile.TemporaryDirectory(prefix="RayPet 发行包验证 ", ignore_cleanup_errors=True) as temp:
        work = Path(temp)
        check_payload(name, single, portable, work)
        shutil.copyfile(single, work / single.name)
        results = {"Portable": exercise(work, "Portable", work / name / "RayPet.exe"),
                   "Single": exercise(work, "Single", work / single.name)}
    require(results["Portable"] == results["Single"], "QA reports differ across release formats")
    (job / "validation.json").write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf8")
    print("Matching QA reports. Both releases passed.", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--job", type=Path, required=True)
    verify(parser.parse_args().job)
