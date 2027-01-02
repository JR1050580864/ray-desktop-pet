'use strict'
function underpaint(id,part,x,y){
 // The bare wrist ends at the glove. Its light backing must not
 // extrude under the free curl past the narrow contact point.
 if(id==='A2'&&part==='armR'&&x>512&&y>218)return false
 if(id==='A2'&&part==='rearR'&&x>509&&y<224)return false
 return true
}
require('../build-illustrated.cjs')({root:__dirname,operator:'Yao',settings:'遥设定',underpaint})
