"""Select the Live2D runtime in the disposable payload, never in the checkout."""
import hashlib
import json
import re
import shutil
import subprocess


def model_files(source, catalog, destination=None):
    """Read only the local runtime files referenced by the committed catalog."""
    def read(name):
        return json.loads((catalog / "shared" / name).read_bytes())

    ray = set(read("ray.json")["outfits"]) | set(read("live2d.json"))
    others = {skin["model"] for op in read("operators.json").values() for skin in op["skins"].values()}
    source = source.resolve(strict=True)
    hashes = {}

    def take(name):
        path = source / name
        if not path.is_file() or path.resolve() != path or not path.stat().st_size:
            raise RuntimeError(f"缺少有效的本地 Live2D 运行文件 {name}。请先恢复或导出模型。")
        data = path.read_bytes()
        hashes[name] = hashlib.sha256(data).hexdigest()
        if destination is not None:
            target = destination / name
            target.parent.mkdir(parents=True, exist_ok=True)
            with target.open("xb") as output:
                output.write(data)
        return data

    for model in sorted(ray | others):
        if not re.fullmatch(r"[A-Za-z][A-Za-z0-9_-]*", model):
            raise ValueError(f"Invalid Live2D model ID: {model}")
        root = f"Live2D/{model}/"
        take(root + f"export/{model}.p2lrt")
        rig = json.loads(take(root + "rig.json"))
        if rig["id"] != model or not rig["layers"]:
            raise ValueError(f"Invalid rig for {model}")
        for path in sorted({layer["file"] for layer in rig["layers"]}):
            if not re.fullmatch(r"parts/[\w.-]+\.png", path, re.ASCII):
                raise ValueError(f"Unexpected layer path in {model}: {path}")
            take(root + path)
        if model not in ray:
            continue
        sections = ["head4", "back4"]
        if model == "D":
            sections.extend(["turn", "gaze5", "flow6"])
        for section in sections:
            folder = root + section + "/"
            layers = json.loads(take(folder + "parts.json"))["layers"]
            images = {layer["file"] for layer in layers}
            if section == "head4":
                # layers4.mjs also substitutes retouched rig layers by ID.
                for layer in rig["layers"]:
                    key = layer["id"]
                    if model == "D" and key in ("body", "armR"):
                        continue
                    if re.fullmatch(r"hairFront[LR]|fringe|ear[LR]|body|armR", key) or (
                            model == "C" and key == "accessory"):
                        images.add(key + ".png")
            for image in sorted(images):
                if not re.fullmatch(r"[\w.-]+\.png", image, re.ASCII):
                    raise ValueError(f"Unexpected texture in {folder}: {image}")
                take(folder + image)
    return hashes


def replace(text, old, new):
    if text.count(old) != 1:
        raise RuntimeError(f"Review Live2D packaging for changed runtime code: {old!r}")
    return text.replace(old, new)


def section(text, start, stop, new=""):
    """Replace a mixed-mode section, retaining its following statement."""
    if text.count(start) != 1:
        raise RuntimeError(f"Missing or ambiguous runtime section: {start!r}")
    left = text.index(start)
    return text[:left] + new + text[text.index(stop, left + len(start)):]


def omit(text, *prefixes):
    return "".join(line for line in text.splitlines(keepends=True)
                   if not line.lstrip().startswith(prefixes))


