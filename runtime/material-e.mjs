// E only. Resolve the materials once on the GPU at native texel centres.
// All positions are in the unposed, 980-high E rig. The resulting maps
// travel with the deformed surfaces, including at a fractional desktop DPI.
const vertex=`
attribute vec2 point;
varying vec2 uv;
void main(){
  uv=point;
  gl_Position=vec4(point*2.-1.,0.,1.);
}`
const fragment=`
precision highp float;
varying vec2 uv;
uniform sampler2D source;
uniform vec2 size, origin;
uniform int zone;
uniform float turn;

float light(vec2 d){return exp(-dot(d,d));}
void main(){
  vec4 src=texture2D(source,uv);
  if(src.a<.004){gl_FragColor=src;return;}
  vec3 c=src.rgb*255./src.a;
  vec2 p=origin+uv*size/1.5;
  float x=abs(p.x),y=p.y;
  // Interior contrast for seams, stitching and hair. Keep the area of
  // transparent edges and the glints on the metalwork unchanged.
  vec2 d=1./size;
  vec4 near=.25*(texture2D(source,uv+vec2(d.x,0.))+texture2D(source,uv-vec2(d.x,0.))
               +texture2D(source,uv+vec2(0.,d.y))+texture2D(source,uv-vec2(0.,d.y)));
  vec3 detail=clamp((src.rgb-near.rgb)*255.,-18.,18.)*smoothstep(.965,1.,min(src.a,near.a));
  if(zone==4 || zone==5){
    // Bring the saturated magenta flyaways back to D9's soft red hair.
    float hair=smoothstep(36.,67.,c.r-c.g)*(1.-smoothstep(123.,191.,c.g));
    vec3 wash=zone==4?vec3(-5.,-.8,1.):mix(vec3(7.,6.,6.),vec3(-9.,-2.,1.),smoothstep(116.,191.,c.r));
    c+=wash*hair;
  }
  float skin=0.;
  if(zone>=1 && zone<=3){
    // D9's leg halftones have G-B near 5, versus 2–3 in E. Preserve
    // specular whites, darker ink, straps, gloves, socks and the grey top.
    float region=zone==1?1.-smoothstep(827.,837.,y):
      zone==2?1.-smoothstep(451.,462.,y):
      1.-smoothstep(233.,247.,y)+smoothstep(333.,340.,y);
    skin=region*smoothstep(213.,240.,c.r)*smoothstep(12.,24.,c.r-c.g)
        *(1.-smoothstep(9.,22.,abs(c.g-c.b)));
    float g=222.4+1.035*(c.g-222.);
    vec3 tint=vec3(c.r-clamp(.15*(229.-c.g),0.,6.),g,mix(c.b,g-5.4,.75));
    if(zone==1){
      tint+=vec3(0.,1.5,1.15)*(1.-smoothstep(556.,632.,y));
      tint-=vec3(.62,1.93,2.55)*light(vec2(0.,(y-729.)/83.));
    }
    if(zone==2){
      // A narrow reflected highlight over the rounded deltoid.
      float crest=y-234.-.03*(x-51.)*(x-51.);
      float sheen=.53*light(vec2((x-54.)/15.,(y-240.)/12.))
                 +.62*light(vec2((x-54.)/7.5,crest/.66));
      tint=mix(tint,vec3(255.,250.,244.),min(1.,sheen));
    }
    if(zone==3){
      float roll=light(vec2((x-19.)/13.,(y-368.)/26.));
      tint+=vec3(.5,1.,.9)*roll-vec3(.95,1.65,.95)*smoothstep(332.,347.,y);
    }
    c=mix(c,tint,skin);
  }
  c+=detail*(1.-skin)*.44;
  if(turn!=0.){
    // The front fabric rolls into different light on a turn. Approximate
    // its horizontal normals from the rounded cross section. Use the same
    // original pigment, ink and stitching for both directions of light.
    float radius=42.+18.*light(vec2(0.,(y-281.)/27.));
    float n=clamp(turn*p.x/radius,-1.,1.);
    float rim=smoothstep(.14,.99,n);
    float reflection=light(vec2((n+.54)/.38,(y-269.)/28.));
    c*=1.+.032*smoothstep(.12,.88,-n)-vec3(.114,.139,.123)*rim;
    c+=vec3(9.,8.,7.)*reflection*smoothstep(65.,187.,c.g);
    // Stay inside the opaque textile. The base pass owns the antialiased
    // silhouette, the printed band and the exposed skin at the neckline.
    src.a*=smoothstep(.965,1.,min(src.a,near.a))*smoothstep(219.,249.,y)
         *(1.-smoothstep(303.,328.,y))*(1.-skin);
  }
  gl_FragColor=vec4(clamp(c/255.,0.,1.)*src.a,src.a);
}`

