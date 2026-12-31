// Each registered driver owns its rig and shaders. The desktop owns the
// canvas, hit testing, and the single animation loop across all operators.
export async function loadOperator(canvas,profile,skin) {
  const model = profile.skins[skin]
  if (!model) throw Error('未找到皮肤 '+skin)
  const {puppet} = await import('./'+profile.driver+'.mjs')
  function resolution() {
    const factor = Math.max(1,Math.min(2,2/devicePixelRatio,2200/innerHeight/devicePixelRatio))
    canvas.style.width = canvas.style.height = (100*factor)+'%'
    canvas.style.transformOrigin = '0 0'
    canvas.style.transform = 'scale('+(1/factor)+')'
  }
  resolution()
  const player = await puppet(canvas,model)
  const draw = player.draw ?? player.update
  if (!player.gl || !player.info || typeof draw !== 'function') {
    player.dispose?.()
    throw Error('分层驱动接口不完整 '+profile.driver)
  }
  addEventListener('resize',resolution)
  return {
    canvas, gl:player.gl, info:{...player.info,meshes:player.info.meshes ?? player.info.nativeMeshes,model}, draw:draw.bind(player),
    dispose() {
      removeEventListener('resize',resolution)
      player.dispose?.()
    }
  }
}
