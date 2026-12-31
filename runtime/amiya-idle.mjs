// One clock per loaded outfit. Only physical pointer events can wake it.
// A shuffled bag guarantees variety even with an unlucky random sequence.
export const expressions=['smile','wonder','down','sky']
export function idleFaces(random=Math.random,choices=expressions){
 let remaining=0,elapsed=0,playing='',last='',cooling=false,amount=0,duration=0
 const bag=[]
 function interval(){remaining=6+7*random()}
 function pick(){
   if(!bag.length){
     bag.push(...choices)
     for(let i=bag.length-1;i>0;i--){
       const j=Math.floor(random()*(i+1))
       ;[bag[i],bag[j]]=[bag[j],bag[i]]
     }
     if(bag.at(-1)===last)[bag[0],bag[bag.length-1]]=[bag.at(-1),bag[0]]
   }
   return bag.pop()
 }
 const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
 interval()
 return (dt,active)=>{
   if(active){
     if(!cooling)interval()
     cooling=true
     amount=Math.max(0,amount-dt/.16)
     if(!amount)playing=''
   }else if(cooling){
     amount=Math.max(0,amount-dt/.16)
     if(!amount){playing='';cooling=false}
   }else if(playing){
     elapsed+=dt
     amount=smooth(elapsed/.43)*smooth((duration-elapsed)/.55)
     if(elapsed>=duration){playing='';interval()}
   }else if((remaining-=dt)<=0){
     last=playing=pick();duration=2.45+random()*1.35;elapsed=0
   }
   return {name:playing,amount,remaining}
 }
}

export function expressionPose(f,{name,amount}){
 const a=k=>name===k?amount:0
 const smile=a('smile'),wonder=a('wonder'),down=a('down'),sky=a('sky')
 const idle=smile+wonder+down+sky
 const turn={...f.turn,lookUp:f.turn.lookUp*(1-.8*idle)+.72*sky-.7*down+.18*wonder,
   neck:f.turn.neck*(1-.78*idle)-.24*sky+.095*smile}
 return {...f,turn,down,wonder,sky,idleSmile:smile,
   gazeX:f.gazeX*(1-.9*idle)-.48*sky+.28*wonder-.18*down,
   gazeY:f.gazeY*(1-.95*idle)+.75*sky+.43*wonder-.7*down,
   roll:f.roll*(1-.67*idle),
   smile:Math.max(f.smile,smile),blush:Math.max(f.blush,.49*smile+.12*wonder),
   eyeL:f.eyeL*(1-.52*down-.076*smile+.1*wonder),eyeR:f.eyeR*(1-.52*down-.076*smile+.1*wonder)}
}
