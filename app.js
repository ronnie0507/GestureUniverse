'use strict'
const $=id=>document.getElementById(id)
const planets=[
 ['Mercury','#ada398','The smallest planet races around the Sun in just 88 Earth days. Its surface is covered in impact craters.','4,879','88 days'],
 ['Venus','#e6a15d','Sulfuric acid clouds hide a volcanic landscape. Venus rotates in the opposite direction to most planets.','12,104','225 days'],
 ['Earth','#2865ac','Liquid oceans cover most of our home planet. A thin atmosphere scatters sunlight into a blue sky.','12,742','365 days'],
 ['Mars','#c55b38','Iron oxides give Mars its red colour. Its volcano Olympus Mons towers over the surrounding plains.','6,779','687 days'],
 ['Jupiter','#e4b98d','Bands of clouds flow in opposite directions around this gas giant. The Great Red Spot is a vast storm.','139,820','11.9 years'],
 ['Saturn','#e2bb86','Countless fragments of ice and rock trace the rings of this pale gold giant. Some are as small as grains of dust.','116,460','29.5 years'],
 ['Uranus','#8bd4d5','This ice giant spins almost on its side. Its unusual tilt gives each pole decades of continuous sunlight.','50,724','84 years'],
 ['Neptune','#436fdc','The outermost planet has some of the fastest winds in the solar system. A single orbit lasts nearly 165 Earth years.','49,244','164.8 years']
]
let view,models,selected=5,wide=false,timer,sequenceType='Recorded LSTM',running=false,busy=false,tracker,stream,mem=[],lastHand=null
let cameraAttempt=0,trackerPromise=null,testedFrames=0,foundHand=false,paused=false,realMem=[],motionLatched=false,idleFrames=0,seekTime=0
let lastPose='',repeat=0,latched='',nextMove=0,prevVideo=-1,frameId=0,lastTick=0,prevGap=null
const pct=x=>(x*100).toFixed(1)+'%'
function message(s,ms=2600){clearTimeout(timer);$('toast').textContent=s;$('toast').style.opacity=1;if(ms)timer=setTimeout(()=>$('toast').style.opacity=0,ms)}
function eventLog(gesture,model='Manual',confidence=1,latency=0){
 fetch('/api/events',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({gesture,model,confidence,latency,planet:selected})}).then(r=>{if(!r.ok)throw Error()}).catch(()=>message('History unavailable'))
}
function describe(){
 const [name,color,description,diameter,period]=planets[selected]
 $('number').textContent=wide?'SYSTEM OVERVIEW':'PLANET   0'+(selected+1)+'   /   08'
 $('title').textContent=wide?'Sol':name
 $('info').textContent=wide?'Explore the eight planets. Select a world below or point at its orbiting sphere to move closer. Sizes and distances are illustrative.':description
 $('stats').innerHTML=wide?'<span><small>PLANETS</small>8</span><span><small>STAR</small>Sun</span>':'<span><small>DIAMETER</small>'+diameter+' km</span><span><small>ORBIT</small>'+period+'</span>'
 $('overview').textContent=wide?'Return to '+name+' ↗':'View solar system ↗'
 Array.from($('rail').children).forEach((el,i)=>{el.classList.toggle('selected',i===selected&&!wide);el.setAttribute('aria-pressed',String(i===selected&&!wide))})
 const button=$('rail').children[selected]
 $('rail').scrollLeft=button.offsetLeft-$('rail').clientWidth/2+button.clientWidth/2
 $('intro').classList.remove('enter');void $('intro').offsetWidth;$('intro').classList.add('enter')
}
function togglePause(){paused=!paused;view?.pause(paused);message(paused?'Orbit paused':'Orbit resumed')}
function choose(i,manual=true){
 selected=(i+8)%8;wide=false;view?.choose(selected);describe()
 if(manual)eventLog('Select')
}
planets.forEach(([name,color],i)=>{
 const btn=document.createElement('button');btn.innerHTML='<i></i>'+name;btn.style.setProperty('--color',color)
 btn.onclick=()=>choose(i);$('rail').append(btn)
})
describe()
$('overview').onclick=()=>{wide=!wide;view?.overview(wide);describe();eventLog('Select')}
$('previous').onclick=()=>choose(selected-1);$('next').onclick=()=>choose(selected+1)
$('burst').onclick=()=>{view?.burst();message('Supernova');eventLog('Victory')}
$('reset').onclick=()=>{choose(5,false);paused=false;view?.pause(false);message('View reset');eventLog('Reset')}
$('explore').onclick=()=>{$('modal').close();choose(selected,false)}
$('close').onclick=()=>$('modal').close()
document.addEventListener('keydown',e=>{
 if($('modal').open||e.target.tagName==='SELECT')return
 if(e.key==='ArrowRight')choose(selected+1)
 if(e.key==='ArrowLeft')choose(selected-1)
 if(e.key==='+'||e.key==='=')view?.scale(1.12)
 if(e.key==='-')view?.scale(.9)
 if(e.code==='Space'){e.preventDefault();togglePause()}
 if(e.key==='Escape')$('reset').click()
})
const rows=(heads,data)=>'<table><thead><tr>'+heads.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+data.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
function dialog(title,body){$('modalTitle').textContent=title;$('content').innerHTML=body;$('modal').showModal()}
$('guide').onclick=()=>dialog('Gesture guide','<p>Show one hand to the camera. Keep the full hand visible and move deliberately. Release or relax after a command.</p>'+rows(['Gesture','Action'],[
 ['Open palm','Drag through the air to orbit the camera'],['Closed fist','Toggle animation pause once'],['OK sign','Touch thumb and forefinger in a ring to zoom in; release to repeat'],['Point','Move index finger horizontally and hold still to select a planet'],['Clockwise / counterclockwise circle','Trace a circle with your pointing finger to change planet'],['Horizontal movement','Point and sweep left or right to select the adjacent planet']])+'<p>Use mouse drag and scroll, arrow keys, + / −, Space to pause and Escape to reset. Zoom out with the mouse or − key. Camera images stay on this computer.</p>')
