// Exercise the actual preload bridge, main window and renderer in a hidden
// process. No physical keyboard or pointer input is generated.
export async function exercise(state,get) {
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
  const wait=async (test,name)=>{
    for(let i=0;i<80;i++){
      const s=await pet.snapshot()
      if(test(s))return s
      await sleep(30)
    }
    throw Error('Failed: '+name)
  }
  const press=key=>dispatchEvent(new KeyboardEvent('keydown',{key}))
  async function checkDrag() {
    const start=(await pet.snapshot()).bounds
    async function hold() {
      get().canvas.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0}))
      await wait(s=>s.drag,'drag on')
    }
    async function release() {
      dispatchEvent(new Event('pointerup'))
      await wait(s=>!s.drag,'drag off')
    }
    let origin=start
    async function check(x,y) {
      const {bounds:b}=await pet.snapshot({x,y})
      if(b.width!==start.width || b.height!==start.height)
        throw Error(`Drag resized ${start.width}x${start.height} to ${b.width}x${b.height} at (${x},${y})`)
      if(b.x!==origin.x+x || b.y!==origin.y+y) throw Error(`Drag missed offset (${x},${y})`)
    }
    // Replay five seconds of stationary input, then cross fractional pixel boundaries.
    await hold()
    for(let i=0;i<200;i++) await check(0,0)
    for(let i=1;i<=31;i++) await check(-i,-i)
    dispatchEvent(new WheelEvent('wheel',{deltaY:-50}))
    await check(-31,-31)
    await release()
    origin=(await pet.snapshot()).bounds
    await hold()
    for(let i=0;i<=31;i++) await check(i,i)
    await release()
  }
  await sleep(300)
  const b=(await pet.snapshot()).bounds
  pet.transparent(true)
  await wait(s=>s.ignoring,'transparent')
  pet.transparent(false)
  await wait(s=>!s.ignoring,'opaque')
  await checkDrag()
  dispatchEvent(new WheelEvent('wheel',{deltaY:50}))
  await wait(s=>s.bounds.height < b.height,'zoom')
  dispatchEvent(new MouseEvent('dblclick'))
  await wait(s=>state.outfit==='B' && s.state.outfit==='B','next outfit')
  press('Tab')
  await wait(s=>state.mode==='3D' && get().info.bones && s.state.mode==='3D','switch to 3D')
  press('4')
  await wait(s=>s.state.outfit==='D' && state.outfit==='D','hotkey')
  pet.action('turn',90)
  await wait(s=>state.turn===90 && s.state.turn===90,'turn')
  press('0')
  await wait(s=>s.state.turn===0,'reset')
  await checkDrag()
  press('Tab')
  await wait(()=>state.mode==='2D' && state.outfit==='D' && get().info.parameters,'return to 2D')
  pet.action('reset')
  await wait(s=>s.bounds.height===b.height,'window size')
  await sleep(250)
  if(get().gl.isContextLost())throw Error('WebGL context lost after switching')
}
