// Chen's approved front drawing is 1024 × 1536. The mask is centred
// between the brow and the hairline, below the tips of the horns.
const cx = 517/1024, cy = 209/1536, radius = 93/1536
const canvas = document.querySelector('canvas')
const report = e => pet.report(e?.stack || e)
addEventListener('error', e=>report(e.error || e.message))
addEventListener('unhandledrejection', e=>report(e.reason))

async function start() {
  const [{ smoke, state, timing }, { Behavior }, { puppet }] = await Promise.all([
    pet.init(), import('./motion.mjs'), import('./chen.mjs')
  ])
  // Preserve the same CSS window and pointer coordinates while resolving
  // eyelids, scales, boot edges and hair strands at two samples per DIP.
  function resolution() {
    const factor = Math.max(1, Math.min(2, 2/devicePixelRatio, 2200/innerHeight/devicePixelRatio))
    canvas.style.width = canvas.style.height = (100*factor)+'%'
    canvas.style.transform = 'scale('+(1/factor)+')'
  }
  resolution()
  addEventListener('resize', resolution)
  const active = await puppet(canvas)
  const gl = active.gl, pixel = new Uint8Array(4)
  const head = { radius }, motion = new Behavior({ timing, head })
  let mouse = [cx,cy,true], dragging = false, ignore, lastTime, nextHit = 0
  pet.state(s=>Object.assign(state,s))
  pet.pointer((x,y,blocked)=>{
    if (mouse[2] && !blocked) ignore = undefined
    mouse = [x,y,blocked]
    nextHit = 0
  })
  function step(dt) {
    const [x,y,blocked] = mouse
    head.radius = ignore ? 0 : radius
    const f=motion.step(dt, state.follow ? (x-cx)*innerWidth/innerHeight : 0,
      state.follow ? cy-y : 0, dragging || blocked || !state.follow)
    f.grabbed=dragging
    return f
  }
  function hit(now) {
    if (dragging || mouse[2] || now < nextHit) return
    const [x,y] = mouse
    let pass = x<0 || x>=1 || y<0 || y>=1
    if (!pass) {
      gl.readPixels(Math.floor(x*canvas.width),canvas.height-1-Math.floor(y*canvas.height),
        1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
      pass = pixel[3] < 22
    }
    if (pass !== ignore) {
      ignore = pass
      pet.transparent(pass)
    }
    // The silhouette can move even when the pointer is stationary.
    nextHit = now+50
  }
  function frame(now) {
    if (lastTime === undefined || now-lastTime >= 7.8) {
      const dt = lastTime === undefined ? 1/60 : Math.min(.1,(now-lastTime)*.001)
      lastTime = now
      active.update(step(dt),dt)
      hit(now)
    }
    requestAnimationFrame(frame)
  }
  canvas.addEventListener('pointerdown', e=>{
    if (e.button !== 0 || ignore) return
    if (e.isTrusted) canvas.setPointerCapture(e.pointerId)
    dragging = true
    pet.action('drag',e.isTrusted?{x:e.screenX,y:e.screenY}:true)
  })
  function release(e) {
    if (dragging && e?.isTrusted && e.type==='pointerup') pet.action('drop',{x:e.screenX,y:e.screenY})
    else if (dragging) pet.action('drag',false)
    dragging = false
    ignore = undefined
    nextHit = 0
  }
  for (const type of ['pointerup','pointercancel','blur','lostpointercapture']) addEventListener(type,release)
  addEventListener('contextmenu', e=>{ e.preventDefault(); release(); pet.action('menu') })
  addEventListener('wheel', e=>{
    e.preventDefault()
    if (!dragging && !ignore && e.deltaY) pet.action('zoom',e.deltaY<0 ? 1.09 : 1/1.09)
  }, { passive:false })
  addEventListener('keydown', e=>{
    if (e.repeat) return
    if (e.key === 'Escape') pet.action('quit')
    if (e.key === '0') pet.action('reset')
  })
  addEventListener('pagehide', ()=>active.dispose(), { once:true })
  active.update(motion.step(1/60,0,0,true),1/60)
  // The tray uses the actual first rendered portrait, independent of
  // source folders, reference sheets and any other character's art.
  const icon = document.createElement('canvas')
  icon.width = icon.height = 64
  const pen = icon.getContext('2d')
  pen.imageSmoothingQuality = 'high'
  const unit = Math.min(canvas.width/1024,canvas.height/1536)
  pen.drawImage(canvas,canvas.width/2-128*unit,canvas.height/2-722*unit,256*unit,256*unit,0,0,64,64)
  pet.action('icon',icon.toDataURL())
  pet.ready()
  if (!smoke) return requestAnimationFrame(frame)

  // Hidden integration test. No OS pointer, desktop window or tray is shown.
  const check = (ok,name)=>{ if (!ok) throw Error('Chen smoke: '+name) }
  const sample = (x,y)=>{
    mouse = [x,y,false]
    nextHit = 0
    active.update(step(1/60),1/60)
    hit(performance.now())
  }
  check(pen.getImageData(32,32,1,1).data[3]>180,'tray portrait')
  sample(.01,.01)
  check((await pet.snapshot()).pass,'transparent corner')
  sample(cx,cy)
  const initial = await pet.snapshot()
  check(!initial.pass,'head hit')
  let f
  for (let i=0;i<48;i++) f=step(1/60)
  check(f.state === 'hover','hover')
  for (let i=0;i<118;i++) {
    mouse[0] = cx+.045*Math.sin(i*.22)
    f = step(1/60)
  }
  check(f.state === 'pet' && f.pet>.8,'stroke')
  active.update(f,1/60)
  canvas.dispatchEvent(new PointerEvent('pointerdown',{button:0}))
  const pressFrame=step(1/60)
  check(pressFrame.grabbed&&pressFrame.state === 'idle','block stroke while dragging')
  dispatchEvent(new WheelEvent('wheel',{deltaY:-50}))
  for (let i=0;i<=18;i++) {
    const s = await pet.snapshot({x:-i,y:i})
    check(s.dragging && s.bounds.width===initial.bounds.width && s.bounds.height===initial.bounds.height,'DPI drag size')
    check(s.bounds.x===initial.bounds.x-i && s.bounds.y===initial.bounds.y+i,'DPI drag coordinates')
  }
  dispatchEvent(new Event('pointerup'))
  check(!step(1/60).grabbed&&!(await pet.snapshot()).dragging,'release')
  const pre=(await pet.snapshot()).bounds
  pet.action('drag',{x:pre.x+125,y:pre.y+90})
  pet.action('drop',{x:pre.x+101,y:pre.y+90})
  const post=await pet.snapshot()
  check(!post.dragging&&post.bounds.x===pre.x-24&&post.bounds.y===pre.y,'sub-poll drag')
  dispatchEvent(new WheelEvent('wheel',{deltaY:70}))
  check((await pet.snapshot()).bounds.height < initial.bounds.height,'zoom')
  dispatchEvent(new KeyboardEvent('keydown',{key:'0'}))
  check((await pet.snapshot()).bounds.height === initial.bounds.height,'restore')
  pet.action('follow')
  check(!(await pet.snapshot()).follow,'disable follow')
  pet.action('follow')
  check((await pet.snapshot()).follow,'enable follow')
  mouse = [1.5,-.4,false]
  for (let i=0;i<60;i++) f=step(1/60)
  check(f.gazeX>.8 && f.gazeY>.8 && f.turn.neck>.8 && f.turn.lookUp>.8,'gaze')
  active.update(f,1/60)
  check(!gl.isContextLost() && gl.getError()===gl.NO_ERROR,'WebGL')
  pet.done()
}
start().catch(report)
