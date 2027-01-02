'use strict'
const {matte:paper}=require('../ensemble.cjs')
// One seed per enclosed white paper region. Let the flood leave a
// subpixel edge rather than reinstating the area as a fabric glint.
const holes={
 A1:[[124,350],[116,354],[132,348],[218,740],[215,735],[299,728],[264,844],[402,55],[398,72]],
 A2:[[308,227],[206,237],[647,247],[121,286],[284,249]],
 D2:[[387,124],[567,103],[561,108],[490,100],[296,285],[430,329]], E1:[[629,185]], C1:[[550,142],[544,118],[486,91],[287,89]], B1:[[601,311],[145,606]]
}
function matte(id,src,cuts){
 for(const [x,y] of holes[id]??[])cuts.gap[x+y*src.width]=1
 return paper(id,src,cuts)
}
module.exports={matte}
