"""Select the Live2D runtime in the disposable payload, never in the checkout."""
import json
import re
import shutil
import subprocess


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
              "if (what === 'turn'", "{label:'3D 视角'", "const requestedOperator =",
              "if (!qa && requestedOperator(", "wear.operator(requestedOperator(", "if (what === 'operator')")
    js = replace(js, "liveCatalog, operatorCatalog, ", "")
    js = section(js, "const qaPath =", "app.setAppUserModelId(", """const profile = process.env.RAY_PACKAGED_DATA || join(app.getPath('appData'),'RayDesktopPet')
const qaPath = join(profile, 'checks')
app.setPath('userData', profile)
""")
    js = replace(js, ", '.glb': 'model/gltf-binary'", "")
    js = section(js, "  if ((turn || compare)", "  const file = resolve(root, name)")
    js = replace(js, r"|node_modules\/three\/[\w./-]+\.js", "")
    js = replace(js, r"|3D\/Ray\.glb", "")
    js = section(js, "  const permittedModel = ", "  if (url.hostname !== 'pet'",
                 "  const permittedModel = model && Object.hasOwn(sheet.outfits, model[1])\n")
    js = section(js, "const state = ", "const clamp = ",
                 "const state = { mode: '2D', outfit: sheet.defaultOutfit, follow: true }\n")
    # The source version puts outfits under a submenu when extra operators
    # are installed. The release always has one flat list of Ray's four skins.
    js = section(js, "  const name = currentOperator().name,", "  const skins = ",
                 "  const name = currentOperator().name\n")
    js = section(js, "  const controls = ray ?", "    {label:'跟随鼠标'", r"""  const controls = '\n按 Esc 退出。'
  return Menu.buildFromTemplate([
    {label:'莱伊   /   Live2D',enabled:false}, {type:'separator'}, ...skins, {type:'separator'},
""")
    js = replace(js, "恢复位置、大小和视角", "恢复位置和大小")
    js = section(js, "      detail:(operators.length", "'左键拖动", "      detail:")
    js = replace(js, "operators.length>1?'退出桌宠':'退出莱伊'", "'退出莱伊'")
    js = section(js, "        if (offset?.menu)", "        if (drag && offset)",
                 "        if (offset?.menu) return menu().items.filter(i=>i.id).map(i=>i.id)\n")
    js = section(js, "    setTimeout(()=>failure('QA timeout')", "    ipcMain.handle('proof'",
                 "    setTimeout(()=>failure('QA timeout'),120000).unref()\n")
    js = section(js, "      if(trace &&", "      await writeFile(join(qaPath,id+'.png')",
                 "      if(id === 'report') return writeFile(join(qaPath,'report.json'),JSON.stringify(data))\n")
    js = section(js, "  ipcMain.handle('init'", "  win.on('closed'",
                 "  ipcMain.handle('init',async()=>({qa,smoke,state,sheet}))\n")
    return section(js, "    action('mode',args.", "    win.showInactive()", "    send()\n")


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
    js = section(js, "        if (operator === 'Ray')", "      } catch (error)",
                 "        next = await puppet(el,id)\n")
    js = replace(js, "document.title=mode==='2D'?", "document.title=")
    js = replace(js, ":'莱伊'\n", "\n")
    js = section(js, "    if (trace || turn)", "    const { validate }")
    js = replace(js, "Behavior,only", "Behavior")
    js = replace(js, "let dragging = false, turnBase", "let dragging = false")
    js = replace(js, " || !!turnBase", "")
    js = replace(js, "(state.mode==='2D' ? 15.5 : 1000/42)", "15.5")
    js = js.replace(" && !turnBase", "")
    js = section(js, "    if(state.mode === '3D'", "  function release(",
                 "    dragging=true;pet.action('drag',true)\n  })\n")
    js = replace(js, " turnBase=null;", "")
    return omit(js, "if(e.key === 'Tab')", "if(e.key === '0')")