def main_process(js):
    js = section(js, "const compare =", "const smoke =", "const qa = process.argv.includes('--qa')\n")
    js = omit(js, "const only =", "const modes =", "state.turn =", "if (what === 'mode')",
              "if (what === 'turn'", "{label:'3D 视角'", "...modes.map(", "wear.mode(previous.mode)")
    js = section(js, "const qaPath =", "app.setAppUserModelId(", """const profile = process.env.RAY_PACKAGED_DATA || join(app.getPath('appData'),'RayDesktopPet')
const qaPath = join(profile, 'checks')
app.setPath('userData', profile)
""")
    js = replace(js, ", '.glb': 'model/gltf-binary'", "")
    js = section(js, "  if ((turn || compare)", "  const file = resolve(root, name)")
    js = replace(js, r"|node_modules\/three\/[\w./-]+\.js", "")
    js = replace(js, r"|3D\/Ray\.glb", "")
    # Run the same catalog checks as the desktop, including every registered
    # operator. Only the source replays and the alternate model mode are gone.
    js = section(js, "const state = ", "  const { statSync, readFileSync }",
                 "const state = { mode: '2D', outfit: sheet.defaultOutfit, follow: true }\n{\n")
    js = replace(js, ", ray = operator === 'Ray'", "")
    js = section(js, "  const controls = ray ?", "  return Menu.buildFromTemplate(",
                 "  const controls = '\\n按 Esc 退出。'\n")
    js = replace(js, "恢复位置、大小和视角", "恢复位置和大小")
    js = section(js, "    setTimeout(()=>failure('QA timeout')", "    ipcMain.handle('proof'",
                 "    setTimeout(()=>failure('QA timeout'),120000).unref()\n")
    js = section(js, "      if(trace &&", "      await writeFile(join(qaPath,id+'.png')",
                 "      if(id === 'report') return writeFile(join(qaPath,'report.json'),JSON.stringify(data))\n")
    js = section(js, "  ipcMain.handle('init'", "  win.on('closed'",
                 "  ipcMain.handle('init',async()=>({qa,smoke,state,sheet}))\n")
    # The packaged launcher always passes --2d. A repeat launch should
    # reveal the current operator without resetting the selected outfit.
    js = replace(js, "if (!operator && !args.includes('--2d') && !args.includes('--3d'))", "if (!operator)")
    return replace(js, "    action('mode',args.includes('--3d') ? '3D':'2D')", "    send()")


def renderer(js):
    # Keep the entry chosen by the normal desktop path (including its cache key).
    match = re.search(r":\s*'(\./puppet\d*\.mjs(?:\?[^']*)?)'\)", js)
    if not match:
        raise RuntimeError("Check the current Live2D entry in runtime/renderer.mjs")
    js = section(js, "  const {sheet,state,", "  let active,", f"""  const {{sheet,state,qa,smoke}} = await pet.init()
  const [{{Behavior}},{{puppet}}] = await Promise.all([import('./motion.mjs'), import('{match[1]}')])
""")
    js = replace(js, "active, solidModel,", "active,")
    js = replace(js, "mode === '3D' ? mode : mode + id", "mode + id")
    js = section(js, "    let next\n", "      const el = canvas()", "    let next\n    {\n")
    js = replace(js, "document.title=mode==='2D'?", "document.title=")
    js = replace(js, ":'莱伊'\n", "\n")
    js = section(js, "    if (trace || turn)", "    const { validate }")
    js = replace(js, "Behavior,only", "Behavior")
    js = replace(js, "let dragging = false, turnBase", "let dragging = false")
    js = replace(js, " || !!turnBase", "")
    js = replace(js, "(state.mode==='2D' ? 15.5 : 1000/42)", "15.5")
    js = js.replace(" && !turnBase", "")
    js = section(js, "    if(state.mode === '3D'", "      dragging=true", "    {\n")
    js = section(js, "  addEventListener('pointermove'", "  function release(")
    js = replace(js, " turnBase=null;", "")
    js = replace(js, "if(e.key === '0') pet.action(state.operator==='Ray'?'turn':'reset',0)",
                 "if(e.key === '0' && state.operator!=='Ray') pet.action('reset')")
    return omit(js, "if(e.key === 'Tab')")


def validate(js):
    js = replace(js, "Behavior,only", "Behavior")
    js = replace(js, "const modes = only ? [only] : ['2D','3D']", "const mode = '2D'")
    js = replace(js, "for(const mode of modes) ", "")
    # The source limits this assertion to selected drivers. In the Live2D
    # build check hover and pet on every model, including new drivers.
    js = section(js, "      if(['lemuen'", "['hover','pet'].includes(pose)", "      if(")
    js = section(js, "    if (mode === '3D')", "    report[id]=")
    js = replace(js, "if(!only) {", "{")
    return re.sub(r",\s*turn:0", "", js)


