import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {performance} from 'node:perf_hooks';
const src=fs.readFileSync('web/video-trials.js','utf8'),html=fs.readFileSync('web/index.html','utf8');
const cv=vm.runInNewContext(src.slice(0,src.indexOf('(()=>{'))+';({ballTemplate,trackGuidedBall,shotGuide,tracePrediction,traceTimes,shouldTraceBackward,sameDecodedFrame})');
// Controlled, textured synthetic pitch: a small moving ball, static white lines,
// round distractor, exposure changes, shrinking ball, rapid travel and occlusions.
function frame(w,h,p,{radius=4,phase=0,hidden=false,cam=0,dark=false,decoys=true}={}){
 const data=new Uint8ClampedArray(w*h*4),rgb=dark?[32,38,28]:[40,105,56],white=dark?[155,154,144]:[233,222,206];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=(y*w+x)*4,v=((x+cam)*19+y*31)%17-8;
  for(let c=0;c<3;c++)data[i+c]=rgb[c]+v;data[i+3]=255;
  if(decoys&&((Math.abs(x-(w*.70-cam))<=1&&y>h*.12)||(Math.abs(y-Math.round(h*.75))<=1)||Math.hypot(x-w*.54+cam,y-h*.36)<radius+1)){
   for(let c=0;c<3;c++)data[i+c]=white[c]-4;
  }
  if(!hidden&&Math.hypot(x-p.x,y-p.y)<=radius){
   for(let c=0;c<3;c++)data[i+c]=white[c]+((x+y+phase)%5-2)*5;
  }
 }
 return {width:w,height:h,data};
}
const cases=[
 {name:'small-fast',w:640,h:360,rad:2,curve:25,n:16},
 {name:'fast arc',w:640,h:360,rad:5,curve:65,n:13},
 {name:'shrinking',w:640,h:360,rad:7,endRad:2,curve:50,n:16},
 {name:'occlusion',w:640,h:360,rad:4,curve:25,n:16,lost:[5,6,7]},
 {name:'dim pan',w:640,h:360,rad:4,curve:-25,n:16,pan:true,dark:true},
 {name:'very fast',w:1280,h:720,rad:4,curve:60,n:10},
 {name:'pan occlusion',w:640,h:360,rad:4,curve:-25,n:16,pan:true,dark:true,lost:[5,6,7,8]},
 {name:'tiny',w:640,h:360,rad:1.5,curve:40,n:16}
];
let visible=0,tracked=0,lost=0,maxError=0;
for(const scenario of cases){
 const {w,h,rad,endRad=rad,curve,n}=scenario;
 const points=Array.from({length:n+1},(_,i)=>({x:Math.round(w*.12+w*.71*i/n),y:Math.round(h*.72-h*.43*i/n-curve*Math.sin(Math.PI*i/n)),t:i/30}));
 const frames=points.map((p,i)=>frame(w,h,p,{radius:rad+(endRad-rad)*i/n,phase:i,cam:scenario.pan?i*2:0,hidden:scenario.lost?.includes(i),dark:scenario.dark}));
 const a={...points[0],template:cv.ballTemplate(frames[0],points[0])},b={...points[n],template:cv.ballTemplate(frames[n],points[n])};
 let last=a,older=null,oldGuide=a,errors=[];
 for(let i=1;i<n;i++){
  const p=points[i],g=cv.shotGuide(a,b,p.t),prediction=cv.tracePrediction(g,last,older,p.t);
  const hit=cv.trackGuidedBall(frames[i],frames[i-1],g,prediction,[a.template,b.template],Math.hypot(g.x-oldGuide.x,g.y-oldGuide.y));oldGuide=g;
  const accepted=hit&&hit.confidence>=.12;
  if(scenario.lost?.includes(i)){lost++;assert(!accepted,scenario.name+' fabricated a hidden ball at '+i);continue}
  visible++;
  if(accepted){const err=Math.hypot(hit.x-p.x,hit.y-p.y);errors.push(err);maxError=Math.max(maxError,err);tracked++;older=last;last={...hit,t:p.t}}
 }
 assert(errors.length>=.90*(n-1-(scenario.lost?.length||0)),scenario.name+' too many missing detections');
 assert(Math.max(...errors)<=3,scenario.name+' bad ball estimate');
 console.log('Ball fixture:',scenario.name,errors.length+'/'+(n-1-(scenario.lost?.length||0)),'max error',Math.max(...errors).toFixed(2),'px');
}
// Behind-the-kicker perspective: a pale moving boot/trouser leg alongside a
// rapidly shrinking ball. Trace back from the clear endpoint rather than the
// crowded strike frame. All pixel locations are generated; no private footage.
{
 const w=540,h=960,n=14,r0=30,r1=9,points=Array.from({length:n+1},(_,i)=>{
  const u=i/n,f=u/(r1/r0+(1-r1/r0)*u);
  return {x:Math.round(220+120*f),y:Math.round(670-280*f-20*Math.sin(Math.PI*u)),t:i/30,r:r0*(1-f)+r1*f};
 });
 const frames=points.map((p,i)=>{
  const f=frame(w,h,p,{radius:p.r,phase:i,decoys:false}),legX=Math.round(196+26*Math.sin(Math.PI*i/n)),legY=Math.round(660-120*Math.sin(Math.PI*i/n));
  for(let y=legY-65;y<legY+34;y++)for(let x=legX-26;x<legX+35;x++){
   if(x<0||x>=w||y<0||y>=h||Math.hypot(x-p.x,y-p.y)<=p.r)continue;
   if((Math.abs(x-legX)<19&&y<legY+18)||Math.hypot((x-legX-10)/24,(y-legY-19)/13)<1){
    const k=(y*w+x)*4;f.data[k]=234;f.data[k+1]=224;f.data[k+2]=212;
   }
  }
  return f;
 });
 const a={...points[0],template:cv.ballTemplate(frames[0],points[0])},b={...points[n],template:cv.ballTemplate(frames[n],points[n])};
 assert(cv.shouldTraceBackward(a,b),'Receding ball should trace from the clear endpoint');
 let last={...b,t:-b.t},older=null,oldGuide=b,accepted=0,max=0;
 for(let i=n-1;i>0;i--){
  const p=points[i],g=cv.shotGuide(b,a,p.t),pred=cv.tracePrediction(g,last,older,-p.t);
  const hit=cv.trackGuidedBall(frames[i],frames[i+1],g,pred,[b.template,a.template],Math.hypot(g.x-oldGuide.x,g.y-oldGuide.y));oldGuide=g;
  if(hit&&hit.confidence>=.12){const error=Math.hypot(hit.x-p.x,hit.y-p.y);assert(error<Math.max(5,p.r*.55),'Followed leg instead of ball: '+error);max=Math.max(max,error);accepted++;older=last;last={...hit,t:-p.t}}
 }
 assert(accepted>=(n-1)*.85,'Receding ball lost too many times');console.log('PASS: backward tracking with moving leg distractor, '+accepted+'/'+(n-1)+' detected; max '+max.toFixed(2)+' px.');
}
// High-contrast ball seam and moving shade change the ball's luminance but
// not its circular outline or normalized color. The larger ball must stay
// centered as it shrinks against a textured background.
{
 const w=400,h=640,n=12,r0=44,r1=12,points=Array.from({length:n+1},(_,i)=>{
  const u=i/n,f=u/(r1/r0+(1-r1/r0)*u);
  return {x:Math.round(108+135*f),y:Math.round(470-305*f),t:i/30,r:r0*(1-f)+r1*f};
 });
 const frames=points.map((p,i)=>{
  const f=frame(w,h,p,{radius:p.r,hidden:true,phase:i,decoys:false});
  for(let y=Math.max(0,p.y-Math.ceil(p.r));y<=Math.min(h-1,p.y+p.r);y++)for(let x=Math.max(0,p.x-Math.ceil(p.r));x<=Math.min(w-1,p.x+p.r);x++){
   const dx=(x-p.x)/p.r,dy=(y-p.y)/p.r;if(dx*dx+dy*dy>1)continue;
   const shade=(dx<.20*Math.cos(i)? .48:1)*(1-i*.025),seam=Math.abs(dx+.38*Math.sin(i+dy*2))<.045||Math.abs(dy-.33*dx)<.035;
   const k=(y*w+x)*4;if(seam){f.data[k]=35;f.data[k+1]=28;f.data[k+2]=25}else{f.data[k]=235*shade;f.data[k+1]=173*shade;f.data[k+2]=141*shade;}
  }
  return f;
 });
 const a={...points[0],template:cv.ballTemplate(frames[0],points[0])},b={...points[n],template:cv.ballTemplate(frames[n],points[n])};
 assert(cv.shouldTraceBackward(a,b));let last={...b,t:-b.t},older=null,oldGuide=b,accepted=0,max=0;
 for(let i=n-1;i>0;i--){
  const p=points[i],g=cv.shotGuide(b,a,p.t),pred=cv.tracePrediction(g,last,older,-p.t);
  const hit=cv.trackGuidedBall(frames[i],frames[i+1],g,pred,[b.template,a.template],Math.hypot(g.x-oldGuide.x,g.y-oldGuide.y));oldGuide=g;
  if(hit&&hit.confidence>=.12){const error=Math.hypot(hit.x-p.x,hit.y-p.y);assert(error<Math.max(5,p.r*.55),'Ball outline drifted: '+error);max=Math.max(max,error);accepted++;older=last;last={...hit,t:-p.t}}
 }
 // A newly exposed white round distractor is not the shadowed colored ball.
 const i=5,p=points[i],lastPoint=points[i+1],priorPoint=points[i+2],g=cv.shotGuide(b,a,p.t),pred=cv.tracePrediction(g,{...lastPoint,t:-lastPoint.t},{...priorPoint,t:-priorPoint.t},-p.t);
 const hidden=frame(w,h,p,{radius:p.r,hidden:true,phase:i,decoys:true}),miss=cv.trackGuidedBall(hidden,frames[i+1],g,pred,[b.template,a.template],Math.hypot(g.x-lastPoint.x,g.y-lastPoint.y));
 assert(!miss||miss.confidence<.12,'Hidden large ball should not return confident detection');
 assert(accepted>=(n-1)*.85);console.log('PASS: shaded ball and round distractor rejection, '+accepted+'/'+(n-1)+' centered detections; max '+max.toFixed(2)+' px.');
}
// Duplicate decoded images at adjacent seek timestamps carry no new
// evidence. A tiny change of even one pixel must still count as new evidence.
const decoded=frame(320,180,{x:30,y:40},{radius:2});
const copy={...decoded,data:new Uint8ClampedArray(decoded.data)};
assert(cv.sameDecodedFrame(decoded,copy));
copy.data[copy.data.length-4]^=1;
assert(!cv.sameDecodedFrame(decoded,copy));
assert(!cv.sameDecodedFrame(decoded,{...decoded,width:160}));
console.log('PASS: duplicate decoded frame detection and changed-pixel preservation.');
assert.equal(cv.traceTimes({t:0},{t:5}).length,149);
assert(cv.traceTimes({t:0},{t:.8}).length>15);
console.log('PASS: '+tracked+'/'+visible+' visible samples, '+lost+' hidden samples rejected, max '+maxError.toFixed(2)+'px in controlled scenes.');

