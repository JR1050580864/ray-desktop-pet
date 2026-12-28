import * as THREE from 'three'

// Extrude the back faces of selected skinned meshes by a fraction of a mm.
// Exclude transparent elements, lashes, highlights and all facial features.
export function finish(model) {
  const skins=[],shapes=[],accents=[],inks=new Map()
  const outline=(color,t)=>{
    const key=color+':'+t
    if(!inks.has(key)){
      const ink=new THREE.MeshBasicMaterial({color,side:THREE.BackSide})
      ink.onBeforeCompile=shader=>{
        shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\ntransformed += normal * '+(t*.001).toFixed(6)+';')
      }
      ink.customProgramCacheKey=()=>key
      inks.set(key,ink)
    }
    return inks.get(key)
  }
  model.traverse(o=>{
    if(!o.isSkinnedMesh)return
    const mat=o.material.name, node=o.name+' '+o.parent.name
    const position=o.geometry.getAttribute('position')
    if(/Brows[LR]/.test(node) || (/Mouth/.test(node) && /Mouth|Pearl/.test(mat))) {
      shapes.push({position,rest:position.clone(),brow:/Brows/.test(node)})
    }
    const iris=/Eyes.*iris/i.test(mat), face=/Face.*porcelain/i.test(mat)
    if(face || iris) {
      const attr=o.geometry.getAttribute('color')
      if (attr) {
        const points=[]
        for(let k=0;k<position.count;k++) {
          const x=Math.abs(position.getX(k)),y=position.getY(k),z=position.getZ(k)
          const weight=iris?1:z<.038?0:Math.exp(-(((x-.043)/.021)**2 + ((y-1.496)/.013)**2))
          if (weight>.013) points.push([k,weight,attr.getX(k),attr.getY(k),attr.getZ(k)])
        }
        accents.push({attr,points,iris})
      }
    }
    if(o.material.transparent||!o.geometry.attributes.normal||position.count<72)return
    const garment=/[ABCD]_(Arms|Legs|Coat|Jacket|Blouse|Dress|Footwear|Vest|Cover|Shorts|Trouser|Inner|Pleats|Scarf|Torso|Top|Skirt|Sleeves)/.test(node)
    if (!garment && !/Ears|Crown|Cascade|Fringe|Curl|FlowerBraid/.test(node) && !face)return
    if(/Glint|Pearl|Glass|Silver|Gold|Fire|Iris/.test(mat)) return
    const hair=/Ears|Hair|Wine|Berry|Ruby/.test(mat), skin=face||/Skin/.test(mat)
    const color=skin?0x9b585c:hair?0x52192e:/Sand|Linen|Ochre|Khaki/.test(mat)?0x664538:
      /Sailor|Blue|Sky|Pale|White|Ivory|Cream/.test(mat)?0x575062:0x2b1f32
    const width=face?.00094:/Ears/.test(node)?.00032:hair?.00075:skin?.00105:.00112
    skins.push([o,outline(color,width*1000)])
  })
  for(const [obj,mat] of skins) {
    const edge=new THREE.SkinnedMesh(obj.geometry,mat)
    edge.name='Ink'
    edge.bind(obj.skeleton,obj.bindMatrix)
    edge.frustumCulled=false
    edge.renderOrder=1
    obj.add(edge)
  }
  return f=>{
    const smile=f.smile
    for(const {position,rest,brow} of shapes) {
      for(let k=0;k<position.count;k++){
        const x=rest.getX(k),y=rest.getY(k),z=rest.getZ(k)
        const dy=brow?.0029*f.wide+.00155*f.hover-.001*f.pet:
          (.00395*Math.min(1,(x/.009)**2)-.0008)*smile
        position.setXYZ(k,x*(brow?1:1+.32*smile),y+dy,z+(brow?.04:.52)*dy)
      }
      position.needsUpdate=true
    }
    for(const {attr,points,iris} of accents){
      const amount=iris?f.rose:f.blush
      for(const [i,w,r,g,b] of points){
        const k=w*amount
        if(iris)attr.setXYZ(i,Math.min(1,r*(1+.83*k)+.045*k),g*(1-.41*k),b*(1-.18*k))
        else attr.setXYZ(i,r,g*(1-.33*k),b*(1-.15*k))
      }
      attr.needsUpdate=true
    }
  }
}
