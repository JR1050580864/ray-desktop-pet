// An extra premultiplied WebGL pass for animated facial detail. Its anchors
// come from the evaluated iris, sclera and lip meshes, after the head rotation.
// All dimensions below are in the 980-unit drawing space, including outfit D.
function middle(p,mesh,unit) {
  const a = p.meshVertices(mesh)
  let x=Infinity,X=-Infinity,y=Infinity,Y=-Infinity
  for(let i=0;i<a.length;i+=2) {
    x=Math.min(x,a[i]); X=Math.max(X,a[i])
    y=Math.min(y,a[i+1]); Y=Math.max(Y,a[i+1])
  }
  return [(x+X)/2/unit,(y+Y)/2/unit]
}
function brush(c,x,y,rx,ry,color){
  c.fillStyle=color
  c.beginPath()
  c.ellipse(x,y,rx,ry,0,0,2*Math.PI)
  c.fill()
}
function gleam(c,x,y,r) {
  c.beginPath(); c.moveTo(x,y-r)
  for (const [a,b] of [[1,0],[0,1],[-1,0],[0,-1]]) c.quadraticCurveTo(x,y,x+a*r,y+b*r)
  c.fillStyle='#fff9ec'
  c.fill()
}
function cheek(c,x,y,side,f){
  c.save(); c.translate(x,y); c.scale(side,1)
  c.globalAlpha=Math.min(1,.04+.95*f.blush)
  const g=c.createRadialGradient(0,0,0,0,0,12)
  g.addColorStop(0,'rgba(247,94,114,.52)')
  g.addColorStop(.65,'rgba(251,125,140,.29)')
  g.addColorStop(1,'rgba(255,149,146,0)')
  c.save(); c.scale(1,.63); brush(c,0,0,12,12,g); c.restore()
  c.lineWidth=.60; c.strokeStyle='#e77f87'
  for (const x of [-3.2,0,3.2]){
    c.beginPath(); c.moveTo(x-1,1.5); c.lineTo(x+1,-1.6); c.stroke()
  }
  c.restore()
}
function closedLid(c,side,open,f) {
  if(open>=.34)return
  c.save()
  c.scale(side,1)
  c.globalAlpha=Math.min(1,(.34-open)/.25)
  // The upper lid folds into a shorter curved lash during a happy squint.
  const g=c.createRadialGradient(-.4,-1.1,4,-.4,-1.1,13)
  g.addColorStop(0,'#fff3ef')
  g.addColorStop(.55,'rgba(255,242,239,.96)')
  g.addColorStop(1,'rgba(255,241,237,0)')
  brush(c,-.4,-1,13,5.9,g)
  const lift=2.8*f.smile
  c.strokeStyle='rgba(165,91,102,.43)'
  c.lineWidth=.45
  c.beginPath();c.moveTo(-7,-3.05);c.quadraticCurveTo(.7,-3.0-lift,8,-4.2);c.stroke()
  c.fillStyle='#53283c'
  c.beginPath()
  c.moveTo(-10.1,1.82)
  c.quadraticCurveTo(-.4,1.7-1.65*lift,8,-1.12)
  c.quadraticCurveTo(10,-.66,12.45,-2.81)
  c.quadraticCurveTo(11.94,-.46,9.56,.03)
  c.lineTo(11.76,.38)
  c.quadraticCurveTo(10.75,1.12,7.06,.87)
  c.quadraticCurveTo(-.4,3.65-1.54*lift,-10.1,1.82)
  c.fill()
  c.restore()
}
function pupil(c,dx,dy,open,f) {
  if(open<.21)return
  const a=f.rose, sz=.93+.095*a+.035*f.wide
  c.save()
  c.beginPath()
  c.ellipse(0,.15,9.6,5.25*open,0,0,Math.PI*2)
  c.clip()
  c.translate(dx,dy)
  c.scale(sz,sz)
  // Preserve the source iris at rest. Let a warm reflection spread out
  // underneath the lid during a sustained look.
  if(a>.01) {
    c.globalAlpha=Math.min(1,a*1.12)
    const g=c.createLinearGradient(0,-5.7,0,5.5)
    g.addColorStop(0,'#562844')
    g.addColorStop(.43,'#ae517c')
    g.addColorStop(.82,'#fe95ab')
    g.addColorStop(1,'#ffd6c3')
    brush(c,0,0,5.45,5.6,g)
    brush(c,0,-1,2.45,3.35,'#843459')
    c.beginPath(); c.moveTo(0,2.85)
    c.bezierCurveTo(-5.6,-.9,-2.4,-4.4,0,-1.9)
    c.bezierCurveTo(2.4,-4.4,5.6,-.9,0,2.85)
    c.fillStyle='#ffbbcb'; c.fill()
    gleam(c,2.95,2.3,.94+.28*Math.sin(9*f.time))
  }
  c.globalAlpha=.72+.28*a
  brush(c,-2.65,-2.0,1.24+.33*a,1.05+.42*a,'#fffdfb')
  brush(c,2.6,.65,.68,.74,'#fff4f2')
  c.restore()
}
function lips(c,f){
  const s=f.smile, gap=Math.max(0,f.mouth-.026)
  const w=3.4+3.92*s, y=.46-2.26*s-.37*(1-s)*f.attention
  c.strokeStyle=s>.3?'#9b4b5a':'#c47d7d'
  c.lineWidth=.60+.23*s
  c.beginPath()
  c.moveTo(-w,y)
  c.quadraticCurveTo(0,-.77+2.58*s,w,y)
  if(gap>.013){
    const depth=gap*10.2+.76*s
    c.bezierCurveTo(.66*w,depth,-.68*w,depth,-w,y)
    c.fillStyle='#a84561'; c.fill()
    c.save();c.clip()
    brush(c,0,depth*.79,w*.77,depth*.39,'#ff9da2')
    if(gap>.32)brush(c,0,-.73,w*.82,1.35,'#fff5ed')
    c.restore()
  }
  c.stroke()
  if(s>.1)brush(c,.8,gap*8.4+2.75,1.95,.69,'#fff7f7')
}
function program(gl) {
  const p=gl.createProgram()
  for(const [kind,src] of [
    [gl.VERTEX_SHADER,'attribute vec2 point; uniform vec4 box; varying vec2 uv; void main(){uv=point;gl_Position=vec4(box.xy+point*box.zw,0.,1.);}'],
    [gl.FRAGMENT_SHADER,'precision mediump float; uniform sampler2D tex; varying vec2 uv; void main(){gl_FragColor=texture2D(tex,uv);}']
  ]){
    const s=gl.createShader(kind);gl.shaderSource(s,src);gl.compileShader(s)
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s))
    gl.attachShader(p,s);gl.deleteShader(s)
  }
  gl.bindAttribLocation(p,0,'point');gl.linkProgram(p)
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p))
  return p
}
export function expression(p) {
  const gl=p.gl, unit=p.height/980
  const find=key=>p.meshIds.indexOf('ArtMesh'+key)
  const mouth=find('MouthClose')
  const eyes=['R','L'].map(s=>({iris:find('Irides'+s),white:find('Eyewhite'+s),open:'eye'+s}))
  if(mouth<0||eyes.some(e=>e.white<0||e.iris<0))throw Error('Missing face meshes')
  const c=document.createElement('canvas').getContext('2d')
  const W=114,H=76,dpr=4
  c.canvas.width=W*dpr;c.canvas.height=H*dpr
  const pass=program(gl), buffer=gl.createBuffer(), texture=gl.createTexture()
  const box=gl.getUniformLocation(pass,'box'), tex=gl.getUniformLocation(pass,'tex')
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,0,1,0,0,1,1,1]),gl.STATIC_DRAW)
  gl.bindTexture(gl.TEXTURE_2D,texture)
  for(const p of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,p,gl.LINEAR)
  for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,c.canvas.width,c.canvas.height,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
  const native=p.drawCommand.bind(p)
  p.drawCommand=(m,target)=>{if(m!==mouth) native(m,target)}
  function draw(f) {
    const [mx,my]=middle(p,mouth,unit)
    const x0=mx-W/2, y0=my-53
    const [l,r]=eyes.map(e=>middle(p,e.white,unit))
    const angle=Math.atan2(r[1]-l[1],r[0]-l[0])
    const co=Math.cos(angle),si=Math.sin(angle)
    c.setTransform(dpr,0,0,dpr,0,0)
    c.clearRect(0,0,W,H);c.translate(-x0,-y0)
    c.lineJoin=c.lineCap='round'
    for(let i=0;i<2;i++){
      const e=eyes[i], [x,y]=i?r:l
      const [ix,iy]=middle(p,e.iris,unit)
      const side=i?1:-1
      const turn=side*f.turn.neck
      const scale=f.eyeScale?.[i]??(1-.18*turn-.045*turn*turn)
      c.save(); c.translate(x,y); c.rotate(angle)
      c.scale(scale,1)
      closedLid(c,side,f[e.open],f)
      cheek(c,side*3.65,10.5,side,f)
      pupil(c,((ix-x)*co+(iy-y)*si)/scale,(iy-y)*co-(ix-x)*si,f[e.open],f)
      c.restore()
    }
    c.save(); c.translate(mx,my); c.rotate(angle)
    if(f.profileTurn){
      const a=f.profileTurn
      c.transform(1-.172*a*a,-.045*a,0,1,0,0)
    }
    lips(c,f)
    c.restore()
    const [sx,sy,ox,oy]=p.transform
    gl.useProgram(pass);gl.uniform1i(tex,0)
    gl.uniform4f(box,x0*unit*sx+ox,y0*unit*sy+oy,W*unit*sx,H*unit*sy)
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true)
    gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,c.canvas)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false)
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer); gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);gl.disableVertexAttribArray(1)
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4)
    return {mouth:[mx,my],eyes:[l,r]}
  }
  return {draw,dispose(){gl.deleteProgram(pass);gl.deleteBuffer(buffer);gl.deleteTexture(texture)}}
}