// Execute the actual editor with a simulated DOM and video decoder.
// Test the entire user journey, not just static markup.
const ids=new Set(Array.from(html.matchAll(/\bid="([^"]+)"/g),m=>m[1]));
const elements=new Map(),makeEl=id=>{
 const listeners=new Map(),classes=new Set(),e={id,hidden:true,disabled:false,value:'',checked:false,textContent:'',open:false,style:{setProperty(){}},dataset:{},
 classList:{toggle:(k,b)=>b?classes.add(k):classes.delete(k),remove:k=>classes.delete(k)},
 setAttribute(){},removeAttribute(){},contains(){return false},scrollIntoView(){},focus(){},replaceChildren(){},
 addEventListener(k,f){if(!listeners.has(k))listeners.set(k,new Set());listeners.get(k).add(f)},
 removeEventListener(k,f){listeners.get(k)?.delete(f)},
 async emit(k,args={}){for(const f of [...(listeners.get(k)||[])])await f({preventDefault(){},...args})},
 querySelectorAll(){return []},getBoundingClientRect(){return {left:0,top:0,width:320,height:180}}
 };return e
};
const $=id=>{assert(ids.has(id),'Unknown DOM id '+id);if(!elements.has(id))elements.set(id,makeEl(id));return elements.get(id)};
const steps=['kick','finish','review'].map(step=>{const item=makeEl(step);item.dataset.clipStep=step;return item});$('clipSteps').querySelectorAll=()=>steps;
$('studyPage').hidden=false;$('age').value='22';$('videoType').value='free-kick';
const clip=$('trialVideo');clip.paused=true;clip.duration=.4;clip.videoWidth=320;clip.videoHeight=180;clip.readyState=2;clip.seeking=false;
let time=0;
Object.defineProperty(clip,'currentTime',{get:()=>time,set:v=>{time=v;clip.seeking=true;queueMicrotask(()=>{clip.seeking=false;void clip.emit('seeked')})}});
clip.pause=()=>{clip.paused=true;void clip.emit('pause')};clip.play=async()=>{clip.paused=false};clip.load=()=>{};
const point=t=>({x:Math.round(35+230*t/.4),y:Math.round(125-65*t/.4)});
const ctx={drawImage(){},save(){},restore(){},scale(){},translate(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},strokeRect(){},arc(){},getImageData(){return frame(320,180,point(time),{radius:4,decoys:false})}};
$('trackCanvas').getContext=()=>ctx;
const win=makeEl('window'),roadmap={videos:[],trials:[]};let revoked=0,calibrated=0,saved=0;
const context=vm.createContext({$,window:win,document:{createElement:()=>({getContext:()=>ctx})},
 URL:{createObjectURL:()=> 'blob:fixture',revokeObjectURL:()=>{revoked++}},Uint8Array,DataView,String,performance,setTimeout,clearTimeout,queueMicrotask,
 progressMetric(){},makeId:()=> 'fixture-id',dailyKey:()=> '2027-01-01',trialProfile:()=>({}),roadmap,
 applyMatchingTrials:()=>{calibrated++},renderTrials(){},saveRoadmap:()=>{saved++},queueAccountAutosave(){}
});
vm.runInContext(src,context);
const bytes=Uint8Array.from([0,0,0,16,102,116,121,112,105,115,111,109,0,0,0,0]);
const file={name:'fixture.MOV',type:'video/quicktime',size:bytes.length,slice:(a,b)=>new Blob([bytes.slice(a,b)])};
$('videoFile').files=[file];await $('videoFile').emit('change');
// The selection handler starts asynchronously; let validation resolve.
await new Promise(r=>setTimeout(r,0));await clip.emit('loadeddata');
assert(!$('videoEditor').hidden&&$('videoUpload').hidden&&$('videoInstructions').hidden&&$('trialExtras').hidden);
assert.equal($('clipStageTitle').textContent,'Find the kick');
assert($('trackBall').hidden);
// Zoom's first tap selects the crop; the second maps back to raw pixels.
await $('videoZoom').emit('click');await $('trackCanvas').emit('pointerdown',{clientX:35,clientY:125});
assert.equal($('clipStageTitle').textContent,'Find the kick');
await $('trackCanvas').emit('pointerdown',{clientX:70,clientY:90});
assert.equal($('clipStageTitle').textContent,'Find the finish');
await $('trackCanvas').emit('pointerdown',{clientX:35,clientY:125});assert($('trackBall').hidden);
clip.currentTime=.4;await new Promise(r=>setTimeout(r,0));
await $('trackCanvas').emit('pointerdown',{clientX:265,clientY:60});
assert.equal($('clipStageTitle').textContent,'Ready to trace');
await $('trackBall').emit('click');assert(!$('trackReview').hidden);assert.equal($('clipStageTitle').textContent,'Check the result');
assert.match($('trackQuality').textContent,/Path traced|Tracked \d+ of/);
await $('saveVideoTrial').emit('click');assert.equal(roadmap.videos.length,0);
// Add a midpoint correction, retrace, then save a user-confirmed nonstandard goal.
await $('addTrackPoint').emit('click');clip.currentTime=.2;await new Promise(r=>setTimeout(r,0));
const mid=point(.2);await $('trackCanvas').emit('pointerdown',{clientX:mid.x,clientY:mid.y});
assert.equal($('trackBall').textContent,'Retrace shot');await $('trackBall').emit('click');assert(!$('trackReview').hidden);
$('videoOutcome').value='goal';await $('videoOutcome').emit('change');
assert(!$('videoMeasureOptions').hidden);$('videoVerify').checked=true;await $('saveVideoTrial').emit('click');
assert.equal(roadmap.videos.length,1);assert.equal(roadmap.videos[0].setup,'casual');assert.equal(roadmap.videos[0].speed,null);assert.equal(roadmap.videos[0].zone,null);assert.equal(calibrated,0);assert.equal(saved,1);assert.equal(revoked,1);assert($('videoEditor').hidden&&!$('videoUpload').hidden&&!$('trialExtras').hidden);
// A clip with no visible goal can still be tracked and saved without
// inventing a miss or feeding the match calibration.
clip.currentTime=0;$('videoFile').files=[file];await $('videoFile').emit('change');
await new Promise(r=>setTimeout(r,0));await clip.emit('loadeddata');
await $('trackCanvas').emit('pointerdown',{clientX:35,clientY:125});
clip.currentTime=.4;await new Promise(r=>setTimeout(r,0));await $('trackCanvas').emit('pointerdown',{clientX:265,clientY:60});
await $('trackBall').emit('click');$('videoSetup').value='no-goal';await $('videoSetup').emit('change');
assert.equal($('videoOutcome').value,'unscored');assert($('videoMeasureOptions').hidden);$('videoVerify').checked=true;await $('saveVideoTrial').emit('click');
assert.equal(roadmap.videos.length,2);assert.equal(roadmap.videos[1].outcome,'unscored');assert.equal(roadmap.videos[1].standard,false);assert.equal(calibrated,0);
$('age').value='12';win.syncVideoAccess(true);assert($('videoFile').disabled);await $('videoFile').emit('change');assert($('videoEditor').hidden);
assert(html.includes('On iPhone, iPad, or Mac, choose Photo Library.'));
console.log('PASS: step-by-step editor, two anchors, invalid finish, review gate, midpoint correction, save without unverifiable measurements, cleanup and underage access.');
