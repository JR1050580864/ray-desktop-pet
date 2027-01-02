'use strict'
require('../build-illustrated.cjs')({
 root:__dirname,operator:'Humus',settings:'休谟斯设定',
 // Stop the hidden shaft at the upper edge of its steel tube.
 underpaint:(id,part,u,v)=>!(id==='A1'&&part==='weapon'&&v>270&&v<326&&u<498&&Math.abs(u+.8*v-673)>19)
})