def smoke(js):
    # Replace the mixed-mode hotkey sequence. Keep all native menu, drag,
    # hit-test, expression and recovery checks for the other operators.
    js = section(js, "  await wait(s=>state.mode==='3D'", "  press('4')", """  const ids = items => items.map(item=>item.id).join(',')
  if(ids(await menu('operators'))!==['Ray',...Object.keys(sheet.operators)].map(id=>'operator-'+id).join(','))
    throw Error('Operator menu does not match the installed catalog')
  const raySkins=Object.keys(sheet.live2D)
  if(ids(await menu('skins'))!==raySkins.map(id=>'skin-'+id).join(','))throw Error('Unexpected Ray skin menu')
  const wornRay=id=>wait(s=>s.state.operator==='Ray' && state.mode==='2D' && s.state.outfit===id &&
    state.outfit===id && get().info.parameters,'Ray '+id)
  for (const [i,id] of raySkins.entries()) {
    if(i<9)press(String(i+1))
    else await menu('skins','skin-'+id)
    await wornRay(id)
  }
  if(raySkins.length<9){
    press(String(raySkins.length+1))
    if((await pet.snapshot()).state.outfit!==raySkins.at(-1))throw Error('Unused shortcut changed outfit')
  }
  dispatchEvent(new MouseEvent('dblclick'))
  await wornRay(raySkins[0])
""")
    js = section(js, "  pet.action('turn',90)", "  await checkDrag()")
    return omit(js, "press('Tab')", "await wait(()=>state.mode==='2D' && state.outfit==='D'")


def stage(repo, target, pkg):
    source = repo / "runtime"
    runtime = target / "runtime"
    runtime.mkdir(parents=True)
    sheet = json.loads((repo / "shared/ray.json").read_text(encoding="utf8"))
    sheet.pop("base", None)
    sheet.pop("model", None)
    sheet["defaultMode"] = "2D"
    operators = json.loads((repo / "shared/operators.json").read_bytes())
    drivers = {op["driver"] for op in operators.values()}
    if any(not re.fullmatch(r"[a-z][a-z0-9-]*", d) for d in drivers):
        raise RuntimeError("Invalid Live2D driver in shared/operators.json")
    (target / "shared").mkdir()
    (target / "shared/ray.json").write_text(json.dumps(sheet, ensure_ascii=False), encoding="utf8")
    package = {key: pkg[key] for key in ("name", "version", "private", "main")}
    package["dependencies"] = {key: pkg["dependencies"][key] for key in ("electron", "pngjs")}
    (runtime / "package.json").write_text(json.dumps(package), encoding="utf8")
    modules = {}
    for name, transform in {
        "main.cjs": main_process, "renderer.mjs": renderer, "smoke.mjs": smoke, "validate.mjs": validate,
        "preload.cjs": lambda js: omit(js, "frame: data =>"),
        "index.html": lambda html: omit(html, '<script type="importmap"').replace(" 'nonce-raylocal'", ""),
    }.items():
        modules[name] = transform((source / name).read_text(encoding="utf8"))
        (runtime / name).write_text(modules[name], encoding="utf8")
        if name != "index.html":
            subprocess.run(["node", "--check", str(runtime / name)], check=True)

    # Follow only the selected renderer's local module graph. Ignore unrelated
    # experimental players, recordings, installers and development tests.
    # operator-player imports the driver by name. Seed each driver explicitly
    # so its pose, animation and expression dependencies are also traversed.
    pending = ["renderer.mjs", *(d + ".mjs" for d in sorted(drivers))]
    seen = set()
    while pending:
        name = pending.pop()
        if name in seen:
            continue
        seen.add(name)
        if name not in modules:
            js = (source / name).read_text(encoding="utf8")
            modules[name] = js.replace("Ray.glb turntable", "reference turntable")
            (runtime / name).write_text(modules[name], encoding="utf8")
        pending.extend(re.findall(r"""(?:\bfrom\s*|\bimport\s*\(?\s*)['"]\./([\w-]+\.mjs)(?=['"?])""", modules[name]))
    if not {"smoke.mjs", "validate.mjs", "motion.mjs", "wardrobe.mjs", "operator-player.mjs"} <= seen:
        raise RuntimeError("Incomplete Live2D module graph")

    def include(path, src=None):
        dst = target / path
        dst.parent.mkdir(parents=True, exist_ok=True)
        src = src or repo / path
        if src.is_dir():
            shutil.copytree(src, dst)
        else:
            shutil.copyfile(src, dst)

    include("engine", source / "node_modules/electron/dist")
    for part in ("LICENSE-runtime", "LICENSE-web", "p2l.js", "p2l_runtime.wasm"):
        include("runtime/lib/" + part)
    for part in ("lib", "package.json", "LICENSE"):
        include("runtime/node_modules/pngjs/" + part)
    include("shared/live2d.json")
    include("shared/operators.json")
    model_files(repo, repo, target)
    return modules["main.cjs"], sheet
