// Read-only check of the accepted desktop rig and the coordinate convention.
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const root=new URL('../../../../',import.meta.url)
const reference=JSON.parse(readFileSync(new URL('../references/d9.json',import.meta.url)))
const changed=[]
for(const [rel,expected] of Object.entries(reference.files)){
  try{
    const bytes=readFileSync(new URL(rel,root))
    const src=/\.(?:m?js|json)$/.test(rel)?bytes.toString('utf8').replaceAll('\r\n','\n'):bytes
    if(createHash('sha256').update(src).digest('hex')!==expected)changed.push(rel)
  }catch{changed.push(rel)}
}
assert(!changed.length,'Check changes to D9 before using as reference: '+changed.join(', '))
const {makeShape9}=await import(new URL('runtime/puppet9.mjs',root))
const {Behavior}=await import(new URL('runtime/motion.mjs',root))
const raw=new Behavior(JSON.parse(readFileSync(new URL('shared/ray.json',root))),()=>.46).step(1/60,0,0)
const zero=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,typeof v==='number'?0:v]))
const f={...zero(raw),eyeL:1,eyeR:1,time:1.4,attention:0,turn:zero(raw.turn)}
const face=makeShape9()('D',f,1/60).face9
const [l,r]=face.eyes
const vector=[r[0]-l[0],face.nose[1]-l[1],face.mouth[1]-l[1],face.chin[1]-l[1],face.chin[1]-face.mouth[1]]
for(const [i,value] of vector.entries())assert(Math.abs(value-Object.values(reference.front)[i])<1e-4,'D9 reference mismatch '+i)
console.log('D9 OK',Object.keys(reference.files).length,'files. Neutral:',vector.map(v=>+v.toFixed(3)),fileURLToPath(root))
