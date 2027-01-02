// Exercise the actual preload bridge, main window and renderer in a hidden
// process. No physical keyboard or pointer input is generated.
export function watchReveals() {
  // Inspect the first visible draw in the same task. At the next animation
  // tick a non-preserved WebGL drawing buffer may already have been cleared.
  const sample = document.createElement('canvas')
  sample.width = sample.height = 32
  const ctx = sample.getContext('2d',{willReadFrequently:true})
  let shown
  function checkReveal() {
    const visible = [...document.querySelectorAll('canvas')].filter(c=>getComputedStyle(c).visibility==='visible')
    if (!shown && !visible.length) return
    if (visible.length !== 1) throw Error('Visible canvases: '+visible.length)
    if (shown === visible[0]) return
    shown = visible[0]
    ctx.clearRect(0,0,32,32)
    ctx.drawImage(shown,0,0,32,32)
    if (!ctx.getImageData(0,0,32,32).data.some((v,i)=>i%4===3 && v>30))
      throw Error('Blank first frame')
  }
  const reveals = new MutationObserver(checkReveal)
  reveals.observe(document.body,{subtree:true,attributes:true,attributeFilter:['style'],childList:true})
  return () => {
    reveals.disconnect()
    if (!shown) throw Error('No visible startup frame')
  }
}