def validate(js):
    js = replace(js, "Behavior,only", "Behavior")
    js = replace(js, "const modes = only ? [only] : ['2D','3D']", "const mode = '2D'")
    js = replace(js, "for(const mode of modes) ", "")
    js = replace(js, "profile.driver==='lemuen' && ", "")
    js = section(js, "      if(['amiya','lemuen']", "ctx.drawImage(model.canvas,(w-h*.36)", "      ")
    js = section(js, "    if (mode === '3D')", "    report[id]=")
    js = replace(js, "if(!only) {", "{")
    return re.sub(r",\s*turn:0", "", js)


def smoke(js):
    js = section(js, "  const menu = ", "  await sleep(300)", """  const ids=await pet.snapshot({menu:true})
  if(ids.join(',')!=='skin-A,skin-B,skin-C,skin-D')throw Error('Unexpected release menu: '+ids)
""")
    js = section(js, "  await wait(s=>state.mode==='3D'", "  press('4')")
    # Retain the checkout's own drag test, whether inline or in a helper.
    js = section(js, "  pet.action('turn',90)", "  await wait(s=>s.state.turn===0")
    js = replace(js, "  await wait(s=>s.state.turn===0,'reset')",
                 "  await wait(s=>state.mode==='2D' && s.state.mode==='2D' && get().info.parameters,'Live2D outfit')")
    js = section(js, "  if(sheet.operators?.Chen)", "  pet.action('reset')", """  press('5')
  if((await pet.snapshot()).state.outfit!=='D') throw Error('Unexpected fifth outfit')
  dispatchEvent(new MouseEvent('dblclick'))
  await wait(s=>state.outfit==='A' && s.state.outfit==='A','cycle back to A')
""")
    return omit(js, "press('Tab')", "await wait(()=>state.mode==='2D' && state.outfit==='D'")


def ray_puppet(js):
    # Drop the optional fifth outfit before following the renderer module graph.
    js = replace(js, "// A-C and E registration.", "// A-C registration.")
    js = omit(js, "import {profilesE,", "...profilesE,", "let inertiaE", "if(!profilesE[id])")
    js = section(js, " if(profilesE[v.outfit])", " const idle=(1-f.hover)")
    js = replace(js, ",E=profilesE[id],P=v.project", ",P=v.project")
    js = section(js, "   if(E){", "   const body=cloth(id,f,v,c)")
    js = replace(js, "const E=profilesE[id],cuts=E?surfacesE:masks(id)", "const cuts=masks(id)")
    return replace(js, "ctx=>E?attachE(ctx,prepare10):attach(ctx,id,cuts)", "ctx=>attach(ctx,id,cuts)")


def stage(repo, target, pkg):
    source = repo / "runtime"
    runtime = target / "runtime"
    runtime.mkdir(parents=True)
    sheet = json.loads((repo / "shared/ray.json").read_text(encoding="utf8"))
    sheet.pop("base", None)
    sheet.pop("model", None)
    sheet["defaultMode"] = "2D"
    if list(sheet["outfits"]) != list("ABCD"):
        raise RuntimeError("Review outfit asset list and change the smoke test")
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
    pending = ["renderer.mjs"]
    seen = set()
    while pending:
        name = pending.pop()
        if name in seen:
            continue
        seen.add(name)
        if name not in modules:
            js = (source / name).read_text(encoding="utf8")
            if name == "puppet10.mjs":
                js = ray_puppet(js)
            elif name == "wardrobe.mjs":
                js = section(js, "// Reserve the published number", "export function operatorFor(")
            modules[name] = js.replace("Ray.glb turntable", "reference turntable")
            (runtime / name).write_text(modules[name], encoding="utf8")
        pending.extend(re.findall(r"""(?:\bfrom\s*|\bimport\s*\(?\s*)['"]\./([\w-]+\.mjs)(?=['"?])""", modules[name]))
    if not {"smoke.mjs", "validate.mjs", "motion.mjs"} <= seen:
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
    for outfit in sheet["outfits"]:
        for part in ("rig.json", "parts", "head4", "back4", f"export/{outfit}.p2lrt"):
            include(f"Live2D/{outfit}/{part}")
    for part in ("turn", "gaze5", "flow6"):
        include("Live2D/D/" + part)
    return modules["main.cjs"], sheet
