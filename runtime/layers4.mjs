// Import in the original illustration's pixel coordinates. The WASM player
// owns GL resources and disposes them with the rig on an outfit change.
async function read(url, type) {
  const res=await fetch(url)
  if(!res.ok) throw Error(url+' ('+res.status+')')
  return res[type]()
}
export async function panels(p,id,extra=[]) {
  const root='/Live2D/'+id+'/'
  const unit=p.height/980, gl=p.gl
  const sets=['rig.json','head4/parts.json','back4/parts.json']
  if(id==='D') sets.push('turn/parts.json')
  sets.push(...extra)
  const sources=await Promise.all(sets.map(path=>typeof path==='string'?read(root+path,'json'):path))
  const defs=new Map()
  for(const [k,source] of sources.entries()){
    if(source.width!==p.width || source.height!==p.height)throw Error('Artwork size: '+sets[k])
    for(const a of source.layers){
      if(k===0&&(/^(head|eye.|iris.|lash.|mouth)$/.test(a.id)
        ||id==='D'&&/^(body|skirt|arm.|leg.)$/.test(a.id))) continue
      const retouched=/^(hairFront.|fringe|ear.|body|armR)$/.test(a.id)||(id==='C'&&a.id==='accessory')
      const path=a.painted?null:k===0&&retouched?'head4/'+a.id+'.png':
        sets[k].slice(0,sets[k].lastIndexOf('/')+1)+a.file
      defs.set(a.id,{...a,path})
    }
  }
  const list=await Promise.all([...defs.values()].map(async a=>{
    const {x,y,w,h}=a
    const bitmap=a.painted?null:await createImageBitmap(await read(root+a.path,'blob'),{premultiplyAlpha:'premultiply',colorSpaceConversion:'none'})
    if(bitmap&&(bitmap.width!==w||bitmap.height!==h))throw Error('Wrong texture dimensions '+a.path)
    const texture=p.textures.push(gl.createTexture())-1
    gl.bindTexture(gl.TEXTURE_2D,p.textures[texture])
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
    if(bitmap){
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bitmap)
      bitmap.close()
    }
    const du=unit*(a.step||(/^(brow|skin|temple|fringe|hairFront|accessory|nose|hairShell)/.test(a.id)?4.5:11))
    const nx=Math.max(3,Math.ceil(w/du)),ny=Math.max(3,Math.ceil(h/du)),pitch=nx+1
    const vertices=pitch*(ny+1),base=new Float32Array(vertices*2)
    const surface=new Float32Array(base.length),uvs=new Float32Array(base.length)
    const indices=new (p.indexType===gl.UNSIGNED_INT?Uint32Array:Uint16Array)(nx*ny*6)
    let at=0
    for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++) {
      const k=j*pitch+i
      uvs[2*k]=i/nx;uvs[2*k+1]=j/ny
      base[2*k]=(x+w*i/nx-p.width*.5)/unit; base[2*k+1]=(y+h*j/ny)/unit
      if(i<nx&&j<ny){
        indices.set([k,k+pitch,k+1,k+1,k+pitch,k+pitch+1],at)
        at+=6
      }
    }
    function buffer(type,data){
      const buf=gl.createBuffer();gl.bindBuffer(type,buf);gl.bufferData(type,data,gl.STATIC_DRAW)
      return buf
    }
    const element={vertices,surface,texture,indices,uvs,masks:[],fixed:true,blend:0,culling:false,
      uvBuffer:buffer(gl.ARRAY_BUFFER,uvs),indexBuffer:buffer(gl.ELEMENT_ARRAY_BUFFER,indices)}
    const index=p.meshes.push(element)-1
    return {id:a.id,index,base,surface,nx,ny}
  }))
  const parts=Object.fromEntries(list.map(m=>[m.id,m]))
  // Each clipped run is consecutive. Bound coverage to the face and reuse
  // the same alpha texture for the nose, both eyebrows and both lid folds.
  let lastMask,clipBox
  function draw(name,alpha=1,shade=0,mask,offset){
    if(alpha<=.0001)return
    const part=parts[name]
    if(!part)throw Error('Missing layer '+name)
    if(mask!=null&&mask!==lastMask){
      const m=typeof mask==='number'?mask:parts[mask].index
      clipBox=p.meshRect(m)
      if(clipBox)p.drawMaskCoverage([m],null,clipBox)
    }
    lastMask=mask
    if(mask!=null&&!clipBox)return
    p.scissor(mask!=null?clipBox:[0,0,p.targetWidth,p.targetHeight])
    const loc=p.use('mesh')
    p.blendFunction(0);gl.disable(gl.CULL_FACE)
    if(Array.isArray(shade))gl.uniform3f(loc.multiply,...shade)
    else gl.uniform3f(loc.multiply,1-shade,1-shade*1.22,1-shade*.72)
    gl.uniform3f(loc.screen,0,0,0)
    gl.uniform1f(loc.opacity,alpha)
    gl.uniform1i(loc.maskMode,mask!=null?1:0)
    if(offset){
      const [sx,sy,ox,oy]=p.transform
      gl.uniform4f(loc.view,sx,sy,ox+sx*unit*offset[0],oy+sy*unit*offset[1])
    }
    p.drawMesh(part.index)
    if(offset)gl.uniform4f(loc.view,...p.transform)
  }
  return {list,draw,parts}
}
