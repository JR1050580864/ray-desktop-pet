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
  await sleep(300)
  const b=(await pet.snapshot()).bounds
  pet.transparent(true)
  await wait(s=>s.ignoring,'transparent')
  pet.transparent(false)
  await wait(s=>!s.ignoring,'opaque')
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
  get().canvas.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0}))
  await wait(s=>s.drag,'drag on')
  dispatchEvent(new Event('pointerup'))
  await wait(s=>!s.drag,'drag off')
  press('Tab')
  await wait(()=>state.mode==='2D' && state.outfit==='D' && get().info.parameters,'return to 2D')
  pet.action('reset')
  await wait(s=>s.bounds.height===b.height,'window size')
  await sleep(250)
  if(get().gl.isContextLost())throw Error('WebGL context lost after switching')
}
