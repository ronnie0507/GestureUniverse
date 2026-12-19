import * as T from './three.module.js'
export function universe(canvas,planets,select){
 const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'})
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(42,1,.05,1500)
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 const group=new T.Group();scene.add(group)
 const focus=new T.Vector3(),target=new T.Vector3(),pointer=new T.Vector2(),ray=new T.Raycaster()
 let zoom=1,distance=8,yaw=0,pitch=.27,angle=0,tilt=.27,wide=false,index=5,burstAt=-100,spread=1
 let seed=8921
 function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 function texture(w,h,paint){
  const el=document.createElement('canvas');el.width=w;el.height=h
  paint(el.getContext('2d'),w,h)
  const map=new T.CanvasTexture(el);map.colorSpace=T.SRGBColorSpace;return map
 }
 const glow=texture(128,128,c=>{
  let g=c.createRadialGradient(64,64,0,64,64,64)
  for(const [p,a] of [[0,1],[.18,.62],[.44,.17],[1,0]])g.addColorStop(p,'rgba(255,255,255,'+a+')')
  c.fillStyle=g;c.fillRect(0,0,128,128)
 })
 function halo(parent,r,color,opacity){
  const spr=new T.Sprite(new T.SpriteMaterial({map:glow,color,opacity,transparent:true,blending:T.AdditiveBlending,depthWrite:false}))
  spr.scale.setScalar(r);parent.add(spr);return spr
 }
 function surface(i,color){
  return texture(1024,512,(c,w,h)=>{
   c.fillStyle=color;c.fillRect(0,0,w,h)
   let gas=[1,4,5,6,7].includes(i)
   if(gas){
    for(let j=0;j<h;j++){
     let intensity=Math.sin(j*.085)+.5*Math.sin(j*.23)+.21*Math.sin(j*.71)+rnd()*.3
     c.fillStyle=intensity>0?'#fff3d5':'#412330'
     c.globalAlpha=Math.abs(intensity)*(i===4?.32:i===5?.19:.075)
     c.beginPath()
     for(let k=0;k<=w;k+=8)c.lineTo(k,j+Math.sin(k*Math.PI/128+j*.06)*1.8+Math.sin(k*Math.PI/64)*.5)
     c.lineWidth=2;c.strokeStyle=c.fillStyle;c.stroke()
    }
    if(i===4){c.fillStyle='#a85435';c.globalAlpha=.85;c.beginPath();c.ellipse(780,310,51,18,-.08,0,7);c.fill()}
   }else{
    for(let j=0;j<155;j++){
     let x=rnd()*w,y=rnd()*h,s=3+rnd()*43
     for(let k=0;k<22;k++){
      c.fillStyle=i===2?(y<54||y>458?'#faffff':k<12?'#5b9665':'#acac6a'):k%2?'#391e21':'#ffdbb0'
      c.globalAlpha=i===2?.55:.115
      c.beginPath();c.ellipse(x,y,s,s*.65,rnd(),0,7);c.fill();x+=(rnd()-.5)*s;y+=(rnd()-.5)*s;s*=.94
     }
    }
   }
   for(let j=0;j<32000;j++){
    c.globalAlpha=rnd()*.13;c.fillStyle=j%2?'white':'#091223'
    c.fillRect(rnd()*w,rnd()*h,1+rnd()*4,1)
   }
   if(i===2)for(let j=0;j<550;j++){
    c.globalAlpha=.28;c.fillStyle='white';c.beginPath();c.ellipse(rnd()*w,rnd()*h,rnd()*40,1+rnd()*4,-.23,0,7);c.fill()
   }
  })
 }
 const starGeo=new T.BufferGeometry(),p=[],colors=[]
 for(let j=0;j<13000;j++){
  const a=rnd()*Math.PI*2,r=65+rnd()*62,z=j<8100?rnd()*2-1:Math.max(-.99,Math.min(.99,(rnd()+rnd()-1)*.32+Math.sin(a*2)*.34))
  p.push(Math.cos(a)*r*Math.sqrt(1-z*z),z*r,Math.sin(a)*r*Math.sqrt(1-z*z))
  const col=new T.Color([0xd5ecff,0xffddba,0x8ee4ff,0xb9abff][j%4]).multiplyScalar(.35+rnd()*.65)
  colors.push(col.r,col.g,col.b)
 }
 starGeo.setAttribute('position',new T.Float32BufferAttribute(p,3))
 starGeo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 const sky=new T.Points(starGeo,new T.PointsMaterial({vertexColors:true,size:.36,map:glow,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
 scene.add(sky)
 const light=new T.DirectionalLight(0xfff1da,3.2);scene.add(light,new T.AmbientLight(0x92b6ff,.32))
 const sun=new T.Mesh(new T.SphereGeometry(1.45,64,40),new T.MeshBasicMaterial({color:0xffe0a0}))
 halo(sun,11,0xff9640,1);halo(sun,5,0xffbe61,1);group.add(sun)
 const items=[],radii=[.31,.52,.57,.39,1.29,1.03,.74,.69]
 planets.forEach((b,i)=>{
  const holder=new T.Group(),r=radii[i],orbit=[3,4.9,6.9,9,12,16.5,20.5,24][i]
  const body=new T.Mesh(new T.SphereGeometry(r,88,56),new T.MeshStandardMaterial({map:surface(i,b[1]),roughness:.9}))
  body.rotation.z=[0,.04,.41,.44,.06,.45,1.5,.5][i];body.userData.index=i;holder.add(body)
  halo(holder,r*4.8,b[1],.46)
  if(i===5||i===6){
   const map=texture(512,2,c=>{
    for(let x=0;x<512;x++){
     c.globalAlpha=x>315&&x<338?.04:x>457?.15:.38+rnd()*.56
     c.fillStyle=['#fbe7be','#bca180','#fce1b2','#bfa682'][Math.floor(x/55)%4]
     c.fillRect(x,0,1,2)
    }
   })
   let ringGeo=new T.RingGeometry(1.23*r,2.24*r,160)
   let pos=ringGeo.attributes.position
   for(let j=0;j<pos.count;j++)ringGeo.attributes.uv.setXY(j,Math.hypot(pos.getX(j),pos.getY(j))<1.7*r?0:1,.5)
   const ring=new T.Mesh(ringGeo,new T.MeshBasicMaterial({map,side:T.DoubleSide,transparent:true,opacity:i===5?.88:.3,depthWrite:false}))
   ring.rotation.order='ZXY';ring.rotation.z=i===5?.37:1.22;ring.rotation.x=1.29;holder.add(ring)
  }
  const line=new T.LineLoop(new T.BufferGeometry().setFromPoints(Array.from({length:256},(_,j)=>new T.Vector3(Math.cos(j*Math.PI/128)*orbit,0,Math.sin(j*Math.PI/128)*orbit))),new T.LineBasicMaterial({color:0x88c2fd,transparent:true,opacity:.22,depthWrite:false}))
  group.add(holder,line);items.push({holder,body,orbit,line,r,theta:i===5?1.24:i*2.37+.3})
 })
 const dustGeo=new T.BufferGeometry(),dust=[]
 for(let j=0;j<3600;j++){
  let r=1+Math.pow(rnd(),.58)*5,a=r*1.45+(j%3)*2.094+(rnd()-.5)*.65
  dust.push(Math.cos(a)*r,(rnd()-.5)*.44,Math.sin(a)*r)
 }
 dustGeo.setAttribute('position',new T.Float32BufferAttribute(dust,3))
 const swarm=new T.Points(dustGeo,new T.PointsMaterial({color:0x8adfff,size:.046,transparent:true,map:glow,blending:T.AdditiveBlending,depthWrite:false}))
 scene.add(swarm)
 function resize(){
  cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()
  renderer.setPixelRatio(Math.min(1.7,devicePixelRatio));renderer.setSize(innerWidth,innerHeight,false)
 }
 resize();addEventListener('resize',resize)
 function choose(i){index=i;wide=false;zoom=1;pitch=.27;yaw=0;spread=1}
 function orbit(dx,dy){yaw+=dx;pitch=Math.max(-1.35,Math.min(1.35,pitch+dy))}
 function scale(x){zoom=Math.max(.6,Math.min(2.3,zoom*x))}
 function pick(x,y){
  pointer.set(2*x-1,1-2*y);ray.setFromCamera(pointer,cam)
  let hit=ray.intersectObjects(items.map(a=>a.body),false)[0]
  if(hit){select(hit.object.userData.index);return true}
  return false
 }
 let prev
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);prev=[e.clientX,e.clientY,0]}
 canvas.onpointermove=e=>{if(!prev)return;let x=e.clientX-prev[0],y=e.clientY-prev[1];orbit(-x*.006,y*.006);prev=[e.clientX,e.clientY,prev[2]+Math.abs(x)+Math.abs(y)]}
 canvas.onpointerup=e=>{if(prev&&prev[2]<6)pick(e.clientX/innerWidth,e.clientY/innerHeight);prev=null}
 canvas.onlostpointercapture=()=>prev=null
 canvas.onwheel=e=>{e.preventDefault();scale(Math.exp(-e.deltaY*.001))};canvas.ondblclick=()=>select(index)
 const clock=new T.Clock()
 let first=true,elapsed=0,verified=false,paused=false
 function draw(){
  const dt=Math.min(.05,clock.getDelta()),ease=reduced?1:1-Math.exp(-dt*5)
  elapsed+=dt
  for(let i=0;i<items.length;i++){
   const o=items[i]
   if(!reduced&&!paused){o.theta+=dt*.085/Math.pow(i+1,.65);o.body.rotation.y+=dt*.09}
   o.holder.position.set(Math.cos(o.theta)*o.orbit,0,Math.sin(o.theta)*o.orbit)
   o.holder.visible=wide||i===index||distance>12;sun.visible=wide||distance>12;o.line.material.opacity+=(Number(wide)*.24-o.line.material.opacity)*ease
  }
  const item=items[index]
  if(wide)target.set(0,0,0);else target.copy(item.holder.position)
  const mobile=innerWidth<=900,aspect=Math.min(1,cam.aspect)
  const desired=(wide?79:item.r*(index===5||index===6?7.7:5.6))*(mobile?1.15/aspect:Math.max(1,1.5/cam.aspect))/zoom
  if(first){focus.copy(target);distance=desired*1.25;first=false}
  focus.lerp(target,ease);distance+=(desired-distance)*ease;angle+=(yaw-angle)*ease;tilt+=((wide?Math.min(1.48,pitch+.69):pitch)-tilt)*ease
  cam.position.set(Math.sin(angle)*Math.cos(tilt),Math.sin(tilt),Math.cos(angle)*Math.cos(tilt)).multiplyScalar(distance).add(focus)
  cam.lookAt(focus);sky.position.copy(cam.position);sky.rotation.z+=reduced?0:dt*.003
  light.position.set(-4,4,2).applyQuaternion(cam.quaternion)
  const life=Math.min(1,(elapsed-burstAt)/2.1)
  swarm.position.copy(focus);swarm.rotation.y+=reduced?0:dt*.055
  swarm.rotation.z=.27
  const size=distance*.14*(life<1?.2+life*2:spread)
  swarm.scale.lerp(new T.Vector3(size,size,size),ease)
  swarm.material.size=distance*.006;swarm.material.opacity=life<1?1-life*.7:.44
  swarm.material.color.setHex(life<1?0xffad78:0x8adfff)
  renderer.render(scene,cam)
  if(!verified&&renderer.info.render.triangles>0){
   const gl=renderer.getContext(),sample=new Uint8Array(4)
   gl.readPixels(Math.floor(gl.drawingBufferWidth/2),Math.floor(gl.drawingBufferHeight/2),1,1,gl.RGBA,gl.UNSIGNED_BYTE,sample)
   if(sample[3]>0&&sample[0]+sample[1]+sample[2]>0){
    verified=true;canvas.dataset.drawn='yes'
   }
  }
  requestAnimationFrame(draw)
 }
 draw()
 return {choose,scale,orbit,pick,pause:v=>{paused=v},overview:v=>{wide=v;zoom=1;pitch=.27},expand:v=>spread=v,burst:()=>{burstAt=elapsed;swarm.scale.setScalar(.01)}}
}