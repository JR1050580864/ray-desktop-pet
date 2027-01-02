'use strict'
function underpaint(id,part,x,y){
 if(id!=='B1')return true
 // Keep the cuff overlap inside the moving hand. Continue the upper
 // sleeve under the elbow, without borrowing the pointed outer corner.
 if(part==='sleeveL')return y>=199 && (y<237||x<187+(y-237)*.14)
 if(part==='armL')return x>=187 && y>=223 && y<=301
 if(x<218&&y>170&&y<323)return false
 return true
}
require('../build-illustrated.cjs')({root:__dirname,operator:'Meila',settings:'玫拉设定',underpaint})
