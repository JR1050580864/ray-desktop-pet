// A DOM-free evaluator for the actual desktop rigs, including their drawable indices.
import fs from 'node:fs'
const bytes = path=>fs.readFileSync(new URL(path,import.meta.url))
const wasm=new WebAssembly.Module(bytes('./lib/p2l_runtime.wasm'))
export function runtimeRig(id) {
  const a=new WebAssembly.Instance(wasm,{}).exports
  const file=bytes('../Live2D/'+id+'/export/'+id+'.p2lrt')
  const ptr=a.p2l_alloc(file.length),tmp=a.p2l_alloc(512)
  new Uint8Array(a.memory.buffer,ptr,file.length).set(file)
  const rig=a.p2l_rig_load(ptr,file.length,tmp,512)
  if(!rig)throw Error('Unable to load '+id)
  a.p2l_dealloc(ptr,file.length)
  const ids=part=>Array.from({length:a['p2l_'+part+'_count'](rig)},(_,i)=>{
    const str=new Uint8Array(a.memory.buffer,a['p2l_'+part+'_id'](rig,i))
    return new TextDecoder().decode(str.subarray(0,str.indexOf(0)))
  })
  const meshIds=ids('mesh'), params=ids('parameter')
  a.p2l_behaviors(rig,0)
  a.p2l_canvas(rig,tmp,tmp+4)
  const [width,height]=new Float32Array(a.memory.buffer,tmp,2)
  const meshes=meshIds.map((name,i)=>{
    const vertices=a.p2l_mesh_vertex_count(rig,i), at=a.p2l_mesh_indices(rig,i,tmp)
    const n=new Uint32Array(a.memory.buffer,tmp,1)[0]
    return {name,vertices,indices:new Uint32Array(a.memory.buffer,at,n).slice()}
  })
  return {width,height,meshIds,meshes,
    meshVertices(i){return meshes[i].surface || new Float32Array(a.memory.buffer,a.p2l_mesh_vertices(rig,i),2*meshes[i].vertices)},
    setParameter(name,x){const i=params.indexOf(name);if(i<0)throw Error(name);a.p2l_set_parameter(rig,i,x)},
    update(dt){a.p2l_update(rig,dt)}
  }
}
