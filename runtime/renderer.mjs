window.addEventListener('error',e=>pet.report(e.error?.stack || e.message))
window.addEventListener('unhandledrejection',e=>pet.report(e.reason?.stack || e.reason))
async function start() {
  const {sheet,state,qa,only,movie,compare,smoke,trace,turn} = await pet.init()
  const [{Behavior},{puppet},{solid}] = await Promise.all([
    import('./motion.mjs'), import((movie || trace) ? './puppet.mjs' : './puppet10.mjs?wardrobe=10'), import('./solid.mjs')
  ])
  let active, solidModel, target, pointer = [0,0,false], last = 0, pass, token = 0
  function canvas() {
    const el = document.createElement('canvas')
    document.body.append(el)
    return el
  }
  async function select(mode,id) {
    const newTarget = mode === '3D' ? mode : mode + id
    if (target === newTarget && active) return active
    const current = ++token
    let next
    if(mode === '3D') {
      solidModel ??= solid(canvas(),sheet)
      next = await solidModel
    } else next = await puppet(canvas(),id)
    if (current !== token) {
      if(next.dispose) {next.dispose();next.canvas.remove()}
      return
    }
    if(active && active !== next){
      active.canvas.style.visibility='hidden'
      if(active.dispose) {
        active.dispose()
        active.gl.getExtension('WEBGL_lose_context')?.loseContext()
        active.canvas.remove()
      }
    }
    active = next
    target = newTarget
    if(!qa&&!smoke)document.title=mode==='2D'?`莱伊 · ${id} ${sheet.outfits[id]} · v${active.info.version}`:'莱伊'
    active.canvas.style.visibility='visible'
    return active
  }
  if (qa) {
    if (trace || turn) {
      const {replay}=await import('./turn.mjs')
      await replay({sheet,Behavior,puppet,canvas,trace})
      pet.done()
      return
    }
    if(movie){
      const {record}=await import('./record.mjs')
      const version=compare?{...await import('./v2/puppet.mjs'),...await import('./v2/motion.mjs')}:{}
      await record({sheet,solid,puppet,Behavior,canvas,compare,...version})
      pet.done()
      return
    }
    const { validate } = await import('./validate.mjs')
    await validate({sheet,select,Behavior,only})
    pet.done()
    return
  }
  const motion = new Behavior(sheet)
  let dragging = false, turnBase
  let mouse = [.5,.5]
  pet.pointer((x,y,drag)=>{
    mouse = [x,y]
    pointer = [state.follow?(x-sheet.head.x)*innerWidth/innerHeight:0,
      state.follow?sheet.head.y-y:0,drag || !state.follow || dragging || !!turnBase]
  })
  let desired = {...state}
  let switching = false
  async function sync() {
    if (switching) return
    switching = true
    do {
      const snapshot = {...desired}
      await select(snapshot.mode,snapshot.outfit)
      Object.assign(state,snapshot)
    } while (Object.keys(desired).some(k=>desired[k] !== state[k]))
    switching = false
  }
  pet.state(s=>{ desired=s; sync() })
  await sync()
  const pixel = new Uint8Array(4)
  function frame(now) {
    requestAnimationFrame(frame)
    if(now-last < (state.mode==='2D' ? 15.5 : 1000/42)) return
    const dt = Math.min((now-last)*.001,.1)
    last = now
    const pose = motion.step(dt,...pointer)
    active.draw(pose, dt, state)
    // 只在鼠标位于窗口内时向 GPU 查询一个像素。坐标来自 Windows，穿透时仍能收到。
    let outside = mouse.some(v=>v<0 || v>=1)
    if(!outside && !dragging && !turnBase) {
      const {canvas,gl} = active
      gl.readPixels(Math.floor(mouse[0]*canvas.width),canvas.height-1-Math.floor(mouse[1]*canvas.height),
        1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
      outside = pixel[3]<22
    }
    if(!dragging && !turnBase && outside !== pass) { pass=outside; pet.transparent(pass) }
  }
  addEventListener('pointerdown',e=>{
    if(e.button !== 0) return
    if(e.isTrusted) e.target.setPointerCapture(e.pointerId)
    if(state.mode === '3D' && e.shiftKey) turnBase={x:e.screenX,angle:state.turn}
    else {dragging=true;pet.action('drag',true)}
  })
  addEventListener('pointermove',e=>{
    if (turnBase) pet.action('turn',turnBase.angle+(e.screenX-turnBase.x)*.64)
  })
  function release(){
    if(dragging)pet.action('drag',false)
    dragging=false; turnBase=null; pass=undefined
  }
  for(const type of ['pointerup','pointercancel','blur','lostpointercapture']) addEventListener(type,release)
  addEventListener('dblclick',()=>pet.action('outfit'))
  addEventListener('contextmenu',e=>{e.preventDefault();release();pet.action('menu')})
  addEventListener('wheel',e=>{
    if(!dragging && !turnBase && e.deltaY) pet.action('zoom',e.deltaY>0?.92:1.087)
  })
  addEventListener('keydown',e=>{
    if(e.repeat) return
    if(e.key === 'Escape') pet.action('quit')
    if(e.key === 'Tab') {e.preventDefault(); pet.action('mode')}
    if(e.key === '0') pet.action('turn',0)
    if(/^[1-4]$/.test(e.key)) pet.action('outfit',Object.keys(sheet.outfits)[+e.key-1])
  })
  requestAnimationFrame(frame)
  pet.ready()
  if(smoke) {
    const {exercise}=await import('./smoke.mjs')
    await exercise(state,()=>active)
    pet.done()
  }
}
start().catch(e=>pet.report(e.stack || e))
