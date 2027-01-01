'use strict';
// Browser-local YOLO-assisted template tracking. The user verifies the endpoint and outcome;
// no model is trained on these clips, and no video bytes leave the device.
function flightSpeed(distance,elapsed){return Number.isFinite(distance)&&Number.isFinite(elapsed)&&distance>=3&&distance<=45&&elapsed>=.08&&elapsed<=5?(distance/elapsed*3.6<=250?distance/elapsed*3.6:null):null}
function goalZone(point,box){if(!point||!box||box.length!==2||![point,...box].every(p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)))return null;const [a,b]=box,w=b.x-a.x,h=b.y-a.y;if(w<15||h<10||point.x<a.x||point.x>b.x||point.y<a.y||point.y>b.y)return null;return ['Top','Middle','Bottom'][Math.min(2,Math.floor((point.y-a.y)/h*3))]+' '+['left','centre','right'][Math.min(2,Math.floor((point.x-a.x)/w*3))]}
function validVideoFile(file){return !!file&&file.size>0&&file.size<=100*1024*1024&&/\.(mp4|mov|webm)$/i.test(file.name)&&(!file.type||['video/mp4','video/quicktime','video/webm','application/octet-stream'].includes(file.type))}
// Inspect only a bounded header before giving the file to the browser decoder.
async function validVideoSignature(file){
 if(!validVideoFile(file)||typeof file.slice!=='function')return false;
 try{
  const b=new Uint8Array(await file.slice(0,4096).arrayBuffer()),ascii=(start,end)=>String.fromCharCode(...b.slice(start,end));
  if(/\.webm$/i.test(file.name)){
   return b.length>=16&&b[0]===0x1a&&b[1]===0x45&&b[2]===0xdf&&b[3]===0xa3&&ascii(0,b.length).includes('webm');
  }
  // ISO BMFF (MP4/QuickTime). Require an actual initial movie container box.
  if(b.length<16)return false;
  const size=new DataView(b.buffer,b.byteOffset,b.byteLength).getUint32(0);
  return size>=16&&size<=file.size&&ascii(4,8)==='ftyp'&&/^[A-Za-z0-9 ]{4}$/.test(ascii(8,12));
 }catch{return false}
}
function validClipMetadata(duration,width,height){return Number.isFinite(duration)&&duration>.08&&duration<=30&&Number.isInteger(width)&&Number.isInteger(height)&&width>=32&&height>=32&&width<=4096&&height<=4096&&width*height<=9e6}
// Anchor-assisted tracking: sample at higher resolution and use appearance,
// local contrast, motion and two user-confirmed endpoints. Unknown frames stay
// unknown; the tracker never extrapolates a point into the saved measurement.
const trackClamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function videoAnalysisSize(width,height){
 const scale=Math.min(1,1280/Math.max(width,height),Math.sqrt(1e6/(width*height)));
 return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))};
}
function pixelAt(frame,x,y){
 const w=frame.width,h=frame.height,k=(trackClamp(Math.round(y),0,h-1)*w+trackClamp(Math.round(x),0,w-1))*4;
 return [frame.data[k],frame.data[k+1],frame.data[k+2]];
}
function rgbDistance(a,b){return (Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])+Math.abs(a[2]-b[2]))/3}
function chromaticDistance(a,b){
 const sa=Math.max(24,a[0]+a[1]+a[2]),sb=Math.max(24,b[0]+b[1]+b[2]);
 return (Math.abs(a[0]/sa-b[0]/sb)+Math.abs(a[1]/sa-b[1]/sb)+Math.abs(a[2]/sa-b[2]/sb))*85;
}
// Sample the actual circular boundary, not just a patch of light clothing.
const RADIAL=Array.from({length:12},(_,i)=>[Math.cos(i*Math.PI/6),Math.sin(i*Math.PI/6)]);
function ballAppearance(frame,x,y,r){
 const centre=pixelAt(frame,x,y),inner=[centre],outside=[],edge=[],rim=[];
 for(const [dx,dy] of RADIAL){
  const inside=pixelAt(frame,x+dx*r*.65,y+dy*r*.65);
  const near=pixelAt(frame,x+dx*r*.88,y+dy*r*.88);
  const outer=pixelAt(frame,x+dx*r*1.12,y+dy*r*1.12);
  const far=pixelAt(frame,x+dx*r*1.27,y+dy*r*1.27);
  inner.push(inside);outside.push(far);edge.push(rgbDistance(near,far));
  // A true outline has a concentrated radial edge, unlike shading or seams.
  const sharp=rgbDistance(near,outer),background=rgbDistance(outer,far),insideChange=rgbDistance(inside,near);
  rim.push(Math.max(0,sharp-.38*(background+insideChange)));
 }
 const color=[0,0,0];for(const v of inner)for(let k=0;k<3;k++)color[k]+=v[k]/inner.length;
 const differences=outside.map((v,i)=>rgbDistance(v,inner[i+1])),contrast=differences.reduce((a,b)=>a+b,0)/12;
 const coverage=differences.filter(v=>v>Math.max(9,contrast*.35)).length/12;
 const edgeSupport=edge.filter(v=>v>Math.max(8,contrast*.30)).length/12;
 const boundary=edge.reduce((a,b)=>a+b,0)/12;
 const texture=inner.reduce((a,v)=>a+rgbDistance(v,color),0)/inner.length;
 const rimStrength=rim.reduce((a,b)=>a+b,0)/12,rimCoverage=rim.filter(x=>x>=9).length/12;
 return {color,contrast,coverage,texture,radius:r,edgeSupport,boundary,rimStrength,rimCoverage};
}
const OUTLINE=Array.from({length:16},(_,i)=>[Math.cos(i*Math.PI/8),Math.sin(i*Math.PI/8)]);
function outlineQuality(frame,x,y,r){
 const delta=Math.max(1.2,r*.085);let total=0,covered=0;
 for(const [dx,dy] of OUTLINE){
  const near=pixelAt(frame,x+dx*(r-delta),y+dy*(r-delta)),far=pixelAt(frame,x+dx*(r+delta),y+dy*(r+delta));
  const strength=rgbDistance(near,far);total+=Math.min(70,strength);covered+=strength>=14?1:0;
 }
 return total/16+covered*1.25;
}
function ballTemplate(frame,point){
 let best=null;
 for(const r of [1.5,2,3,4,5,6,8,10,12,15,18,21,24,28,32,36,40,45,50,56,64]){
  const v=ballAppearance(frame,point.x,point.y,r),score=v.contrast*(.25+.35*v.coverage+.4*v.edgeSupport)+v.boundary*.25-v.texture*.55-r*.12;
  if(!best||score>best.score)best={...v,score};
 }
 return best;
}
function shotGuide(a,b,t){
 const u=trackClamp((t-a.t)/(b.t-a.t),0,1);
 const ratio=trackClamp((b.template?.radius||1)/(a.template?.radius||1),.20,5);
 // In a behind-the-kicker view the ball shrinks and apparently decelerates.
 // Use perspective for large balls; a distant tiny ball has noisy size estimates.
 const blend=(Math.max(a.template?.radius||0,b.template?.radius||0)>=14)? .9:0;
 const fraction=u*(1-blend)+blend*u/(ratio+(1-ratio)*u);
 const size=(a.template?.radius||1)*(1-fraction)+(b.template?.radius||1)*fraction;
 return {x:a.x+(b.x-a.x)*fraction,y:a.y+(b.y-a.y)*fraction,u,size,large:blend>0};
}
function trackGuidedBall(frame,previous,guide,predicted,refs,expectedMove=6){
 if(Math.max(refs[0].contrast,refs[1].contrast)<7)return null;
 const w=frame.width,h=frame.height,sx=guide.u??.5;
 const radius=trackClamp(guide.size||refs[0].radius*(1-sx)+refs[1].radius*sx,1.5,64);
 const large=guide.large||radius>=12;
 const searchRadius=trackClamp(large?Math.max(48,radius*2.8,expectedMove*1.4):54+Math.hypot(guide.x-predicted.x,guide.y-predicted.y)*.65,48,136);
 const step=radius<=4?2:radius<=12?3:Math.max(4,Math.round(radius/5)),shortlist=[],seen=new Set();
 const predictedWeight=large?.20:.065,guideWeight=large?.19:.105;
 const appearanceDistance=(v,ref)=>large?chromaticDistance(v,ref.color)*2.2+rgbDistance(v,ref.color)*.14:rgbDistance(v,ref.color);
 const appearanceError=v=>Math.min(appearanceDistance(v,refs[0]),appearanceDistance(v,refs[1]));
 function quick(x,y){
  if(x<1||y<1||x>=w-1||y>=h-1)return;
  const key=y*w+x;if(seen.has(key))return;seen.add(key);
  const v=pixelAt(frame,x,y),colorError=appearanceError(v),
   motion=previous?rgbDistance(v,pixelAt(previous,x,y)):20;
  const score=(large?colorError*.62:colorError*.75)+Math.hypot(x-guide.x,y-guide.y)*guideWeight+Math.hypot(x-predicted.x,y-predicted.y)*predictedWeight+Math.max(0,23-motion)*(large?.45:1.15);
  if(shortlist.length>=30&&shortlist[shortlist.length-1].score<=score)return;
  const candidate={x,y,score},spacing=Math.max(3,radius*.40)**2;
  const duplicate=shortlist.findIndex(q=>(q.x-x)**2+(q.y-y)**2<spacing);
  if(duplicate>=0){if(shortlist[duplicate].score<=score)return;shortlist.splice(duplicate,1)}
  shortlist.push(candidate);shortlist.sort((a,b)=>a.score-b.score);if(shortlist.length>30)shortlist.pop();
 }
 for(const p of [guide,predicted]){
  const cx=Math.round(p.x),cy=Math.round(p.y);
  for(let y=Math.max(1,cy-searchRadius|0);y<=Math.min(h-2,cy+searchRadius);y+=step)
   for(let x=Math.max(1,cx-searchRadius|0);x<=Math.min(w-2,cx+searchRadius);x+=step)quick(x,y);
 }
 const refined=[],tested=new Set();
 for(const p of shortlist)for(let dy=-step;dy<=step;dy+=large?2:1)for(let dx=-step;dx<=step;dx+=large?2:1){
  const x=p.x+dx,y=p.y+dy,key=y*w+x;if(x<1||x>=w-1||y<1||y>=h-1||tested.has(key))continue;tested.add(key);
  const motion=previous?rgbDistance(pixelAt(frame,x,y),pixelAt(previous,x,y)):25;
  if(previous&&expectedMove>4&&motion<7&&!large)continue;
  for(const scale of (large?[.70,.85,1,1.18,1.38]:[.75,1,1.33])){
   const size=trackClamp(radius*scale,1.5,64),v=ballAppearance(frame,x,y,size);
   const colorError=appearanceError(v.color);
   const contrastMin=Math.max(8,Math.min(refs[0].contrast,refs[1].contrast)*.28);
   if(v.contrast<contrastMin||v.coverage<.48||colorError>(large?38:65)||v.edgeSupport<(large?.58:.40))continue;
   const contrastError=Math.min(Math.abs(v.contrast-refs[0].contrast),Math.abs(v.contrast-refs[1].contrast));
   const score=large?
    colorError*.85+contrastError*.08+v.texture*.04+(1-v.coverage)*10+(1-v.edgeSupport)*18+(1-v.rimCoverage)*27
    -v.rimStrength*.45-v.boundary*.12-outlineQuality(frame,x,y,size)*.48+Math.hypot(x-guide.x,y-guide.y)*.12+Math.hypot(x-predicted.x,y-predicted.y)*.13
    +Math.max(0,15-motion)*.18+Math.abs(size-radius)*.35+24:
    colorError*.84+contrastError*.20+v.texture*.20+(1-v.coverage)*14+(1-v.edgeSupport)*10
    +Math.hypot(x-guide.x,y-guide.y)*guideWeight+Math.hypot(x-predicted.x,y-predicted.y)*.075
    +Math.max(0,23-motion)*.68+Math.abs(size-radius)*.65;
   refined.push({x,y,radius:size,score,colorError,motion});
  }
 }
 refined.sort((a,b)=>a.score-b.score);
 const best=refined[0];if(!best||best.score>(large?52:45))return null;
 const alternate=refined.find(p=>Math.hypot(p.x-best.x,p.y-best.y)>Math.max(7,best.radius*2.6));
 const separation=alternate?alternate.score-best.score:24;
 if(separation<3.5)return null;
 return {...best,confidence:trackClamp(separation/20,0,1)*trackClamp(1-best.score/105,0,1)};
}
function tracePrediction(guide,last,older,t){
 if(!last||t-last.t>.18)return guide;
 let x=last.x,y=last.y;
 if(older&&last.t>older.t&&last.t-older.t<.2){
  const factor=trackClamp((t-last.t)/(last.t-older.t),0,2.5);
  x+=(last.x-older.x)*factor;y+=(last.y-older.y)*factor;
 }else if(guide.large)return guide;
 const weight=guide.large?.83:.64;
 return {x:weight*x+(1-weight)*guide.x,y:weight*y+(1-weight)*guide.y};
}
function shouldTraceBackward(a,b){return a.template.radius>=14&&a.template.radius>b.template.radius*1.2}
function traceTimes(a,b){
 const count=Math.min(150,Math.max(2,Math.ceil((b.t-a.t)*30)));
 return Array.from({length:count-1},(_,i)=>a.t+(b.t-a.t)*(i+1)/count);
}
// A small anchor-guided crop keeps the ball large enough for the 416px
// detector. Copy only this crop into the worker; retain the original frame
// for the existing shape/motion tracker.
function cropBallFrame(frame,guide,predicted,context=false){
 const min=context?300:180,pad=context?160:120;
 const size=trackClamp(Math.ceil(Math.max(min,(guide.size||4)*8,Math.abs(guide.x-predicted.x)+pad,Math.abs(guide.y-predicted.y)+pad)),min,480);
 const width=Math.min(size,frame.width),height=Math.min(size,frame.height);
 const x=trackClamp(Math.round((guide.x+predicted.x)/2-width/2),0,frame.width-width),y=trackClamp(Math.round((guide.y+predicted.y)/2-height/2),0,frame.height-height);
 const data=new Uint8ClampedArray(width*height*4);
 for(let row=0;row<height;row++){const offset=((y+row)*frame.width+x)*4;data.set(frame.data.subarray(offset,offset+width*4),row*width*4)}
 return {x,y,width,height,data};
}
function selectYoloBall(boxes,crop,guide,predicted){
 const size=trackClamp(guide.size||4,1.5,64),range=trackClamp(Math.max(65,size*3,Math.hypot(guide.x-predicted.x,guide.y-predicted.y)+28),65,145);
 const candidates=(Array.isArray(boxes)?boxes:[]).slice(0,8).flatMap(b=>{
  if(!b||![b.x,b.y,b.w,b.h,b.score].every(Number.isFinite)||b.score<.25||b.score>1||b.x<0||b.y<0||b.x>=crop.width||b.y>=crop.height||b.w<=0||b.h<=0)return [];
  const x=b.x+crop.x,y=b.y+crop.y,radius=Math.sqrt(b.w*b.h)/2,gap=Math.hypot(x-guide.x,y-guide.y),motionGap=Math.hypot(x-predicted.x,y-predicted.y);
  if(radius<Math.max(1,size*.25)||radius>Math.max(8,size*3)||Math.min(gap,motionGap)>range||gap>range*1.4)return [];
  return [{x,y,radius,confidence:b.score,rank:b.score-.25*gap/range-.15*motionGap/range-.12*Math.abs(Math.log(radius/size)),source:'yolo'}];
 }).sort((a,b)=>b.rank-a.rank);
 const best=candidates[0];if(!best)return null;
 const alternate=candidates.find(p=>Math.hypot(p.x-best.x,p.y-best.y)>Math.max(9,best.radius*2));
 if(alternate&&best.rank-alternate.rank<.09)return null;
 return best;
}
// A wider crop may recover a ball missed without field/player context. Accept
// only a strong detection near both guides; a distant false ball is worse
// than an explicit gap. No lower confidence threshold or guessed position.
function selectContextBall(boxes,crop,guide,predicted){
 const hit=selectYoloBall(boxes,crop,guide,predicted),size=trackClamp(guide.size||4,1.5,64);
 if(!hit||hit.confidence<.30||hit.radius<size*.45||hit.radius>size*1.8)return null;
 if(Math.hypot(hit.x-guide.x,hit.y-guide.y)>Math.max(28,size*2.5)||Math.hypot(hit.x-predicted.x,hit.y-predicted.y)>Math.max(32,size*3))return null;
 return hit;
}
// A 30 Hz seek can decode the same frame twice on a 24/25 fps clip. The
// duplicate provides no new visual evidence and must not be treated as a miss.
function sameDecodedFrame(a,b){
 if(!a||!b||a.width!==b.width||a.height!==b.height||a.data.length!==b.data.length)return false;
 const x=a.data,y=b.data;
 if(x.byteOffset%4===0&&y.byteOffset%4===0&&x.byteLength%4===0){
  const u=new Uint32Array(x.buffer,x.byteOffset,x.byteLength/4),v=new Uint32Array(y.buffer,y.byteOffset,y.byteLength/4);
  for(let i=0;i<u.length;i++)if(u[i]!==v[i])return false;
 }else for(let i=0;i<x.length;i++)if(x[i]!==y[i])return false;
 return true;
}
function newBallDetector(){
 if(typeof Worker!=='function')return null;
 let worker;
 try{worker=new Worker('/ball-detector-worker.js',{type:'module',name:'five-ball-detector'})}catch{return null}
 let pending=null,next=0,closed=false;
 function close(){if(closed)return;closed=true;worker.terminate();if(pending){clearTimeout(pending.timer);pending.resolve(null);pending=null}}
 worker.onmessage=e=>{
  if(!pending||e.data?.id!==pending.id)return;
  const p=pending;pending=null;clearTimeout(p.timer);
  if(e.data.error){p.resolve(null);close()}else p.resolve(e.data);
 };
 worker.onerror=close;worker.onmessageerror=close;
 function request(payload,timeout,transfer=[]){
  if(closed||pending)return Promise.resolve(null);
  return new Promise(resolve=>{
   const id=++next;pending={id,resolve,timer:setTimeout(close,timeout)};
   try{worker.postMessage({...payload,id},transfer)}catch{close()}
  });
 }
 return {async init(){return !!(await request({type:'init'},12000))?.ready},
  async detect(crop){const r=await request({type:'detect',frame:crop},2200,[crop.data.buffer]);return r?.balls??null},close};
}
// Native file picker and desktop drop use one local decoder path. Never fetch
// dragged URLs or interpret HTML/text; Photos must supply a real file.
function bindVideoSelection(input,zone,canOpen,open,report){
 const highlight=on=>zone.classList.toggle('is-over',on);
 input.addEventListener('change',()=>{
  if(!canOpen())return;
  if(input.files.length===1)open(input.files[0]);
 });
 zone.addEventListener('dragover',e=>{
  e.preventDefault();
  const files=Array.from(e.dataTransfer?.types||[]).includes('Files');
  const allowed=canOpen()&&files;
  if(e.dataTransfer)e.dataTransfer.dropEffect=allowed?'copy':'none';
  highlight(allowed);
 });
 zone.addEventListener('dragleave',e=>{if(!zone.contains(e.relatedTarget))highlight(false)});
 zone.addEventListener('drop',e=>{
  e.preventDefault();highlight(false);
  if(!canOpen())return;
  const files=e.dataTransfer?.files;
  if(!files?.length){report('Choose a video from the picker. On Mac, try Media → Photos or export the clip first.');return}
  if(files.length!==1){report('Choose one video at a time.');return}
  input.value='';
  open(files[0]);
 });
}
(()=>{
const clip=$('trialVideo'),screen=$('trackCanvas'),ctx=screen.getContext('2d'),raw=document.createElement('canvas'),rctx=raw.getContext('2d',{willReadFrequently:true});
let objectUrl=null,openTimer=null,epoch=0,anchors=[],goalBox=[],trace=[],mode='',stage='kick',busy=false,loaded=false,traceStats=null,zoomMode='',zoomRect=null,detector=null;
const vnote=t=>{$('trackHint').textContent=t};
const start=()=>anchors[0];
const finish=()=>anchors.length>=2?anchors.at(-1):null;
const ready=()=>loaded&&!busy&&clip.paused&&!clip.seeking&&clip.readyState>=2;
const confirmChanged=()=>{$('videoVerify').checked=false;$('reviewError').textContent=''};
const formatTime=t=>t.toFixed(2)+' s';
function refreshTime(){
 if(!loaded)return;
 $('videoTime').textContent=clip.currentTime.toFixed(2)+' / '+clip.duration.toFixed(2)+' s';
 $('videoScrub').value=clip.currentTime;
}
function resetZoom(){
 zoomMode='';zoomRect=null;$('videoZoom').textContent='Zoom';$('videoZoom').setAttribute('aria-pressed','false');
}
function drawClip(){
 if(!loaded||clip.readyState<2||!clip.paused)return;
 rctx.drawImage(clip,0,0,raw.width,raw.height);
 if(zoomRect){const r=zoomRect;ctx.drawImage(raw,r.x,r.y,r.w,r.h,0,0,screen.width,screen.height)}
 else ctx.drawImage(raw,0,0);
 ctx.save();
 if(zoomRect){ctx.scale(screen.width/zoomRect.w,screen.height/zoomRect.h);ctx.translate(-zoomRect.x,-zoomRect.y)}
 const t=clip.currentTime,scale=Math.max(1,screen.width/640)/(zoomRect?2:1);
 ctx.lineWidth=2*scale;ctx.strokeStyle='#13e6df';ctx.beginPath();let connected=false;
 for(const p of trace){
  if(p.t>t+.025)break;
  if(p.missing){connected=false;continue}
  if(!connected){ctx.moveTo(p.x,p.y);connected=true}else ctx.lineTo(p.x,p.y);
 }
 ctx.stroke();
 const latest=trace.find(p=>!p.missing&&Math.abs(p.t-t)<.02);
 if(latest&&!latest.anchor){ctx.beginPath();ctx.strokeStyle='#13e6df';ctx.arc(latest.x,latest.y,Math.max(5*scale,(latest.radius||2)+2*scale),0,Math.PI*2);ctx.stroke()}
 for(const p of anchors){
  if(Math.abs(t-p.t)>.045)continue;
  ctx.beginPath();ctx.strokeStyle='#13e6df';ctx.lineWidth=2*scale;
  ctx.arc(p.x,p.y,Math.max(7*scale,(p.template?.radius||2)+3*scale),0,2*Math.PI);ctx.stroke();
  ctx.beginPath();ctx.moveTo(p.x-4*scale,p.y);ctx.lineTo(p.x+4*scale,p.y);ctx.moveTo(p.x,p.y-4*scale);ctx.lineTo(p.x,p.y+4*scale);ctx.stroke();
 }
 if(goalBox.length&&finish()&&Math.abs(t-finish().t)<.05){
  ctx.strokeStyle='#fff';ctx.lineWidth=2*scale;
  if(goalBox.length===2)ctx.strokeRect(goalBox[0].x,goalBox[0].y,goalBox[1].x-goalBox[0].x,goalBox[1].y-goalBox[0].y);
  else ctx.strokeRect(goalBox[0].x-4*scale,goalBox[0].y-4*scale,8*scale,8*scale);
 }
 ctx.restore();refreshTime();
}
function seek(t){
 return new Promise((resolve,reject)=>{
  if(!loaded){reject(Error('Clip closed'));return}
  t=trackClamp(t,0,clip.duration);
  if(Math.abs(clip.currentTime-t)<.005&&clip.readyState>=2&&!clip.seeking){resolve();return}
  const cleanup=()=>{clearTimeout(timer);clip.removeEventListener('seeked',done);clip.removeEventListener('error',failed)};
  const done=()=>{cleanup();resolve()};
  const failed=()=>{cleanup();reject(Error('Cannot decode this frame'))};
  const timer=setTimeout(failed,3500);
  clip.addEventListener('seeked',done);clip.addEventListener('error',failed);
  try{clip.currentTime=t}catch{failed()}
 });
}
function updateStage(next,custom=''){
 if(next!==stage)resetZoom();
 stage=next;
 const step=next==='kick'?'kick':next==='finish'||next==='ready'||next==='tracking'?'finish':'review';
 for(const item of $('clipSteps').querySelectorAll('[data-clip-step]')){
  const i=['kick','finish','review'].indexOf(item.dataset.clipStep),j=['kick','finish','review'].indexOf(step);
  item.classList.toggle('active',i===j);item.classList.toggle('complete',i<j);
  if(i===j)item.setAttribute('aria-current','step');else item.removeAttribute('aria-current');
 }
 const prompts={
  kick:['Find the kick','Pause as the ball leaves your foot. Tap its center.'],
  finish:['Find the finish','Move to the goal or last clear frame. Tap the ball.'],
  ready:['Ready to trace','Tap Trace shot to follow the ball.'],
  tracking:['Tracing your shot','Tracking the ball…'],
  review:['Check the result','Check the path, then save the result.']
 };
 $('clipStageTitle').textContent=prompts[next][0];vnote(custom||prompts[next][1]);
 $('kickTime').textContent='Kick: '+(start()?formatTime(start().t):'—');
 $('finishTime').textContent='Finish: '+(finish()?formatTime(finish().t):'—');
 $('trackBall').hidden=next!=='ready';$('trackBall').disabled=busy||!finish();
 $('trackBall').textContent=anchors.length>2?'Retrace shot':'Trace shot';
 $('restartMarkers').hidden=next==='kick'||busy;
 $('cancelTrack').hidden=!busy;$('trackProgressWrap').hidden=!busy;
 $('trackReview').hidden=next!=='review';
 for(const id of ['videoPlay','videoBack','videoForward','videoScrub','videoZoom'])$(id).disabled=busy;
 $('addTrackPoint').disabled=anchors.length>=5;
}
function previewPaused(){
 if(!loaded)return;
 clip.hidden=true;screen.hidden=false;
 $('videoPlay').textContent='Play';$('videoPlay').setAttribute('aria-label','Play video');
 drawClip();
}
function stopPreview(){if(!clip.paused)clip.pause();previewPaused()}
function setClipVisibility(show){
 const wasOpen=!$('videoEditor').hidden;
 $('videoEditor').hidden=!show;$('trialExtras').hidden=show;$('videoInstructions').hidden=show;$('videoUpload').hidden=show;$('videoIntro').hidden=show;
 if(!show&&wasOpen&&!$('studyPage').hidden&&typeof renderFilmScenes==='function')renderFilmScenes();
}
function clearMarkers(){
 anchors=[];goalBox=[];trace=[];traceStats=null;mode='';resetZoom();confirmChanged();
 $('videoOutcome').value='';$('videoOutcome').disabled=false;$('videoSetup').value='casual';$('videoStandardLabel').hidden=true;$('videoCrossing').checked=false;$('videoStandard').checked=false;$('videoDistance').value='';
 $('videoMeasureOptions').hidden=true;$('videoMeasureOptions').open=false;
 $('trackQuality').textContent='';$('addTrackPoint').textContent='Correct path';
 $('markGoal').textContent='Mark goal corners';
 updateStage('kick');showVideoMetrics();
}
function resetClip(){
 detector?.close();detector=null;
 clearTimeout(openTimer);openTimer=null;epoch++;busy=false;loaded=false;
 try{clip.pause();clip.removeAttribute('src');clip.load()}catch{}
 if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=null;
 clip.hidden=true;screen.hidden=false;
 $('videoPlay').textContent='Play';$('videoPlay').setAttribute('aria-label','Play video');
 setClipVisibility(false);clearMarkers();$('clipName').textContent='';
}
async function openVideo(file){
 resetClip();if(!file)return;const run=epoch;
 if(Number($('age').value)<13||!validVideoFile(file)){$('videoFile').value='';$('videoStatus').textContent='Choose an MP4, MOV or WebM under 100 MB (ages 13+).';return}
 $('videoStatus').textContent='Checking clip…';const valid=await validVideoSignature(file);if(run!==epoch)return;
 if(!valid){$('videoFile').value='';$('videoStatus').textContent='Unsupported video. Use MP4, MOV or WebM.';return}
 objectUrl=URL.createObjectURL(file);$('clipName').textContent=({'free-kick':'Free kick',penalty:'Penalty',shooting:'Shooting drill'}[$('videoType').value]||'Video')+' · '+file.name;clip.src=objectUrl;$('videoStatus').textContent='Opening clip…';
 openTimer=setTimeout(()=>{if(run!==epoch||loaded)return;resetClip();$('videoFile').value='';$('videoStatus').textContent='Opening timed out. Try a shorter MP4.'},12000);
}
bindVideoSelection($('videoFile'),$('videoDrop'),()=>!$('studyPage').hidden&&!$('videoFile').disabled&&Number($('age').value)>=13,openVideo,message=>{$('videoStatus').textContent=message});
clip.addEventListener('loadeddata',()=>{
 if(!objectUrl||loaded)return;clearTimeout(openTimer);openTimer=null;
 if(!validClipMetadata(clip.duration,clip.videoWidth,clip.videoHeight)){resetClip();$('videoFile').value='';$('videoStatus').textContent='Use a readable clip, max 30 seconds and 4K.';return}
 const size=videoAnalysisSize(clip.videoWidth,clip.videoHeight);
 screen.width=raw.width=size.width;screen.height=raw.height=size.height;
 $('videoEditor').style.setProperty('--clip-ratio',size.width/size.height);screen._cursor=null;loaded=true;
 $('videoScrub').max=clip.duration;$('videoScrub').value=0;setClipVisibility(true);$('videoStatus').textContent='';
 updateStage('kick');previewPaused();$('videoEditor').scrollIntoView({block:'start',behavior:'instant'});
});
clip.addEventListener('error',()=>{if(objectUrl){resetClip();$('videoFile').value='';$('videoStatus').textContent='Could not read video. Try MP4.'}});
clip.addEventListener('seeked',()=>{if(!busy){drawClip();refreshTime()}});
clip.addEventListener('timeupdate',()=>{if(!busy)refreshTime()});
clip.addEventListener('pause',previewPaused);
clip.addEventListener('ended',previewPaused);
$('videoPlay').addEventListener('click',async()=>{
 if(!loaded||busy)return;
 if(!clip.paused){stopPreview();return}
 // Use the browser's native video playback when previewing and a full-resolution
 // paused canvas for accurate taps. This also avoids rendering every preview frame.
 resetZoom();clip.hidden=false;screen.hidden=true;$('videoPlay').textContent='Pause';$('videoPlay').setAttribute('aria-label','Pause video');
 try{if(clip.ended)clip.currentTime=0;await clip.play()}catch{previewPaused();vnote('Playback unavailable. Use the timeline to select a frame.')}
});
clip.addEventListener('click',()=>{if(!clip.paused)stopPreview()});
async function stepTime(delta){if(!loaded||busy)return;stopPreview();try{await seek(clip.currentTime+delta);drawClip()}catch{vnote('Unable to show that frame. Try another time.')}}
$('videoBack').addEventListener('click',()=>stepTime(-.03));
$('videoForward').addEventListener('click',()=>stepTime(.03));
$('videoScrub').addEventListener('input',()=>{if(loaded&&!busy){const t=Number($('videoScrub').value);stopPreview();clip.currentTime=t}});
$('restartMarkers').addEventListener('click',()=>{if(!loaded||busy)return;stopPreview();clearMarkers();drawClip()});
function makeAnchor(p){rctx.drawImage(clip,0,0,raw.width,raw.height);return {...p,t:clip.currentTime,template:ballTemplate(rctx.getImageData(0,0,raw.width,raw.height),p)}}
function focusFrame(){ $('clipInstruction').scrollIntoView({block:'start',behavior:'instant'});screen.focus({preventScroll:true}) }
function selectPoint(p){
 if(!ready())return;
 if(stage==='kick'){
  anchors=[makeAnchor(p)];trace=[];updateStage('finish');
 }else if(stage==='finish'){
  const dt=clip.currentTime-start().t;
  if(dt<.08||dt>5){vnote('Choose a finish frame 0.08–5 seconds after the kick.');return}
  anchors=[start(),makeAnchor(p)];trace=[];traceStats=null;goalBox=[];$('videoCrossing').checked=false;updateStage('ready');
 }else if(stage==='review'&&mode==='correction'){
  const t=clip.currentTime;
  if(t<=start().t+.04||t>=finish().t-.04){vnote('Choose a frame between the kick and finish.');return}
  const existing=anchors.findIndex((a,i)=>i>0&&i<anchors.length-1&&Math.abs(a.t-t)<.035);
  if(anchors.length>=5&&existing<0){vnote('Three correction points are already marked. Change the finish or start over.');return}
  const anchor=makeAnchor(p);if(existing>=0)anchors[existing]=anchor;else anchors.push(anchor);anchors.sort((a,b)=>a.t-b.t);
  mode='';trace=[];traceStats=null;$('addTrackPoint').textContent='Correct path';updateStage('ready','Correction added. Trace the shot again.');
 }else if(stage==='review'&&mode==='goal'){
  if(Math.abs(clip.currentTime-finish().t)>.045){vnote('Return to the finish frame to mark the goal.');return}
  if(goalBox.length===0){goalBox=[p];vnote('Now tap the bottom-right corner of the goal.')}
  else{
   if(p.x-goalBox[0].x<15||p.y-goalBox[0].y<10){goalBox=[];vnote('Tap the top-left goal corner first, then bottom-right.');return}
   goalBox.push(p);mode='';$('markGoal').textContent='Change goal corners';vnote('Goal marked. Check the outcome below.');$('videoMeasureOptions').scrollIntoView({block:'nearest',behavior:'instant'});
  }
 }else return;
 confirmChanged();drawClip();showVideoMetrics();
}
$('videoZoom').addEventListener('click',()=>{
 if(!loaded||busy)return;stopPreview();
 if(zoomMode){resetZoom();drawClip();vnote(mode==='correction'?'Find and tap a missed ball position.':mode==='goal'?'Tap the goal corners.':'Tap the ball on the paused frame.');return}
 zoomMode='pick';$('videoZoom').textContent='Exit zoom';$('videoZoom').setAttribute('aria-pressed','true');vnote('Tap near the ball to magnify that area.');
});
screen.addEventListener('pointerdown',e=>{
 if(!ready())return;
 const b=screen.getBoundingClientRect(),r=zoomRect||{x:0,y:0,w:screen.width,h:screen.height};
 const p={x:trackClamp(Math.round(r.x+(e.clientX-b.left)*r.w/b.width),0,screen.width-1),y:trackClamp(Math.round(r.y+(e.clientY-b.top)*r.h/b.height),0,screen.height-1)};
 if(zoomMode==='pick'){
  zoomRect={x:trackClamp(p.x-screen.width/4,0,screen.width/2),y:trackClamp(p.y-screen.height/4,0,screen.height/2),w:screen.width/2,h:screen.height/2};zoomMode='zoomed';
  drawClip();vnote(mode==='goal'?'Tap the goal corner. Exit zoom to see the whole goal.':'Tap the center of the ball. Exit zoom for the full frame.');return
 }
 selectPoint(p);
});
screen.addEventListener('keydown',e=>{
 // Keyboard fallback: nudge a visible crosshair, Enter marks its position.
 if(!ready()||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter'].includes(e.key))return;
 e.preventDefault();
 let p=screen._cursor||{x:screen.width/2,y:screen.height/2};
 if(e.key==='Enter'){resetZoom();selectPoint(p);return}
 const d=e.shiftKey?12:2;p={x:trackClamp(p.x+(e.key==='ArrowRight'?d:e.key==='ArrowLeft'?-d:0),0,screen.width-1),y:trackClamp(p.y+(e.key==='ArrowDown'?d:e.key==='ArrowUp'?-d:0),0,screen.height-1)};
 screen._cursor=p;resetZoom();drawClip();ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(p.x,p.y,8,0,Math.PI*2);ctx.stroke();
});
function reviewTrace(message=''){
 busy=false;mode='';$('addTrackPoint').textContent='Correct path';
 const detected=traceStats?.detected||0,total=Math.max(0,(traceStats?.total||0)-(traceStats?.duplicates||0));
 const coverage=total?detected/total:0;
 $('trackQuality').textContent=message||(coverage>=.8?'Path traced in '+detected+' of '+total+' frames. Check the path.':coverage>0?'Tracked '+detected+' of '+total+' frames. Correct any gaps.':total===0?'Only the marked points are available. Try a longer clip.':'Tracking uncertain. Correct the path or save the checked result.');
 if(!message&&traceStats?.yolo)$('trackQuality').title='Ball detector helped on '+traceStats.yolo+' frames.';else $('trackQuality').title='';
 updateStage('review');showVideoMetrics();drawClip();
}
$('trackBall').addEventListener('click',async()=>{
 if(!finish()||busy||stage!=='ready')return;
 stopPreview();const run=++epoch;
 busy=true;mode='';trace=[];traceStats={detected:0,total:0,duplicates:0,yolo:0,checked:0};confirmChanged();updateStage('tracking');
 let total=0;for(let j=1;j<anchors.length;j++)total+=traceTimes(anchors[j-1],anchors[j]).length;
 traceStats.total=total;$('trackProgress').max=Math.max(1,total);$('trackProgress').value=0;$('trackProgressText').textContent='Tracing 0 / '+total+' frames';
 let completed=0,problem='';
 // Loading is delayed until a trace is requested. A failed/slow model does
 // not prevent ordinary tracking, and no detector persists after this run.
 const localDetector=newBallDetector();detector=localDetector;
 let useYolo=false;
 try{
  if(localDetector){$('trackProgressText').textContent='Loading ball detector…';useYolo=await localDetector.init();if(run!==epoch)return}
  const deadline=performance.now()+35000,stride=Math.max(1,Math.ceil(total/24));
  let inferenceBudget=12000;
  for(let j=1;j<anchors.length;j++){
   const a=anchors[j-1],b=anchors[j],reverse=shouldTraceBackward(a,b),times=traceTimes(a,b);
   // When the ball gets smaller, start with the isolated ball at the finish
   // and work back towards the shoe. Searching from the crowded contact frame
   // in this situation can latch onto the player's leg.
   const first=reverse?b:a,second=reverse?a:b,clock=t=>reverse?-t:t;
   if(reverse)times.reverse();
   await seek(second.t);if(run!==epoch)return;
   rctx.drawImage(clip,0,0,raw.width,raw.height);
   const finalFrame=rctx.getImageData(0,0,raw.width,raw.height);
   await seek(first.t);if(run!==epoch)return;
   rctx.drawImage(clip,0,0,raw.width,raw.height);
   let previous=rctx.getImageData(0,0,raw.width,raw.height),last={...first,t:clock(first.t)},older=null,oldGuide=first;
   if(j===1)trace.push({...a,anchor:true});
   for(const t of times){
    if(run!==epoch)return;if(performance.now()>deadline)throw Error('Trace time limit');
    await seek(t);if(run!==epoch)return;
    rctx.drawImage(clip,0,0,raw.width,raw.height);
    const frame=rctx.getImageData(0,0,raw.width,raw.height);
    if(sameDecodedFrame(frame,previous)||sameDecodedFrame(frame,finalFrame)){
     traceStats.duplicates++;completed++;
     $('trackProgress').value=completed;$('trackProgressText').textContent='Tracing '+completed+' / '+total+' frames';
     continue;
    }
    const guide=shotGuide(first,second,t),predicted=tracePrediction(guide,last,older,clock(t));
    let hit=null;
    if(useYolo&&inferenceBudget>0&&completed%stride===0){
     const crop=cropBallFrame(frame,guide,predicted),before=performance.now();
     const boxes=await localDetector.detect(crop);
     const elapsed=performance.now()-before;inferenceBudget-=elapsed;if(run!==epoch)return;
     if(boxes===null)useYolo=false;
     else{
      traceStats.checked++;hit=selectYoloBall(boxes,crop,guide,predicted);
      // Retry only when the first pass misses and there is sufficient time.
      // Reuse the same pinned model and respect the existing device budget.
      if(!hit&&inferenceBudget>Math.max(500,elapsed*1.5)&&deadline-performance.now()>Math.max(2400,elapsed*2)){
       const wide=cropBallFrame(frame,guide,predicted,true);
       if(wide.width>crop.width||wide.height>crop.height){
        const started=performance.now(),extra=await localDetector.detect(wide);
        inferenceBudget-=performance.now()-started;if(run!==epoch)return;
        if(extra===null)useYolo=false;else hit=selectContextBall(extra,wide,guide,predicted);
       }
      }
      if(hit)traceStats.yolo++;
     }
    }
    // Only a plausible, unambiguous sports-ball detection can override the
    // pixel tracker; an empty/failing detector never invents a ball.
    if(!hit)hit=trackGuidedBall(frame,previous,guide,predicted,[first.template,second.template],Math.hypot(guide.x-oldGuide.x,guide.y-oldGuide.y));
    if(hit&&hit.confidence>=.12){older=last;last={...hit,t:clock(t)};trace.push({...hit,t});traceStats.detected++}
    else trace.push({t,missing:true});
    previous=frame;oldGuide=guide;completed++;
    $('trackProgress').value=completed;$('trackProgressText').textContent='Tracing '+completed+' / '+total+' frames';
    if(completed%2===0){trace.sort((x,y)=>x.t-y.t);drawClip();await new Promise(r=>setTimeout(r,0))}
   }
   trace.push({...b,anchor:true});trace.sort((x,y)=>x.t-y.t);
  }
 }catch(e){if(run!==epoch)return;problem='Trace incomplete. Your marks are kept. Correct the path or save the checked result.'}
 finally{
  localDetector?.close();if(detector===localDetector)detector=null;
  if(run===epoch){
   trace.sort((x,y)=>x.t-y.t);
   try{await seek(finish().t)}catch{}
   if(run!==epoch)return;reviewTrace(problem);
  }
 }
});
$('cancelTrack').addEventListener('click',async()=>{
 if(!busy)return;
 const run=++epoch;detector?.close();detector=null;busy=false;trace=[];traceStats=null;updateStage('ready','Trace canceled. Try again or change the marked points.');
 try{await seek(finish().t);if(run===epoch)drawClip()}catch{}
});
$('addTrackPoint').addEventListener('click',()=>{
 if(stage!=='review'||busy)return;
 if(mode==='correction'){mode='';$('addTrackPoint').textContent='Correct path';updateStage('review');return}
 if(anchors.length>=5)return;
 stopPreview();mode='correction';$('addTrackPoint').textContent='Cancel correction';vnote('Scrub to a frame where the path missed the ball, then tap its center.');focusFrame();
});
$('markEndpoint').addEventListener('click',async()=>{
 if(stage!=='review'||busy)return;
 stopPreview();const last=finish(),run=epoch;
 anchors=[start()];trace=[];traceStats=null;goalBox=[];mode='';$('videoCrossing').checked=false;confirmChanged();updateStage('finish','Tap the finish again, or choose a different finish frame.');
 try{await seek(last.t);if(run===epoch){drawClip();focusFrame()}}catch{}
});
$('markGoal').addEventListener('click',async()=>{
 if(stage!=='review'||busy||!finish())return;
 if(mode==='goal'){mode='';goalBox=[];$('markGoal').textContent='Mark goal corners';confirmChanged();updateStage('review');showVideoMetrics();drawClip();return}
 stopPreview();const run=epoch;
 try{await seek(finish().t);if(run!==epoch||!loaded||stage!=='review')return;mode='goal';goalBox=[];$('markGoal').textContent='Cancel goal marking';confirmChanged();vnote('Tap the top-left corner of the goal, then bottom-right.');drawClip();focusFrame()}
 catch{vnote('Unable to show the finish frame.')}
});
function videoMeasurements(){
 const outcome=$('videoOutcome').value,dist=Number($('videoDistance').value);
 const speed=outcome==='goal'&&$('videoCrossing').checked&&finish()?flightSpeed(dist,finish().t-start().t):null;
 const zone=outcome==='goal'&&finish()?goalZone(finish(),goalBox):null;
 return {outcome,speed,zone};
}
function showVideoMetrics(){
 const m=videoMeasurements(),root=$('videoMetrics');root.replaceChildren();
 progressMetric(root,'Placement',m.zone||'—','Confirmed goal area');
 progressMetric(root,'Avg. speed',m.speed==null?'—':Math.round(m.speed)+' km/h','Distance ÷ video time. Not launch speed.');
}
$('videoOutcome').addEventListener('change',()=>{
 $('videoMeasureOptions').hidden=$('videoOutcome').value!=='goal';
 if($('videoOutcome').value!=='goal'){$('videoMeasureOptions').open=false;$('videoCrossing').checked=false;goalBox=[];if(mode==='goal')mode='';$('markGoal').textContent='Mark goal corners'}
 confirmChanged();showVideoMetrics();drawClip();
});
for(const id of ['videoDistance','videoCrossing','videoStandard'])$(id).addEventListener('input',()=>{if(id==='videoDistance')$('videoCrossing').checked=false;confirmChanged();showVideoMetrics()});
$('saveVideoTrial').addEventListener('click',()=>{
 const m=videoMeasurements(),a=start(),b=finish();
 if(!loaded||busy||stage!=='review'||mode==='goal'||mode==='correction'||Number($('age').value)<13||!a||!b||b.t-a.t<.08||b.t-a.t>5||!['goal','save','wall','miss','unscored'].includes(m.outcome)||!$('videoVerify').checked){
  $('reviewError').textContent='Choose the result and confirm your review.';return
 }
 const type=$('videoType').value,setup=$('videoSetup').value;
 if(!['casual','small-goal','empty-goal','keeper','no-goal','reference'].includes(setup)||(setup==='no-goal'&&m.outcome!=='unscored')){$('reviewError').textContent='Choose a valid practice setup and result.';return}
 const standard=type==='free-kick'&&setup==='reference'&&$('videoStandard').checked&&m.outcome!=='unscored',id=makeId(),profile=trialProfile();
 if(setup==='reference'&&!standard){$('reviewError').textContent='Confirm the match-style setup and result, or choose casual practice.';return}
 // The confirmed outcome calibrates comparable trials. The estimated path is
 // never saved or used as a probability label; speed and placement are optional.
 roadmap.videos.push({id,date:dailyKey(),type,...m,standard,setup});if(roadmap.videos.length>500)roadmap.videos.shift();
 if(standard){roadmap.trials.push({id,date:dailyKey(),source:'video',standard:true,setup:'reference',profile,attempts:1,goals:m.outcome==='goal'?1:0});if(roadmap.trials.length>1000)roadmap.trials.shift();applyMatchingTrials(roadmap.trials.at(-1))}
 const saved=saveRoadmap();renderTrials();if(typeof queueAccountAutosave==='function')queueAccountAutosave();
 resetClip();$('videoFile').value='';$('videoStatus').textContent=standard?'Shot saved. Odds updated; include misses.':'Shot saved in My Progress.';if(saved===false)$('videoStatus').textContent='Shot saved for this visit only. Storage unavailable.';$('videoStatus').scrollIntoView({block:'nearest',behavior:'instant'});
});
$('resetVideo').addEventListener('click',()=>{resetClip();$('videoFile').value='';$('videoStatus').textContent='Choose another clip.'});
function updateDrill(){const fk=$('videoType').value==='free-kick';$('videoReferenceOption').disabled=!fk;if(!fk&&$('videoSetup').value==='reference')$('videoSetup').value='casual';updateVideoSetup()}
function updateVideoSetup(){
 const reference=$('videoType').value==='free-kick'&&$('videoSetup').value==='reference';
 $('videoStandard').disabled=!reference;$('videoStandardLabel').hidden=!reference;$('videoStandard').checked=false;
 $('videoOutcome').disabled=$('videoSetup').value==='no-goal';
 if($('videoSetup').value==='no-goal'){$('videoOutcome').value='unscored';$('videoMeasureOptions').hidden=true;$('videoMeasureOptions').open=false;goalBox=[];if(mode==='goal')mode='';$('markGoal').textContent='Mark goal corners';$('videoCrossing').checked=false}
 confirmChanged();showVideoMetrics();
}
$('videoSetup').addEventListener('change',updateVideoSetup);
$('videoType').addEventListener('change',updateDrill);
window.syncVideoAccess=function(active){
 const eligible=Number($('age').value)>=13;$('videoFile').disabled=!eligible;
 if(!active||!eligible){$('videoDrop').classList.remove('is-over');resetClip();$('videoFile').value=''}
 if(!eligible)$('videoStatus').textContent='Ages 10–12: manual trials only. Video is 13+.';
 else if($('videoStatus').textContent.startsWith('Ages 10–12'))$('videoStatus').textContent='';
 updateDrill();
};
window.addEventListener('pagehide',()=>{resetClip()});
})();
