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


def check_models(files, read, expected):
    """Cross-check the source list, packaged menu, model files and layer references."""
    ray = json.loads(read("shared/ray.json"))
    extra = json.loads(read("shared/live2d.json"))
    operators = json.loads(read("shared/operators.json"))
    require(ray["defaultMode"] == "2D" and ray["defaultOutfit"] in ray["outfits"]
            and not {"base", "model", "live2D", "operators", "slots"} & ray.keys(),
            "Unexpected default mode or Ray catalog")
    require(not ray["outfits"].keys() & extra.keys(), "Duplicate Ray skin IDs")
    base = {**ray["outfits"], **extra}
    catalog = {f"2D-{key}": key for key in base}
    for operator, spec in operators.items():
        driver = spec["driver"]
        require(re.fullmatch(r"[a-z][a-z0-9-]*", driver) and f"runtime/{driver}.mjs" in files,
                f"Missing player for {operator}")
        for skin, item in spec["skins"].items():
            key = f"2D-{operator}-{skin}"
            require(key not in catalog, f"Duplicate QA label: {key}")
            catalog[key] = item["model"]
    require(catalog == expected, "Packaged skins do not match the source catalog")
    dirs = {p.split("/")[1] for p in files if p.startswith("Live2D/")}
    require(dirs == set(expected.values()), f"Unexpected Live2D directories: {dirs ^ set(expected.values())}")
    sizes = {}
    for key, model in catalog.items():
        require(re.fullmatch(r"[A-Za-z][A-Za-z0-9_-]*", model), f"Invalid model ID: {model}")
        root = f"Live2D/{model}/"
        native = root + f"export/{model}.p2lrt"
        require(native in files and read(native), f"Missing native model: {model}")
        rig = json.loads(read(root + "rig.json"))
        require(rig["id"] == model and rig["layers"], f"Invalid rig: {model}")
        sizes[key] = (rig["width"], rig["height"])
        for layer in rig["layers"]:
            part = layer["file"]
            require(re.fullmatch(r"parts/[\w.-]+\.png", part) and root + part in files,
                    f"Missing rig texture: {model}/{part}")
        if model in base:
            sections = ["head4", "back4"]
            if model == "D":
                sections.extend(["turn", "gaze5", "flow6"])
            for section in sections:
                folder = root + section + "/"
                parts = json.loads(read(folder + "parts.json"))
                require(parts["layers"] and all(folder + layer["file"] in files for layer in parts["layers"]),
                        f"Missing detail layers: {folder}")
    return sizes