const zones={legL:1,legR:1,armL:2,armR:2,body:3,fringe:4,hairShell:4,
  hairFrontL:4,hairFrontR:4,templeL:4,templeR:4,earL:4,earR:4,
  hairBackL:5,hairBackR:5,accessory:0,skirt:0,tie:0}

export function materialsE(p,rig){
  const {gl}=p,unit=p.height/980
  const lightMaps={}
  const saved=gl.getParameter(gl.FRAMEBUFFER_BINDING),viewport=gl.getParameter(gl.VIEWPORT)
  const fb=gl.createFramebuffer(),program=gl.createProgram(),quad=gl.createBuffer()
  try{
    for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const shader=gl.createShader(type)
      gl.shaderSource(shader,src);gl.compileShader(shader)
      gl.attachShader(program,shader);gl.deleteShader(shader)
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader))
    }
    gl.bindAttribLocation(program,0,'point');gl.linkProgram(program)
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
    gl.useProgram(program)
    const loc=name=>gl.getUniformLocation(program,name)
    const size=loc('size'),origin=loc('origin'),zone=loc('zone'),turn=loc('turn')
    gl.activeTexture(gl.TEXTURE0);gl.uniform1i(loc('source'),0)
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb)
    gl.bindBuffer(gl.ARRAY_BUFFER,quad)
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,0,1,0,0,1,1,1]),gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0)
    // Render both lighting variants before replacing the native body map.
    for(const [id,type,dir=0] of [['body',3,-1],['body',3,1],...Object.entries(zones)]){
      const {base,index}=rig.parts[id],m=p.meshes[index],old=p.textures[m.texture]
      const w=Math.round((base.at(-2)-base[0])*unit),h=Math.round((base.at(-1)-base[1])*unit)
      // WebGL 1 requires power-of-two textures for trilinear sampling.
      const W=2**Math.ceil(Math.log2(w+8)),H=2**Math.ceil(Math.log2(h+8))
      const texture=gl.createTexture()
      gl.bindTexture(gl.TEXTURE_2D,texture)
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,W,H,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0)
      if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE){
        gl.deleteTexture(texture)
        continue
      }
      gl.viewport(4,4,w,h)
      gl.bindTexture(gl.TEXTURE_2D,old)
      gl.uniform1f(turn,dir)
      gl.uniform1i(zone,type);gl.uniform2f(origin,base[0],base[1]);gl.uniform2f(size,w,h)
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4)
      gl.bindTexture(gl.TEXTURE_2D,texture)
      gl.generateMipmap(gl.TEXTURE_2D)
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
      if(dir){
        lightMaps[dir]=p.textures.push(texture)-1
        continue
      }
      for(let i=0;i<m.uvs.length;i+=2){
        m.uvs[i]=(4+m.uvs[i]*w)/W
        m.uvs[i+1]=(4+m.uvs[i+1]*h)/H
      }
      gl.bindBuffer(gl.ARRAY_BUFFER,m.uvBuffer)
      gl.bufferSubData(gl.ARRAY_BUFFER,0,m.uvs)
      p.textures[m.texture]=texture
      gl.deleteTexture(old)
    }
  }finally{
    gl.bindFramebuffer(gl.FRAMEBUFFER,saved);gl.viewport(...viewport)
    gl.useProgram(null);p.current=null
    gl.deleteBuffer(quad);gl.deleteFramebuffer(fb);gl.deleteProgram(program)
  }
  return yaw=>{
    const index=lightMaps[Math.sign(yaw)]
    if(index===undefined||Math.abs(yaw)<.001)return
    const mesh=p.meshes[rig.parts.body.index],base=mesh.texture
    mesh.texture=index
    try{rig.draw('body',Math.abs(yaw))}finally{mesh.texture=base}
  }
}
