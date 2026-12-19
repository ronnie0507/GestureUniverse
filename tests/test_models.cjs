const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const root=path.resolve(__dirname,'..'),read=n=>fs.readFileSync(path.join(root,n),'utf8')
const models=JSON.parse(read('trained.json'))
const neural=read('neural.js')
const neuralCheck=new Function('models',neural+`
const checks={}
for(const name of ['Recorded CNN','Recorded LSTM']){
 const m=models[name]
 const p=name==='Recorded CNN'?poseCNN(m.weights,arr(42)):sequence(m.weights,arr(16,()=>[0,0]))
 if(p.length!==4||p.some(v=>!Number.isFinite(v))||Math.abs(p.reduce((a,b)=>a+b,0)-1)>1e-8)throw Error('Bad probabilities: '+name)
 const total=m.cm.flat().reduce((a,b)=>a+b,0),correct=m.cm.reduce((a,r,i)=>a+r[i],0)
 if(total!==m.counts[2]||Math.abs(correct/total-m.acc)>1e-9)throw Error('Bad metrics: '+name)
 checks[name]=true
}
return checks
`)
assert.deepEqual(neuralCheck(models),{'Recorded CNN':true,'Recorded LSTM':true})
const fake="const location={search:\"\"},doc={},actions=[],events=[]\nconst fake=()=>({textContent:'',dataset:{},style:{setProperty(){}},children:[],setAttribute(){},append(a){this.children.push(a)},classList:{remove(){},add(){},toggle(){}},getContext(){return new Proxy({},{get:()=>()=>{}})}})\nconst document={getElementById:id=>doc[id]??=fake(),createElement:fake,addEventListener(){}},addEventListener=()=>{},performance={now:()=>0},fetch=(url,opt)=>{if(opt)events.push(JSON.parse(opt.body));return Promise.resolve({ok:true,json:()=>Promise.resolve({count:0,recent:[]})})}\nconst setTimeout=()=>0,clearTimeout=()=>{}\n"
const tests="models=arguments[0]\nview=new Proxy({},{get:(_,k)=>(a)=>actions.push([k,a])})\nmodelTest();if($('modelCheck').dataset.ok!=='yes')throw Error('Model self check')\nfor(let i=0;i<8;i++){$('rail').children[i].onclick();if($('title').textContent!==planets[i][0])throw Error('Planet selection')}\n$('next').onclick();if($('title').textContent!=='Mercury')throw Error('Next wrap')\n$('previous').onclick();if($('title').textContent!=='Neptune')throw Error('Previous wrap')\n$('overview').onclick();if($('title').textContent!=='Sol')throw Error('Overview')\n$('reset').onclick();if($('title').textContent!=='Saturn')throw Error('Reset')\n$('burst').onclick();if(actions.at(-1)[0]!=='burst')throw Error('Burst')\nconst count=events.length;track([],100,0);if(events.length!==count)throw Error('No hand event')\nreturn ['Model self-check','8 selections','Next/previous wrap','Overview','Reset','Burst','No-hand suppression']"
const tested=new Function(fake+neural+'\n'+read('app.js').replace(/boot\(\)\s*$/,'')+'\n'+tests)(models)
console.log('PASS',tested.join(', '))
async function recorded(){
 const crypto=require('node:crypto')
 const paths=['model/keypoint_classifier/keypoint.csv','model/point_history_classifier/point_history.csv']
 const blobs=['e8a70f80d552752ee6c5f888da1aec225063322e','c304cdda4d1cdc1aed057f4b38f0acb8e54750ca']
 const evaluate=new Function('name','csv','m',neural+`
const cnn=name==='Recorded CNN'
const test=splitRecorded(csv,cnn?42:32)[2]
return scoreRecorded(cnn?poseCNN:sequence,m.weights,test)
`)
 for(let i=0;i<2;i++){
  const res=await fetch('https://raw.githubusercontent.com/kinivi/hand-gesture-recognition-mediapipe/main/'+paths[i])
  if(!res.ok)throw Error('Dataset HTTP '+res.status)
  const bytes=Buffer.from(await res.arrayBuffer()),hash=crypto.createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')
  assert.equal(hash,blobs[i])
  const name=i?'Recorded LSTM':'Recorded CNN',score=evaluate(name,bytes.toString('utf8'),models[name])
  assert.deepEqual(score.cm,models[name].cm)
  console.log('PASS recorded checkpoint',name,score.acc,score.f1)
 }
}
if(process.argv.includes('--recorded'))recorded().catch(e=>{console.error(e);process.exitCode=1})