$('lab').onclick=async()=>{
 if(!models)return message('Models are loading')
 const recorded=Object.entries(models).filter(([k])=>k.startsWith('Recorded'))
 const metrics=recorded.map(([k,m])=>[k,pct(m.acc),pct(m.precision),pct(m.recall),pct(m.f1)])
 let body='<p>MediaPipe tracks 21 joints. A trained 1D CNN classifies normalized 2D landmarks and a trained LSTM classifies 16-frame fingertip trajectories. Both run in the browser.</p>'
 body+='<h3>Recorded data evaluation</h3><p>Source: kinivi/hand-gesture-recognition-mediapipe (Apache-2.0). Label-wise contiguous splits with 32-row gaps. Participant IDs unavailable; this is not a participant-independent or webcam accuracy estimate. CNN architecture was iterated after an exploratory test. Motion direction for horizontal Move is determined by displacement. Precision, recall and F1 are macro averages.</p>'+rows(['Model','Accuracy','Precision','Recall','F1'],metrics)+rows(['Model','Train','Validation','Test'],recorded.map(([k,m])=>[k,...m.counts]))
 for(const [name,m] of recorded){
  const labels=m.labels,max=Math.max(...m.curve,...m.validation.map(x=>x.loss))
  body+='<details><summary>'+name+' · '+m.weights.flat(2).length+' parameters</summary><p>Training batch loss and validation loss every 20 updates</p><svg viewBox="0 0 330 70" preserveAspectRatio="none"><polyline fill="none" stroke="#91f5dc" stroke-width="2" points="'+m.curve.map((v,i)=>i*330/Math.max(1,m.curve.length-1)+','+(66-v/max*60)).join(' ')+'"/><polyline fill="none" stroke="#bba7ff" stroke-width="2" points="'+m.validation.map((v,i)=>i*330/Math.max(1,m.validation.length-1)+','+(66-v.loss/max*60)).join(' ')+'"/></svg><p>Teal: training loss. Purple: validation loss.</p><p>Rows are true labels. Columns are predictions.</p>'+rows(['Actual',...labels],m.cm.map((r,i)=>[labels[i],...r]))+'</details>'
 }
 dialog('Model lab',body+'<h3>Local history</h3><div id="logs">Loading…</div>')
 
 try{
  const h=await (await fetch('/api/events')).json()
  $('logs').innerHTML=h.count?'<p>'+h.count+' actions · latest 30 shown · latency includes tracking</p>'+rows(['Time','Action','Model','Score','Latency'],h.recent.map(r=>[new Date(r.created).toLocaleTimeString(),r.gesture,r.model,r.model==='Manual'?'—':pct(r.confidence),r.model==='Manual'?'—':r.latency_ms.toFixed(1)+' ms'])):'No actions recorded yet.'
 }catch{if($('logs'))$('logs').textContent='Database unavailable'}
}
function resetTracking(){realMem=[];motionLatched=false;idleFrames=0;seekTime=0;mem=[];lastHand=null;prevGap=null;lastPose='';repeat=0;latched='';nextMove=0}
function showPose(label,prob,hint){
 $('gesture').textContent=label;$('confidence').textContent=prob?pct(prob):'—';$('bar').style.width=pct(prob)
 $('hint').textContent=hint
}
const clamp=x=>Math.max(-1,Math.min(1,x))
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,(a.z||0)-(b.z||0))
function vector(l){
 const x=[5,9,13,17].map(i=>{
  const len=dist(l[i],l[i+1])+dist(l[i+1],l[i+2])+dist(l[i+2],l[i+3])
  const straight=dist(l[i],l[i+3])/Math.max(.001,len)
  const reach=dist(l[0],l[i+3])/Math.max(.001,dist(l[0],l[i]))
  return clamp(Math.min((straight-.75)*4.2,(reach-1.24)*2.6))
 })
 const gap=dist(l[4],l[8])/Math.max(.001,dist(l[5],l[17]))
 x.push(clamp((gap-.39)*3.3));return x
}
function skeleton(hands){
 const ctx=$('joints').getContext('2d');ctx.clearRect(0,0,400,300)
 for(const l of hands){
  ctx.lineWidth=2;ctx.strokeStyle='#95ffe3';ctx.fillStyle='#fff'
  for(const path of [[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[17,0]]){
   ctx.beginPath();path.forEach(i=>ctx.lineTo(l[i].x*400,l[i].y*300));ctx.stroke()
  }
  for(const p of l){ctx.beginPath();ctx.arc(p.x*400,p.y*300,3,0,Math.PI*2);ctx.fill()}
 }
}
function track(hands,t,start){
 skeleton(hands)
 if(hands.length!==1){resetTracking();showPose('Ready',0,'Raise one hand inside the frame');return}
 const l=hands[0],ratio=$('feed').videoWidth/Math.max(1,$('feed').videoHeight)
 const x=normPose(l.flatMap(p=>[(1-p.x)*ratio,p.y]))
 const p=poseCNN(models['Recorded CNN'].weights,x),a=argmax(p)
 const name=p[a]>.80?realPoses[a]:'Uncertain'
 const cx=1-l[9].x,cy=l[9].y
 const old=lastHand
 lastHand=[cx,cy]
 if(lastPose===name)repeat++;else{lastPose=name;repeat=1;seekTime=t}
 if(name==='Point'){
  realMem.push([1-l[8].x,l[8].y]);if(realMem.length>16)realMem.shift()
  if(realMem.length===16){
   const m=sequence(models['Recorded LSTM'].weights,normMotion(realMem.flat())),i=argmax(m)
   const pts=realMem,dx=pts.at(-1)[0]-pts[0][0],dy=pts.at(-1)[1]-pts[0][1]
   const span=Math.max(...pts.map(r=>r[0]))-Math.min(...pts.map(r=>r[0]))
   const vy=Math.max(...pts.map(r=>r[1]))-Math.min(...pts.map(r=>r[1]))
   const actual=span>.055||vy>.055
   if(!actual){idleFrames++;if(idleFrames>=5)motionLatched=false}
   else idleFrames=0
   if(!motionLatched&&t>nextMove&&m[i]>.82&&actual){
    let gesture=null,dir=0
    if(i===1&&vy>.055&&span>.055){dir=1;gesture='Clockwise'}
    if(i===2&&vy>.055&&span>.055){dir=-1;gesture='Counterclockwise'}
    if(i===3&&Math.abs(dx)>.12&&Math.abs(dx)>1.7*Math.abs(dy)){dir=Math.sign(dx);gesture=dir>0?'Move right':'Move left'}
    if(gesture){choose(selected+dir,false);motionLatched=true;nextMove=t+1000;showPose(gesture,m[i],'Recorded LSTM');eventLog(gesture,'Recorded LSTM',m[i],performance.now()-start);return}
   }
   if(actual){seekTime=t;showPose(realMoves[i],m[i],'Recorded LSTM · Move the finger');return}
  }
 }else {realMem=[];motionLatched=false;idleFrames=0}
 showPose(name,p[a],'Recorded CNN · '+(performance.now()-start).toFixed(1)+' ms')
 if(repeat<3)return
 if(name==='Uncertain'){latched='';return}
 if(name==='Open palm'){
  if(old){const dx=cx-old[0],dy=cy-old[1];if(Math.abs(dx)+Math.abs(dy)>.006)view.orbit(dx*3,dy*2)}
  if(latched!==name){view.expand(1.25);eventLog(name,'Recorded CNN',p[a],performance.now()-start)}
  latched=name;return
 }
 const targetIndex=Math.min(7,Math.max(0,Math.floor((1-l[8].x)*8)))
 const key=name==='Point'?name+targetIndex:name
 if(name==='Point'){
  if(realMem.length<16||t-seekTime<500||t<nextMove||motionLatched)return
  if(latched===key)return
  choose(targetIndex,false)
 }else{
  if(latched===key)return
  if(name==='Fist')togglePause()
  if(name==='OK')view.scale(1.18)
 }
 latched=key
 eventLog(name,'Recorded CNN',p[a],performance.now()-start)
}
function frame(t){
 if(!running)return
 try{
  const v=$('feed')
  if(v.readyState>=2&&v.currentTime!==prevVideo&&t-lastTick>=63){
   if(t-lastTick>300)resetTracking()
   prevVideo=v.currentTime;lastTick=t;const start=performance.now()
   const detected=tracker.detectForVideo(v,start).landmarks
   if(++testedFrames===5)checkState('camCheck','Camera · Live '+v.videoWidth+' × '+v.videoHeight,true)
   if(!foundHand&&detected.some(h=>h.length===21)){foundHand=true;checkState('handCheck','Tracking · 21 hand landmarks detected',true)}
   if(view&&models&&!$('modal').open&&$('checks').hidden)track(detected,t,start)
   else {skeleton(detected);resetTracking()}
  }
  frameId=requestAnimationFrame(frame)
 }catch(e){console.error(e);stop();message('Tracking interrupted. Restart the camera.',5000)}
}
function stop(){
 cameraAttempt++;busy=false;$('cam').disabled=false;running=false;cancelAnimationFrame(frameId);
 $('testCam').textContent='Test webcam';checkState('camCheck','Camera · Off');checkState('handCheck','Tracking · Waiting')
 stream?.getTracks().forEach(t=>t.stop());stream=null
 $('feed').srcObject=null;$('empty').style.display='grid';$('live').textContent='OFF'
 $('cameraLabel').textContent='Enable camera';$('cam').classList.remove('on');resetTracking();skeleton([])
 showPose('Manual mode',0,'Drag to rotate · Scroll to zoom')
}
async function loadTracker(){
 if(tracker)return tracker
 if(!trackerPromise)trackerPromise=(async()=>{
  const {FilesetResolver,HandLandmarker}=await import('/vision_bundle.mjs')
  const wasm=await FilesetResolver.forVisionTasks(location.origin+'/wasm')
  tracker=await HandLandmarker.createFromOptions(wasm,{baseOptions:{modelAssetPath:'/hand_landmarker.task',delegate:'CPU'},runningMode:'VIDEO',numHands:2,minTrackingConfidence:.55,minHandDetectionConfidence:.55})
  return tracker
 })().catch(e=>{trackerPromise=null;throw e})
 return trackerPromise
}
async function startCamera(){
 if(running){stop();return}
 if(busy)return
 const attempt=++cameraAttempt
 testedFrames=0;foundHand=false;busy=true;$('cam').disabled=true
 checkState('camCheck','Camera · Waiting for permission');checkState('handCheck','Tracking · Waiting')
 $('cameraLabel').textContent='Allow camera';message('Allow camera access in Brave to continue.',0)
 try{
  if(!navigator.mediaDevices?.getUserMedia)throw new Error('Camera access requires localhost or HTTPS')
  const acquired=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:640},height:{ideal:480},facingMode:'user'},audio:false})
  if(attempt!==cameraAttempt){acquired.getTracks().forEach(t=>t.stop());return}
  stream=acquired
  $('feed').srcObject=stream;await $('feed').play()
  if(attempt!==cameraAttempt)return
  stream.getVideoTracks()[0].onended=()=>{if(attempt===cameraAttempt)stop()}
  running=true;busy=false;$('cam').disabled=false
  $('testCam').textContent='Stop camera';$('empty').style.display='none';$('live').textContent='LIVE';$('cam').classList.add('on')
  $('cameraLabel').textContent='Stop camera'
  checkState('camCheck','Camera · Live '+$('feed').videoWidth+' × '+$('feed').videoHeight,true)
  checkState('handCheck','Tracking · Loading engine…')
  message('Camera connected. Loading hand tracking…',0)
  try{
   await loadTracker()
   if(attempt!==cameraAttempt||!running)return
   checkState('handCheck','Tracking · Ready (show your hand)',true)
   message('Show your hand to begin');prevVideo=-1;lastTick=0;frameId=requestAnimationFrame(frame)
  }catch(e){
   if(attempt!==cameraAttempt)return
   console.error(e);checkState('handCheck','Tracking · Download failed',false)
   message('Camera works. Tracking files could not load. Check your internet, then stop and restart the camera.',0)
  }
 }catch(e){
  if(attempt!==cameraAttempt)return
  console.error(e);stop()
  const reason=e.name==='NotAllowedError'?'Permission denied. In Brave, use the address-bar camera/site icon and allow camera for this localhost site.':e.name==='NotReadableError'?'Camera is in use or blocked by Windows. Close other camera apps and retry.':e.name==='NotFoundError'?'No webcam detected. Check the camera connection.':e.message||e.name
  checkState('camCheck','Camera · '+e.name,false);checkState('handCheck','Tracking · No camera stream',false);message(reason,0)
 }finally{if(attempt===cameraAttempt){busy=false;$('cam').disabled=false}}
}
$('cam').onclick=startCamera
addEventListener('pagehide',stop)
document.addEventListener('visibilitychange',()=>{if(document.hidden&&running)stop()})
function checkState(id,value,ok){
 const el=$(id);el.textContent=value;el.dataset.ok=ok==null?'':ok?'yes':'no'
}
function modelTest(){
 const r=models['Recorded CNN'],s=models['Recorded LSTM']
 const p=poseCNN(r.weights,arr(42)),q=sequence(s.weights,arr(16,()=>[0,0]))
 const good=[p,q].every(x=>x.length===4&&x.every(Number.isFinite)&&Math.abs(x.reduce((a,b)=>a+b,0)-1)<1e-5)&&r.counts[2]>0&&s.counts[2]>0
 checkState('modelCheck',good?'Models · CNN and LSTM inference passed':'Models · Check failed',good)
}async function dbTest(){
 try{
  const r=await fetch('/api/events')
  if(!r.ok||!Number.isInteger((await r.json()).count))throw Error()
  checkState('dbCheck','SQLite · Read and startup write passed',true)
 }catch{checkState('dbCheck','SQLite · Could not read history',false)}
}
function verifyFrame(){
 const ok=$('scene').dataset.drawn==='yes'
 checkState('renderCheck',ok?'WebGL · 3D frame rendered':'WebGL · No frame confirmed',ok)
}
$('hideChecks').onclick=()=>$('checks').hidden=true
$('recheck').onclick=()=>{$('checks').hidden=false;dbTest();verifyFrame();if(models)modelTest()}
$('testCam').onclick=()=>{if(!busy)$('cam').click()}
const startupParams=new URLSearchParams(location.search)
if(startupParams.has('check'))$('checks').hidden=false
dbTest()

async function boot(){
 try{
  models=await(await fetch('/trained.json')).json();modelTest()
  const {universe}=await import('/view.js')
  view=universe($('scene'),planets,choose);view.choose(selected);view.overview(wide);setTimeout(verifyFrame,750);if(!busy&&!running)message('Drag to rotate · Scroll to zoom')
 }catch(e){console.error(e);checkState('renderCheck','3D · Startup failed',false);message('Scene unavailable. Check WebGL and your internet connection, then reload.',0)}
}
if(startupParams.get('camera')==='1')startCamera()
boot()
