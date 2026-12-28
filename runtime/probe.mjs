// Replay-only probes lock onto the same vertices over the entire clip.
// Report movement inside a 980-high character canvas, independent of zoom.
const places={
  lips:['MouthClose',()=>true],
  ear:['EarsR',(_,y)=>y<39],
  hair:['BackHairR',(x,y)=>y>355 && x<118],
  sleeve:['HandwearR',(_,y)=>y>493],
  chest:['Topwear',(_,y)=>y<320],
  hem:['Bottomwear',(_,y,max)=>y>max-35],
  sole:['LegwearR',(_,y)=>y>929],
}
export function probe(p) {
  const unit=p.height/980
  let spots
  const frames=[]
  function observe(){
    if(!spots)spots=Object.entries(places).map(([key,[part,test]])=>{
      const index=p.meshIds.indexOf('ArtMesh'+part)
      const v=p.meshVertices(index)
      const ymax=Math.max(...v.filter((_,i)=>i%2))/unit
      const points=[]
      for(let i=0;i<v.length;i+=2)if(test(v[i]/unit,v[i+1]/unit,ymax))points.push(i)
      if(!points.length)throw Error('No measurement points for '+part)
      return {index,points,key}
    })
    const frame={}
    for(const {index,points,key} of spots){
      const v=p.meshVertices(index)
      frame[key]=points.reduce((val,i)=>val+v[i],0)/unit/points.length
    }
    frames.push(frame)
  }
  function summary(){
    return Object.fromEntries(spots.map(({key})=>{
      const x=frames.map(row=>row[key])
      const lo=Math.min(...x),hi=Math.max(...x)
      const deltas=x.slice(1).map((v,i)=>Math.abs(v-x[i]))
      return [key,{rangeX:+(hi-lo).toFixed(2),maxStepX:+Math.max(...deltas).toFixed(2),maxFrame:x.indexOf(hi),minFrame:x.indexOf(lo)}]
    }))
  }
  return {observe,summary}
}
