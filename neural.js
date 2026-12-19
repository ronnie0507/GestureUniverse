// Orbit neural networks. Row-major dense layers include a final bias column.
const arr=(n,f=()=>0)=>Array.from({length:n},(_,i)=>f(i));
let seed=1927;
function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
function layer(n,m){return arr(m,()=>arr(n+1,()=> (rand()-.5)*Math.sqrt(6/n)))}
function affine(w,x){
 return w.map(row=>{let s=row[x.length];for(let j=0;j<x.length;j++)s+=row[j]*x[j];return s})
}
function backward(w,x,d,g){
 const dx=arr(x.length)
 for(let i=0;i<w.length;i++){
  for(let j=0;j<x.length;j++){dx[j]+=w[i][j]*d[i];g[i][j]+=x[j]*d[i]}
  g[i][x.length]+=d[i]
 }
 return dx
}
function softmax(y){
 const m=Math.max(...y),e=y.map(a=>Math.exp(a-m)),s=e.reduce((a,b)=>a+b)
 return e.map(a=>a/s)
}
const argmax=p=>p.indexOf(Math.max(...p))
function sequence(w,x,y,g){
 const hybrid=w.length===3, n=w[0].length/4, tape=[]
 let h=arr(n),c=arr(n)
 for(let t=0;t<x.length;t++){
  let pair=(x[t-1]||x[t]).concat(x[t])
  let u=hybrid?affine(w[2],pair).map(Math.tanh):x[t]
  let z=u.concat(h)
  let a=affine(w[0],z).map((s,j)=>j<3*n?1/(1+Math.exp(-s)):Math.tanh(s))
  let prev=c
  c=arr(n,j=>a[j]*a[3*n+j]+a[n+j]*prev[j])
  h=arr(n,j=>a[2*n+j]*Math.tanh(c[j]))
  tape.push({z,a,c,prev,pair,u})
 }
 const p=softmax(affine(w[1],h))
 if(g){
  let dh=backward(w[1],h,p.map((a,i)=>a-Number(i===y)),g[1]),dc=arr(n)
  for(let t=tape.length-1;t>=0;t--){
   const {z,a,c,prev,pair,u}=tape[t],da=arr(4*n)
   for(let j=0;j<n;j++){
    const i=a[j],f=a[n+j],o=a[2*n+j],v=a[3*n+j],q=Math.tanh(c[j])
    const d=dc[j]+dh[j]*o*(1-q*q)
    da[j]=d*v*i*(1-i);da[n+j]=d*prev[j]*f*(1-f)
    da[2*n+j]=dh[j]*q*o*(1-o);da[3*n+j]=d*i*(1-v*v);dc[j]=d*f
   }
   const dz=backward(w[0],z,da,g[0])
   dh=dz.slice(-n)
   if(hybrid)backward(w[2],pair,u.map((a,j)=>dz[j]*(1-a*a)),g[2])
  }
 }
 return p
}
// Real recorded hand-landmark training. Requires neural.js for shared math.
const realPoses=['Open palm','Fist','Point','OK'];
const realMoves=['Still','Clockwise','Counterclockwise','Move'];
function poseCNN(w,x,y,g){
 const patches=arr(19,i=>x.slice(2*i,2*i+6))
 const h=patches.map(p=>affine(w[0],p).map(Math.tanh))
 const u=h.flat(),b=affine(w[1],u).map(Math.tanh)
 const p=softmax(affine(w[2],b))
 if(g){
  const db=backward(w[2],b,p.map((a,i)=>a-Number(i===y)),g[2])
  const dh=backward(w[1],u,db.map((a,i)=>a*(1-b[i]**2)),g[1])
  for(let i=0;i<19;i++)backward(w[0],patches[i],h[i].map((a,j)=>dh[i*h[i].length+j]*(1-a*a)),g[0])
 }
 return p
}
const normPose=x=>{
 const z=x.map((v,i)=>v-x[i%2]),theta=Math.atan2(z[19],z[18])+Math.PI/2
 const c=Math.cos(theta),s=Math.sin(theta),a=arr(42)
 for(let i=0;i<42;i+=2){a[i]=z[i]*c+z[i+1]*s;a[i+1]=-z[i]*s+z[i+1]*c}
 const chirality=a[10]-a[34]>=0?1:-1
 const scale=Math.max(.0001,...a.map(Math.abs))
 return a.map((v,i)=>v/scale*(i%2?1:chirality))
}
function normMotion(x){
 const z=x.map((v,i)=>v-x[i%2])
 const max=Math.max(.05,...z.map(Math.abs))
 return arr(16,i=>[z[i*2]/max,z[i*2+1]/max])
}
function splitRecorded(csv,width){
 const seen=new Set()
 const classes=arr(4,()=>[])
 for(let line of csv.trim().split(/\r?\n/)){
  const a=line.split(',').map(Number)
  if(a.length!==width+1||!Number.isInteger(a[0])||a[0]<0||a[0]>3||a.some(x=>!Number.isFinite(x)))continue
  const key=a.join(',')
  if(seen.has(key))continue
  seen.add(key);classes[a[0]].push(a.slice(1))
 }
 const groups=[[],[],[]],gap=32
 for(let y=0;y<4;y++){
  const rows=classes[y],a=Math.floor(rows.length*.7),b=Math.floor(rows.length*.85)
  const chunks=[rows.slice(0,a-gap),rows.slice(a,b-gap),rows.slice(b)]
  for(let i=0;i<3;i++)for(let x of chunks[i])groups[i].push([width===42?normPose(x):normMotion(x),y])
 }
 return groups
}
function scoreRecorded(fn,w,data){
 const cm=arr(4,()=>arr(4))
 let loss=0
 for(let [x,y] of data){const p=fn(w,x);cm[y][argmax(p)]++;loss-=Math.log(Math.max(1e-10,p[y]))}
 const sum=x=>x.reduce((a,b)=>a+b,0)
 const avg=f=>sum(cm.map((r,i)=>f(r[i],sum(r),sum(cm.map(a=>a[i])))))/4
 return {cm,loss:loss/data.length,acc:sum(cm.map((r,i)=>r[i]))/data.length,
  precision:avg((d,r,c)=>d/Math.max(1,c)),recall:avg((d,r)=>d/Math.max(1,r)),f1:avg((d,r,c)=>2*d/Math.max(1,r+c))}
}
function fitRecorded(name,csv){
 seed=59371
 const cnn=name==='Recorded CNN',fn=cnn?poseCNN:sequence
 const [train,val,test]=splitRecorded(csv,cnn?42:32)
 const by=arr(4,i=>train.filter(r=>r[1]===i))
 const w=cnn?[layer(6,8),layer(152,20),layer(20,4)]:[layer(14,48),layer(12,4)]
 const blank=()=>w.map(m=>m.map(r=>r.map(()=>0)))
 let v=blank(),s=blank(),curve=[],validation=[],best=Infinity,bestW
 for(let k=1;k<=(cnn?700:500);k++){
  let g=blank(),loss=0
  for(let l=0;l<20;l++){
   const y=l%4
   let [x]=by[y][Math.floor(rand()*by[y].length)]
   if(cnn){const mirror=rand()<.5?-1:1;x=x.map((v,i)=>(i%2?v:v*mirror)+(rand()-.5)*.035);x=normPose(x)}
   const p=fn(w,x,y,g)
   loss-=Math.log(Math.max(1e-10,p[y]))
  }
  for(let a=0;a<w.length;a++)for(let b=0;b<w[a].length;b++)for(let c=0;c<w[a][b].length;c++){
   let d=Math.max(-3,Math.min(3,g[a][b][c]/20))
   let m=v[a][b][c]=.9*v[a][b][c]+.1*d,r=s[a][b][c]=.999*s[a][b][c]+.001*d*d
   w[a][b][c]-=.007*m/(1-.9**k)/(Math.sqrt(r/(1-.999**k))+1e-8)
  }
  if(k%20===0){
   const m=scoreRecorded(fn,w,val);curve.push(loss/20);validation.push(m)
   if(m.loss<best){best=m.loss;bestW=JSON.parse(JSON.stringify(w))}
  }
 }
 const weights=bestW.map(m=>m.map(r=>r.map(a=>+a.toFixed(6))))
 return {weights,curve,validation,...scoreRecorded(fn,weights,test),counts:[train.length,val.length,test.length],
 labels:cnn?realPoses:realMoves,source:'kinivi/hand-gesture-recognition-mediapipe',split:'Ordered label-wise split, exact duplicates removed, 32-row gaps; participant IDs unavailable'}
}

if(typeof module!=='undefined'&&typeof require!=='undefined'&&require.main===module){
 const fs=require('node:fs'),crypto=require('node:crypto')
 const urls=['model/keypoint_classifier/keypoint.csv','model/point_history_classifier/point_history.csv']
 const blobs=['e8a70f80d552752ee6c5f888da1aec225063322e','c304cdda4d1cdc1aed057f4b38f0acb8e54750ca']
 ;(async()=>{
   const result={}
   for(let i=0;i<2;i++){
     const res=await fetch('https://raw.githubusercontent.com/kinivi/hand-gesture-recognition-mediapipe/main/'+urls[i])
     if(!res.ok)throw Error('Dataset download failed '+res.status)
     const bytes=Buffer.from(await res.arrayBuffer())
     const hash=crypto.createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')
     if(hash!==blobs[i])throw Error('Dataset version changed; expected blob SHA '+blobs[i])
     const name=i===0?'Recorded CNN':'Recorded LSTM'
     result[name]=fitRecorded(name,bytes.toString('utf8'))
     console.log(name,result[name].acc,result[name].f1,result[name].counts)
   }
   fs.writeFileSync('trained.reproduced.json',JSON.stringify(result))
 })().catch(e=>{console.error(e);process.exitCode=1})
}
