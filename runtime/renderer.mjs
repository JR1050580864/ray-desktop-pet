import { operatorFor, outfitsFor, slotsFor } from './wardrobe.mjs'
import { headTouchRadius, relativePoint } from './viewport.mjs'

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
    if (qa) document.body.append(el)
    else {
      const stage = document.createElement('div')
      stage.style.position = 'absolute'
      stage.style.visibility = 'hidden' // Only the active canvas opts in to hit testing.
      stage.append(el)
      document.body.append(stage)
    }
    return el
  }
  function removeCanvas(el) {
    if (qa) el.remove()
    else el.parentElement.remove()
  }
  function discard(model) {
    if (!model.dispose) return // Retain the cached scene.
    model.dispose()
    model.gl.getExtension('WEBGL_lose_context')?.loseContext()
    removeCanvas(model.canvas)
  }
  async function select(mode,id,operator='Ray',prepare) {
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
        removeCanvas(el)
        throw error
      }
    }
    if (current !== token) {
      discard(next)
      return
    }
    // First draw into a hidden, independently sized canvas. Never expose
    // an empty WebGL backbuffer while waiting for the next animation tick.
    try {
      prepare?.(next,profile)
    } catch (error) {
      discard(next)
      throw error
    }
    const previous = active
    active = next
    target = newTarget
    const version = active.info.version ? ' · v'+active.info.version : ''
    if(!qa&&!smoke)document.title=mode==='2D'?`${profile.name} · ${id} ${outfitsFor(sheet,mode,operator)[id]}${version}`:'莱伊'
    active.canvas.style.visibility='visible'
    if (previous && previous !== active) {
      previous.canvas.style.visibility='hidden'
      discard(previous)
    }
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
  let pointer, blocked = false, moved = false
  pet.pointer((x,y,drag)=>{
    if (blocked && !drag) pass=undefined
    moved ||= x!==pointer?.[0] || y!==pointer?.[1] || drag
    pointer = [x,y]
    blocked = drag
  })
  let desired = {...state}
  let switching = false
  const pixel = new Uint8Array(4)
  function prepare(model,nextProfile) {
    const reset = state.operator !== desired.operator || (profile.driver && state.outfit!==desired.outfit)
    const behavior = reset ? new Behavior({...sheet,head:{...nextProfile.head}}) : motion
    paint(model,nextProfile,behavior,desired,1/60)
    if (model.gl.isContextLost()) throw Error('WebGL 首帧绘制失败')
    profile = nextProfile
    motion = behavior
    last = performance.now()
  }
  async function sync() {
    if (switching) return
    switching = true
    for (;;) {
      const snapshot = {...desired}
      try {
        if (!await select(snapshot.mode,snapshot.outfit,snapshot.operator,prepare)) continue
      } catch (error) {
        if (!active) throw error
        if (differentModel(snapshot,desired)) continue
        switching = false
        pet.action('loadFailed',{failed:snapshot,previous:{...state},reason:error.message})
        return
      }
      Object.assign(state,desired)
      break
    }
    switching = false
  }
  const differentModel = (a,b)=>a.operator!==b.operator || a.outfit!==b.outfit || a.mode!==b.mode
  pet.state(s=>{
    if (differentModel(desired,s)) token++
    desired=s
    if (!switching && active && !differentModel(state,s)) {
      Object.assign(state,s)
      return
    }
    sync()
  })
  const checks = smoke && await import('./smoke.mjs')
  const finishReveals = smoke && checks.watchReveals()
  await sync()
  function frame(now) {
    if (!smoke) requestAnimationFrame(frame)
    if(now-last < (state.mode==='2D' ? 15.5 : 1000/42)) return
    const dt = Math.min((now-last)*.001,.1)
    last = now
    paint(active,profile,motion,state,dt)
  }
  function paint(model,profile,motion,state,dt) {
    const {viewport} = state
    const {x,y,width,height} = viewport
    if (model.viewport !== viewport || model.dpi !== devicePixelRatio) {
      const style = model.canvas.parentElement.style
      style.left = x+'px'
      style.top = y+'px'
      style.width = width+'px'
      style.height = height+'px'
      model.resolution?.(height)
      model.viewport = viewport
      model.dpi = devicePixelRatio
    }
    const mouse = pointer ? relativePoint(viewport,...pointer) : [.5,.5]
    const {head} = profile
    if (profile.driver) motion.config.head.radius = pass ? 0 : headTouchRadius(head,mouse[1],motion.lastInside)
    const pose = motion.step(dt,state.follow?(mouse[0]-head.x)*width/height:0,
      state.follow?head.y-mouse[1]:0,blocked || !state.follow || dragging || !!turnBase)
    if(profile.driver){
      pose.grabbed=dragging
      pose.follow=state.follow
    }
    pose.pointerActive=moved || blocked || dragging || switching
    moved=false
    model.draw(pose, dt, state)
    // Only the visible pet, never the extra transparent margin, can take input.
    let outside = !pointer || mouse.some(v=>v<0 || v>=1)
    if(!outside && !dragging && !turnBase) {
      const {canvas,gl} = model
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
    // A hidden Windows window can receive only one animation tick per second.
    // Replay through the same drawing and hit-test path at a fixed 30 Hz.
    await checks.exercise(state,()=>active,sheet,()=>{
      frame(last+1000/30)
      return motion.mode
    })
    finishReveals()
    pet.done()
  }
}
start().catch(e=>pet.report(e.stack || e))
