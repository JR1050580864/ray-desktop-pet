// Refine only long edges once, on a neutral model. Both triangles sharing a
// split edge reference one midpoint. UVs and positions use identical weights.
export function surface(p,i) {
  const m=p.meshes[i], unit=p.height/980
  const id=p.meshIds[i].slice(7)
  const limit=unit*(/Face|Headwear|FrontHair|Ear/.test(id)?8:/Eye|Irides|Mouth/.test(id)?5:19)
  const xy=Array.from(p.meshVertices(i)), uv=Array.from(m.uvs||xy)
  const pairs=[], output=[], lookup=new Map()
  function split(a,b){
    const key=Math.min(a,b)*65536+Math.max(a,b)
    if(lookup.has(key))return lookup.get(key)
    const k=xy.length/2
    lookup.set(key,k)
    pairs.push(2*a,2*b)
    for(const data of [xy,uv])
      data.push((data[2*a]+data[2*b])*.5,(data[2*a+1]+data[2*b+1])*.5)
    return k
  }
  const len=(a,b)=>(xy[2*a]-xy[2*b])**2+(xy[2*a+1]-xy[2*b+1])**2
  function refine(a,b,c){
    const ab=len(a,b),bc=len(b,c),ca=len(c,a)
    if(Math.max(ab,bc,ca)<=limit**2){output.push(a,b,c);return}
    if(bc>ab && bc>=ca)[a,b,c]=[b,c,a]
    else if(ca>ab && ca>bc)[a,b,c]=[c,a,b]
    const k=split(a,b)
    refine(a,k,c); refine(k,b,c)
  }
  for(let n=0;n<m.indices.length;n+=3)refine(m.indices[n],m.indices[n+1],m.indices[n+2])
  const verts=new Float32Array(xy.length), mix=new Uint32Array(pairs)
  const gl=p.gl
  m.indices=new (m.indices.constructor)(output)
  if(/Hair/.test(id)){
    // An acute triangle at the outer edge of a painted lock can invert
    // during a fast reversal. Constrain its signed area locally, preserving
    // the centroid and leaving all other parts of the lock free.
    const a=m.indices, rest=new Float32Array(a.length/3)
    for(let n=0;n<a.length;n+=3){
      const i=2*a[n],j=2*a[n+1],k=2*a[n+2]
      rest[n/3]=(xy[j]-xy[i])*(xy[k+1]-xy[i+1])-(xy[j+1]-xy[i+1])*(xy[k]-xy[i])
    }
    m.relax=()=>{
      const v=verts
      for(let pass=0;pass<4;pass++){
        let changed=false
        for(let n=0;n<a.length;n+=3){
          const i=2*a[n],j=2*a[n+1],k=2*a[n+2]
          const ax=v[j+1]-v[k+1],ay=v[k]-v[j],bx=v[k+1]-v[i+1],by=v[i]-v[k]
          const twice=(v[i]-v[k])*ax+(v[i+1]-v[k+1])*ay
          const ref=rest[n/3]
          if(twice*ref>=.13*ref*ref)continue
          const cx=-ax-bx,cy=-ay-by
          const d=(.16*ref-twice)/(ax*ax+ay*ay+bx*bx+by*by+cx*cx+cy*cy+1e-8)
          v[i]+=ax*d;v[i+1]+=ay*d;v[j]+=bx*d;v[j+1]+=by*d;v[k]+=cx*d;v[k+1]+=cy*d
          changed=true
        }
        if(!changed)break
      }
    }
  }
  if(gl){
    m.uvs=new Float32Array(uv)
    gl.bindBuffer(gl.ARRAY_BUFFER,m.uvBuffer)
    gl.bufferData(gl.ARRAY_BUFFER,m.uvs,gl.STATIC_DRAW)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.indexBuffer)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,m.indices,gl.STATIC_DRAW)
  }
  return function sample(){
    const raw=p.meshVertices(i)
    verts.set(raw)
    for(let k=0,v=raw.length;k<mix.length;k+=2,v+=2){
      const a=mix[k],b=mix[k+1]
      verts[v]=.5*(verts[a]+verts[b])
      verts[v+1]=.5*(verts[a+1]+verts[b+1])
    }
    m.surface=verts
    return verts
  }
}