export async function exercise(state,get,sheet,tick) {
  function checkViewport({bounds,host}) {
    const box = get().canvas.getBoundingClientRect()
    if (Math.abs(host.x+box.left-bounds.x)>1 || Math.abs(host.y+box.top-bounds.y)>1 ||
        Math.abs(box.width-bounds.width)>1 || Math.abs(box.height-bounds.height)>1 ||
        box.left < -1 || box.top < -1 || box.right>innerWidth+1 || box.bottom>innerHeight+1)
      throw Error('Misplaced pet '+JSON.stringify({bounds,host,box}))
  }
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
  const wait=async (test,name)=>{
    for(let i=0;i<180;i++){
      const s=await pet.snapshot()
      if(test(s))return s
      await sleep(30)
    }
    throw Error('Failed: '+name+' '+JSON.stringify(await pet.snapshot()))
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
      if(b.x!==origin.x+x || b.y!==origin.y+y)
        throw Error(`Drag missed offset (${x},${y}) from (${origin.x},${origin.y}), got (${b.x},${b.y})`)
    }
    // Replay five seconds of stationary input, then cross fractional pixel boundaries.
    await hold()
    for(let i=0;i<200;i++) await check(0,0)
    for(let i=1;i<=31;i++) await check(-i,-i)
    dispatchEvent(new WheelEvent('wheel',{deltaY:-50}))
    await check(-31,-31)
    await release()
    tick()
    checkViewport(await pet.snapshot())
    origin=(await pet.snapshot()).bounds
    await hold()
    for(let i=0;i<=31;i++) await check(i,i)
    await release()
    tick()
    checkViewport(await pet.snapshot())
  }
  const menu = (menu,choose)=>pet.snapshot({menu,choose})
  if (state.operator !== 'Ray') {
    if (get().info.model !== sheet.operators[state.operator].skins[state.outfit]) throw Error('Wrong startup model')
    await menu('operators','operator-Ray')
    await wait(s=>s.state.operator==='Ray' && state.operator==='Ray' && get().info.version===10,'enter Ray')
  }
  await sleep(300)
  const {bounds:b}=await pet.snapshot()
  pet.transparent(true)
  await wait(s=>s.ignoring,'transparent')
  pet.transparent(false)
  await wait(s=>!s.ignoring,'opaque')
  await checkDrag()
  let originalHost=(await pet.snapshot()).host
  function checkHost({host}) {
    if (Object.keys(host).some(k=>host[k]!==originalHost[k])) throw Error('Host moved during zoom or switch')
  }
  dispatchEvent(new WheelEvent('wheel',{deltaY:50}))
  const smaller=await wait(s=>s.bounds.height < b.height && state.viewport.height===s.bounds.height,'zoom')
  tick()
  checkHost(smaller)
  checkViewport(smaller)
  dispatchEvent(new WheelEvent('wheel',{deltaY:-50}))
  const larger=await wait(s=>s.bounds.height > smaller.bounds.height && state.viewport.height===s.bounds.height,'enlarge')
  tick()
  checkHost(larger)
  checkViewport(larger)
  if (smaller.bounds.y+smaller.bounds.height!==larger.bounds.y+larger.bounds.height)
    throw Error('Zoom moved feet')
  dispatchEvent(new MouseEvent('dblclick'))
  await wait(s=>state.outfit==='B' && s.state.outfit==='B','next outfit')
  press('Tab')
  await wait(s=>state.mode==='3D' && get().info.bones && s.state.mode==='3D','switch to 3D')
  if(sheet.live2D?.E) {
    const worn = (mode,id) => wait(s=>s.state.mode===mode && s.state.outfit===id &&
      state.mode===mode && state.outfit===id && (mode==='2D'?get().info.parameters:get().info.bones),mode+' '+id)
    press('5')
    if((await pet.snapshot()).state.outfit!=='B') throw Error('Invalid 3D outfit shortcut')
    press('Tab')
    await worn('2D','B')
    press('5')
    await worn('2D','E')
    press('Tab')
    await worn('3D','B')
    press('Tab')
    await worn('2D','E')
    press('6')
    if((await pet.snapshot()).state.outfit!=='E') throw Error('Unused 2D shortcut changed outfit')
    dispatchEvent(new MouseEvent('dblclick'))
    await worn('2D','A')
    press('5')
    await worn('2D','E')
    press('Tab')
    await worn('3D','A')
  }
  press('4')
  await wait(s=>s.state.outfit==='D' && state.outfit==='D','hotkey')
  pet.action('turn',90)
  await wait(s=>state.turn===90 && s.state.turn===90,'turn')
  press('0')
  await wait(s=>s.state.turn===0,'reset')
  await checkDrag()
  press('Tab')
  await wait(()=>state.mode==='2D' && state.outfit==='D' && get().info.parameters,'return to 2D')
  if(sheet.operators?.Chen) {
    // Invoke the native menu items built for the pet and the tray.
    const worn = (operator,outfit)=>wait(s=>state.operator===operator && s.state.operator===operator &&
      state.outfit===outfit && s.state.outfit===outfit && get().info.parameters,operator+' '+outfit)
    const check = (ok,label)=>{if(!ok) throw Error('Operator menu: '+label)}
    const original = (await pet.snapshot()).bounds
    check((await menu('operators')).some(i=>i.id==='operator-Ray'&&i.checked),'selected Ray')
    const chosen = sheet.live2D.E?'E':'A'
    await menu('skins','skin-'+chosen)
    await worn('Ray',chosen)
    await menu('operators','operator-Chen')
    const chen = await worn('Chen','A')
    check(get().info.model==='Chen' && get().info.nativeMeshes>0,'actual Chen rig')
    check(chen.bounds.width>original.width && Math.abs(chen.bounds.height-original.height)<=1,'fit canvas')
    const skins = await menu('skins')
    check(skins.length===Object.keys(sheet.operators.Chen.skins).length &&
      skins.some(i=>i.id==='skin-A'&&i.checked),'local skin list')
    check((await menu('operators')).some(i=>i.id==='operator-Chen'&&i.checked),'selected Chen')
    press('5')
    press('Tab')
    check((await pet.snapshot()).state.operator==='Chen' && state.mode==='2D','unsupported keys')
    const {x,y} = sheet.operators.Chen.head
    const point = (u,v)=>pet.snapshot({pointer:[u,v,false]})
    await point(.01,.01)
    tick()
    await wait(s=>s.ignoring,'transparent corner')
    await point(x,y)
    for(let i=0;i<22;i++) tick()
    check(tick()==='hover' && !(await pet.snapshot()).ignoring,'Chen head hover')
    for (let i=0;i<54;i++) {
      await point(x+.04*Math.sin(.47*i),y)
      tick()
    }
    check(tick()==='pet','Chen head stroke')
    await point(1.15,.4)
    check(tick()==='idle','Chen gaze recovery')
    await checkDrag()
    // Release between polling ticks. The final screen coordinate must still
    // reach the main process even with no intermediate pointer sample.
    const pre=(await pet.snapshot()).bounds
    pet.action('drag',{x:pre.x+100,y:pre.y+90})
    pet.action('drop',{x:pre.x+76,y:pre.y+90})
    const post=await pet.snapshot()
    check(!post.drag&&post.bounds.x===pre.x-24&&post.bounds.y===pre.y,'Chen short drag')
    await menu('operators','operator-Ray')
    const back = await worn('Ray',chosen)
    check(Math.abs(back.bounds.width-original.width)<=1,'restore width')
    await menu('skins','skin-A')
    await worn('Ray','A')
    await menu('operators','operator-Chen')
    await worn('Chen','A')
    check(get().info.model==='Chen','same skin ID, different operator')
    await menu('operators','operator-Ray')
    await worn('Ray','A')
    check(get().info.version===10 && document.querySelectorAll('canvas').length<=2,'restore Ray and release canvas')
    // Supersede an in-flight switch. No stale canvas may replace the last pick.
    await menu('operators','operator-Chen')
    await menu('operators','operator-Ray')
    await menu('skins','skin-D')
    await worn('Ray','D')
    check(get().info.version===9 && document.querySelectorAll('canvas').length<=2,'rapid switch')
  }
  for(const operator of ['Amiya','Lemuen','Humus','Marcille','Yao','Dagda','Lutuo','Zhisong','Meila','Lappland','Phantom','Exusiai','Logos','Thorns']) {
    if(!sheet.operators?.[operator])continue
    const op=sheet.operators[operator]
    const worn=key=>wait(s=>s.bounds.width===state.viewport.width && s.bounds.height===state.viewport.height &&
      s.state.operator===operator && state.operator===operator &&
      state.outfit===key && s.state.outfit===key && get().info.model===op.skins[key],operator+' '+key)
    const point=(x,y)=>pet.snapshot({pointer:[x,y,false]})
    await menu('operators','operator-'+operator)
    const first=Object.keys(op.skins)[0]
    await worn(first)
    if(['Lemuen','Humus','Marcille','Yao','Dagda','Lutuo','Zhisong','Meila','Lappland','Phantom','Exusiai','Logos','Thorns'].includes(operator))await checkDrag()
    originalHost=(await pet.snapshot()).host
    for(const [i,key] of op.slots.entries()){
      if(!op.skins[key])continue
      if(key==='C')await menu('skins','skin-C')
      else press(String(i+1))
      const snapshot=await worn(key)
      const {bounds}=snapshot
      checkHost(snapshot)
      checkViewport(snapshot)
      const {aspect,head}=op.frames[key]??op
      if(bounds.width!==Math.round(bounds.height*aspect))
        throw Error(operator+' window '+key+' '+JSON.stringify({bounds,aspect,innerWidth,innerHeight,devicePixelRatio}))
      await point(.005,.005)
      tick()
      await wait(s=>s.ignoring,key+' transparent corner')
      await point(head.x,head.y)
      for(let j=0;j<22;j++)tick()
      const reaction=tick(),opaque=!(await pet.snapshot()).ignoring
      if(reaction!=='hover'||!opaque)throw Error(key+' hover '+JSON.stringify({reaction,opaque,head,bounds,viewport:[innerWidth,innerHeight],canvas:[get().canvas.width,get().canvas.height]}))
      for(let j=0;j<54;j++){
        await point(head.x+.033*Math.sin(.44*j)/aspect,head.y)
        tick()
      }
      if(tick()!=='pet')throw Error(operator+' '+key+' stroke '+JSON.stringify({head,bounds,profile:op.skins[key]}))
      if(op.skins[key]==='YaoA2'){
        // Leave the crown directly over the higher eye, then cross the face.
        for(const [x,y] of [[467,182],[447,194],[423,205]]){
          await point(x/710,y/1088)
          for(let j=0;j<24;j++)if(tick()!=='idle')throw Error('Yao A2 eye triggered head touch '+x+','+y)
          if((await pet.snapshot()).ignoring)throw Error('Yao A2 eye was transparent '+x+','+y)
        }
      }
      await point(1.15,.4)
      if(tick()!=='idle')throw Error(key+' recovery')
    }
    const expression=get().info.expression
    for(let j=0;j<420 && !(expression.amount>.8);j++)tick()
    if(!(expression.amount>.8))throw Error(operator+' idle timeout')
    await point(1.16,.4)
    for(let j=0;j<8;j++)tick()
    if(expression.amount!==0||expression.name)throw Error(operator+' idle cancel')
    dispatchEvent(new MouseEvent('dblclick'))
    await worn(first)
    if(['Humus','Marcille','Yao','Dagda','Lutuo','Zhisong','Meila','Lappland','Phantom','Exusiai','Logos','Thorns'].includes(operator) && op.skins.A2 && sheet.operators?.Amiya?.skins.A2){
      await menu('skins','skin-A2')
      await worn('A2')
      await menu('operators','operator-Amiya')
      await wait(()=>state.operator==='Amiya' && get().info.model?.startsWith('Amiya'),'switch to Amiya')
      await menu('skins','skin-A2')
      await wait(()=>get().info.model===sheet.operators.Amiya.skins.A2,'Amiya A2')
      await menu('operators','operator-'+operator)
      await worn('A2')
      if(get().info.expression.amount>0)throw Error('Expression leaked into '+operator+' A2')
      press('1');press('2');press('3');press('1')
      await worn(first)
    }
    if(operator==='Lemuen' && op.skins.C && sheet.operators?.Amiya?.skins.C){
      await menu('skins','skin-C')
      await worn('C')
      await menu('operators','operator-Amiya')
      await wait(()=>state.operator==='Amiya' && get().info.model===sheet.operators.Amiya.skins[Object.keys(sheet.operators.Amiya.skins)[0]],'restore Amiya')
      await menu('skins','skin-C')
      await wait(()=>get().info.model===sheet.operators.Amiya.skins.C,'other skin C')
      await menu('operators','operator-Lemuen')
      await worn('C')
      if(get().info.expression.amount>0)throw Error('Expression leaked across operators')
      press('1');press('2');press('3');press('1')
      await worn(first)
    }
    await menu('operators','operator-Ray')
    await wait(s=>s.state.operator==='Ray' && state.operator==='Ray' && get().info.version,'restore Ray')
  }
  pet.action('reset')
  await wait(s=>s.bounds.height===b.height,'window size')
  await sleep(250)
  if(get().gl.isContextLost())throw Error('WebGL context lost after switching')
}
