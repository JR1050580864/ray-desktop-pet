# -*- mode: python ; coding: utf-8 -*-
import os
from pathlib import Path
here = Path(SPECPATH)
job = Path(os.environ["RAY_BUILD_JOB"])
bundle = job / "payload"
# Include the engine without modifying, rebasing or recompressing its DLLs.
resources = [(str(Path("pet") / f.relative_to(bundle)), str(f), "DATA")
             for f in sorted(bundle.rglob("*")) if f.is_file()]
a = Analysis([str(here / "launch.py")], pathex=[], binaries=[], datas=[],
             hiddenimports=[], hookspath=[], runtime_hooks=[], excludes=[], noarchive=False)
pyz = PYZ(a.pure)
settings = dict(console=False, debug=False, upx=False, strip=False,
                icon=str(job/"ray.ico"), version=str(job/"version.txt"))
launcher = EXE(pyz, a.scripts, [], name="RayPet", exclude_binaries=True, **settings)
portable = COLLECT(launcher, a.binaries, a.datas, resources, upx=False, strip=False,
                   name=os.environ["RAY_BUILD_NAME"])
single = EXE(pyz, a.scripts, a.binaries, a.datas, resources, [],
             name=os.environ["RAY_BUILD_NAME"]+"-Single", **settings)