def check_payload(name, single, portable, work, expected):
    forbidden_path = re.compile(
        r"(?i)(?:^|/)(?:3D|three|\.session[^/]*|\.qa|ink\.mjs|solid\.mjs)(?:/|$)"
        r"|(?:^|/)shared/(?!(?:ray|operators|live2d)\.json$)"
        r"|\.(?:gltf|glb|fbx|obj|blend|psd|p2l|cmo3|can3|moc3|mp4|mov|webm)$"
    )
    forbidden_text = re.compile(r"""(?i)\b3d\b|\.glb|solid\.mjs|ink\.mjs|\bthree\b|三维模式|['"]Tab['"]|turnBase""")
    required = {
        "runtime/lib/LICENSE-runtime", "runtime/lib/LICENSE-web", "runtime/node_modules/pngjs/LICENSE",
        "engine/LICENSE", "engine/LICENSES.chromium.html", "licenses/Python.txt", "licenses/PyInstaller.txt",
        "runtime/main.cjs", "runtime/index.html", "runtime/renderer.mjs", "runtime/validate.mjs",
        "runtime/smoke.mjs", "runtime/wardrobe.mjs", "runtime/operator-player.mjs",
        "shared/ray.json", "shared/live2d.json", "shared/operators.json", "engine/electron.exe",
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
        sizes = check_models(zip_files, lambda key: z.read(zip_files[key]), expected)
        for path in zip_files:
            # Both archives must contain the exact same application and art.
            # Skip Chromium's large platform binaries, checked at startup.
            if path.startswith("engine/"):
                continue
            data = z.read(zip_files[path])
            require(data == embedded.extract(exe_files[path]), f"Package contents differ: {path}")
            if path.startswith("Live2D/"):
                require(data and path.endswith((".png", ".p2lrt", "/rig.json", "/parts.json")),
                        f"Unexpected or empty model asset: {path}")
            if path.startswith(("runtime/", "shared/")) and path.endswith((".cjs", ".mjs", ".html", ".json")):
                require(not forbidden_text.search(data.decode("utf8")), f"Mixed-mode runtime in {path}")
        guide = z.read(name + "/使用说明.txt").decode("utf-8-sig")
        require(not forbidden_text.search(guide) and "切换干员" in guide and "选择皮肤" in guide,
                "Incorrect Live2D instructions")
        z.extractall(work)
    print(f"Both payloads checked ({len(zip_files)} files each), Live2D only", flush=True)
    return sizes


def check_report(check, expected, sizes):
    report = json.loads((check / "report.json").read_text(encoding="utf8"))
    require(report.keys() == expected.keys(), f"Unexpected QA entries: {report.keys() ^ expected.keys()}")
    images = set()
    for key, model in report.items():
        require(model.get("parameters") and model.get("meshes", 0) > 0 and
                (model["width"], model["height"]) == sizes[key], f"Incomplete or mismatched model: {key}")
        if key == "2D-" + expected[key]:
            require(model.get("version") and not model.get("model"), f"Wrong Ray renderer: {key}")
        else:
            require(model.get("model") == expected[key] and model.get("nativeMeshes", 0) > 0,
                    f"Wrong operator model: {key}")
        poses = model["shots"]
        require({"front", "gaze", "blink", "hover", "pet"} == poses.keys(), f"Unexpected poses: {key}")
        for pose, sample in poses.items():
            images.add(f"{key}-{pose}.png")
            if pose != "blink":
                images.add(f"{key}-face-{pose}.png")
            require(.04 <= sample["coverage"] <= .81, f"Invalid coverage: {key} {pose}")
            require(pose == "front" or sample["changed"] >= 20, f"Static pose: {key} {pose}")
            if pose in ("hover", "pet"):
                require(sample["state"] == pose, f"Interaction not triggered: {key} {pose}")
    require({f.name for f in check.glob("*.png")} == images, "Missing or unexpected frame captures")
    for name in images:
        with (check / name).open("rb") as stream:
            require(stream.read(8) == b"\x89PNG\r\n\x1a\n", f"Invalid PNG: {name}")
    print(sum(len(m["shots"]) for m in report.values()), "poses verified,", len(images),
          "images", flush=True)
    return report


def comparable(report):
    # The real player chooses its next idle interval independently on each
    # launch. Compare expression names, strengths and every rendered sample.
    result = {}
    for key, model in report.items():
        entry = result[key] = model.copy()
        if "expression" in model and "remaining" in model["expression"]:
            face = entry["expression"] = model["expression"].copy()
            require(0 < face.pop("remaining") <= 13, f"Unexpected idle countdown: {key}")
    return result


def exercise(work, label, exe, expected, sizes):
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
            report = check_report(check, expected, sizes)
    return report


def verify(job):
    name, single, portable = check_assets(job)
    expected = json.loads((job / "catalog.json").read_bytes())
    with tempfile.TemporaryDirectory(prefix="RayPet 发行包验证 ", ignore_cleanup_errors=True) as temp:
        work = Path(temp)
        sizes = check_payload(name, single, portable, work, expected)
        shutil.copyfile(single, work / single.name)
        results = {"Portable": exercise(work, "Portable", work / name / "RayPet.exe", expected, sizes),
                   "Single": exercise(work, "Single", work / single.name, expected, sizes)}
        checks = [work / label / "RayDesktopPet/test-session/checks" for label in results]
        script = Path(__file__).with_name("compare-frames.cjs")
        pixels = subprocess.check_output(["node", script, *checks], text=True)
        require(json.loads(pixels)["compared"] == 9 * len(expected), "Incomplete pixel comparison")
        print("Compared captures", pixels.strip(), flush=True)
        (job / "frames.json").write_text(pixels, encoding="utf8")
    left, right = comparable(results["Portable"]), comparable(results["Single"])
    for key in expected:
        shots_a, shots_b = left[key].pop("shots"), right[key].pop("shots")
        require(left[key] == right[key], f"Model or expression mismatch: {key}")
        for pose, a in shots_a.items():
            b = shots_b[pose]
            # The >14 intensity cutoff in validate.mjs can move by a handful
            # of pixels even across two runs of the same EXE. Bound that count
            # only after checking every pixel and the two independent poses.
            require(a["state"] == b["state"] and a["bounds"] == b["bounds"]
                    and abs(a["coverage"] - b["coverage"]) <= .000101
                    and abs(a["changed"] - b["changed"]) <= 16,
                    f"Pose mismatch: {key} {pose} {a} / {b}")
    (job / "validation.json").write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf8")
    print("Matching QA reports. Both releases passed.", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--job", type=Path, required=True)
    verify(parser.parse_args().job)
