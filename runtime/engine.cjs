// Windows source launcher and QA use the same Electron as the local install.
// Some Windows environments abort before app initialization for an executable
// under Documents. Retry only that startup breakpoint, without moving the pet,
// its profile, or any model. No network access and no change to sandbox flags.
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { spawn, spawnSync } = require('node:child_process')
const { createHash } = require('node:crypto')
const binary = require('electron')
delete process.env.ELECTRON_RUN_AS_NODE

function version(exe) {
  const check = spawnSync(exe, ['--version'], {windowsHide:true, encoding:'utf8',timeout:10000})
  if (check.error) throw check.error
  if (check.status === 0) return check.stdout.trim()
  if ((check.status >>> 0) === 0x80000003) return null
  throw Error('Electron startup failed ('+check.status+'): '+check.stderr)
}
function digest(dir, copy) {
  const hash = createHash('sha256')
  for (const file of fs.readdirSync(dir, {recursive:true}).sort()) {
    const name = path.join(dir,file), stat = fs.lstatSync(name)
    if (stat.isDirectory()) continue
    if (copy) fs.mkdirSync(path.dirname(path.join(copy,file)), {recursive:true})
    if (!stat.isFile()) throw Error('Unexpected entry in Electron directory: '+file)
    hash.update(file+'\0'+stat.size+'\0')
    const buf = Buffer.allocUnsafe(1024*1024), fd = fs.openSync(name,'r')
    const dest = copy ? fs.openSync(path.join(copy,file),'wx') : null
    try {
      let n
      while ((n=fs.readSync(fd,buf))>0) {
        hash.update(buf.subarray(0,n))
        if (copy) fs.writeSync(dest,buf,0,n)
      }
    } finally {
      fs.closeSync(fd)
      if (copy) fs.closeSync(dest)
    }
  }
  return hash.digest('hex')
}
function resolveEngine() {
  if (process.platform !== 'win32' || version(binary)) return binary
  const source = path.dirname(binary), expected = digest(source)
  const cache = path.join(os.tmpdir(),'RayPet-'+expected.slice(0,20))
  if (!fs.existsSync(cache)) {
    const temp = fs.mkdtempSync(cache+'-')
    if (digest(source,temp)!==expected) throw Error('Electron installation changed while caching')
    fs.renameSync(temp,cache)
  }
  if (fs.lstatSync(cache).isSymbolicLink() || digest(cache)!==expected)
    throw Error('Unexpected Electron cache contents: '+cache)
  const exe = path.join(cache,path.basename(binary))
  if (version(exe)!=='v'+require('electron/package.json').version) throw Error('Electron version probe failed')
  return exe
}
module.exports = resolveEngine
if (require.main === module) {
  const exe = resolveEngine()
  if (process.argv.includes('--path64')) console.log(Buffer.from(exe).toString('base64'))
  else if (process.argv.includes('--path')) console.log(exe)
  else {
    const operator = process.argv.find(arg=>/^--operator=[A-Za-z][\w-]*$/.test(arg))
    const mode = process.argv.find(arg=>arg==='--3d' || arg==='--2d')
    const args = mode==='--3d' ? [mode] : [mode,operator].filter(Boolean)
    const child = spawn(exe,[__dirname,...args],{cwd:__dirname,detached:true,stdio:'ignore'})
    child.unref()
  }
}
