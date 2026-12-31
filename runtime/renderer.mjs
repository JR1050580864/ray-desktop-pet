import { operatorFor, outfitsFor, slotsFor } from './wardrobe.mjs'

window.addEventListener('error',e=>pet.report(e.error?.stack || e.message))
window.addEventListener('unhandledrejection',e=>pet.report(e.reason?.stack || e.reason))
async function start() {
  const {sheet,state,qa,only,movie,compare,smoke,trace,turn} = await pet.init()
  const [{Behavior},{puppet},{solid}] = await Promise.all([
    import('./motion.mjs'), import((movie || trace) ? './puppet.mjs' : './puppet10.mjs?wardrobe=10'), import('./solid.mjs')
  ])
  let active, solidModel, target, last = 0, pass, token = 0
  function canvas() {
    const el = document.createElement('canvas')
    document.body.append(el)
    return el
  }
  async function select(mode,id,operator='Ray') {
    const profile = operatorFor(sheet,operator,id)
    const newTarget = mode === '3D' ? mode : mode + id + '/' + operator
    if (target === newTarget && active) return active
    const current = ++token
    let next
    if(mode === '3D') {
      solidModel ??= solid(canvas(),sheet)
      next = await solidModel
    } else {
      const el = canvas()
      try {
        if (operator === 'Ray') next = await puppet(el,id)
        else {
          const {loadOperator} = await import('./operator-player.mjs')
          next = await loadOperator(el,profile,id)
        }
      } catch (error) {
        el.getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext()
        el.remove()
        throw error
      }
    }
    if (current !== token) {
      if(next.dispose) {
        next.dispose()
        next.gl.getExtension('WEBGL_lose_context')?.loseContext()
        next.canvas.remove()
      }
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
    const version = active.info.version ? ' · v'+active.info.version : ''
    if(!qa&&!smoke)document.title=mode==='2D'?`${profile.name} · ${id} ${outfitsFor(sheet,mode,operator)[id]}${version}`:'莱伊'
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
  let profile = operatorFor(sheet,state.operator,state.outfit)
  let motion = new Behavior({...sheet,head:{...profile.head}})
  let dragging = false, turnBase
  let mouse = [.5,.5], blocked = false, moved = false
  pet.pointer((x,y,drag)=>{
    if (blocked && !drag) pass=undefined
    moved ||= x!==mouse[0] || y!==mouse[1] || drag
    mouse = [x,y]
    blocked = drag
  })
  let desired = {...state}
  let switching = false
  async function sync() {
    if (switching) return
    switching = true
    do {
      const snapshot = {...desired}
      try {
        if (!await select(snapshot.mode,snapshot.outfit,snapshot.operator)) continue
      } catch (error) {
        if (!active) throw error
        if (differentModel(snapshot,desired)) continue
        switching = false
        pet.action('loadFailed',{failed:snapshot,previous:{...state},reason:error.message})
        return
      }
      if (state.operator !== snapshot.operator || (profile.driver && state.outfit!==snapshot.outfit)) {
        profile = operatorFor(sheet,snapshot.operator,snapshot.outfit)
        motion = new Behavior({...sheet,head:{...profile.head}})
        pass = undefined
      }
      Object.assign(state,snapshot)
    } while (Object.keys(desired).some(k=>desired[k] !== state[k]))
    switching = false
  }
  const differentModel = (a,b)=>a.operator!==b.operator || a.outfit!==b.outfit || a.mode!==b.mode
  pet.state(s=>{
    if (differentModel(desired,s)) token++
    desired=s
    sync()
  })
  await sync()
  const pixel = new Uint8Array(4)
  function frame(now) {
    if (!smoke) requestAnimationFrame(frame)
    if(now-last < (state.mode==='2D' ? 15.5 : 1000/42)) return
    const dt = Math.min((now-last)*.001,.1)
    last = now
    const {head} = profile
    if (profile.driver) motion.config.head.radius = pass ? 0 : head.radius
    const pose = motion.step(dt,state.follow?(mouse[0]-head.x)*innerWidth/innerHeight:0,
      state.follow?head.y-mouse[1]:0,blocked || !state.follow || dragging || !!turnBase)
    if(profile.driver)pose.grabbed=dragging
    pose.pointerActive=moved || blocked || dragging || switching
    moved=false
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
    else {
      dragging=true
      const anchor=profile.driver&&e.isTrusted?{x:e.screenX,y:e.screenY}:true
      pet.action('drag',anchor)
    }
  })
  addEventListener('pointermove',e=>{
    if (turnBase) pet.action('turn',turnBase.angle+(e.screenX-turnBase.x)*.64)
  })
  function release(e){
    if(dragging){
      if(profile.driver&&e?.isTrusted&&e.type==='pointerup')
        pet.action('drop',{x:e.screenX,y:e.screenY})
      else pet.action('drag',false)
    }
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
    if(e.key === '0') pet.action(state.operator==='Ray'?'turn':'reset',0)
    if(/^[1-9]$/.test(e.key)) {
      const id = slotsFor(sheet,desired.mode,desired.operator)[+e.key-1]
      if(id && Object.hasOwn(outfitsFor(sheet,desired.mode,desired.operator),id)) pet.action('outfit',id)
    }
  })
  if (!smoke) requestAnimationFrame(frame)
  pet.ready()
  if(smoke) {
    const {exercise}=await import('./smoke.mjs')
    // A hidden Windows window can receive only one animation tick per second.
    // Replay through the same drawing and hit-test path at a fixed 30 Hz.
    await exercise(state,()=>active,sheet,()=>{
      frame(last+1000/30)
      return motion.mode
    })
    pet.done()
  }
}
start().catch(e=>pet.report(e.stack || e))
