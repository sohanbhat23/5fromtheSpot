'use strict';
// Browser-local template tracking. The user verifies the endpoint and outcome;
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
function reliableTrack(errors,confidence){return errors.length>0&&errors.length===confidence.length&&errors.every(Number.isFinite)&&confidence.every(Number.isFinite)&&errors.reduce((a,b)=>a+b,0)/errors.length<35&&confidence.filter(x=>x>.3).length>=confidence.length*.65}
function patch(frame,x,y){const a=[];for(let j=-4;j<=4;j+=2)for(let i=-4;i<=4;i+=2){const k=(Math.max(0,Math.min(frame.height-1,y+j))*frame.width+Math.max(0,Math.min(frame.width-1,x+i)))*4;a.push(frame.data[k],frame.data[k+1],frame.data[k+2])}return a}
function trackPatch(frame,template,prior,predicted,adaptive=template){
 const px=Math.round(predicted.x),py=Math.round(predicted.y);let best={cost:Infinity,error:Infinity,x:prior.x,y:prior.y},candidates=[];
 const sample=patch;
 function score(x,y){const current=sample(frame,x,y);let e0=0,e1=0;for(let i=0;i<current.length;i++){e0+=Math.abs(current[i]-template[i]);e1+=Math.abs(current[i]-adaptive[i])}const error=(.65*e0+.35*e1)/current.length;return {x,y,error,cost:error+.065*Math.hypot(x-px,y-py)}}
 function search(cx,cy,r,step){for(let y=Math.max(4,cy-r);y<=Math.min(frame.height-5,cy+r);y+=step)for(let x=Math.max(4,cx-r);x<=Math.min(frame.width-5,cx+r);x+=step){const v=score(x,y);if(step>1)candidates.push(v);if(v.cost<best.cost)best=v}}
 search(px,py,65,3);search(best.x,best.y,4,1);
 const alternate=candidates.filter(v=>Math.hypot(v.x-best.x,v.y-best.y)>12).reduce((a,v)=>Math.min(a,v.cost),Infinity);
 best.confidence=Math.max(0,Math.min(1,(alternate-best.cost)/18))*Math.max(0,1-best.error/65);
 return best;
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
let objectUrl=null,openTimer=null,epoch=0,start=null,end=null,endpoint=null,goalBox=[],trace=[],mode='',busy=false,loaded=false,needsCorrection=true;
const vnote=t=>{$('trackHint').textContent=t};
function drawClip(){if(!loaded||clip.readyState<2)return;rctx.drawImage(clip,0,0,raw.width,raw.height);ctx.drawImage(raw,0,0);if(trace.length){ctx.strokeStyle='#16e9e3';ctx.lineWidth=2;ctx.beginPath();trace.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.stroke()}if(mode==='goal'||goalBox.length===2){ctx.strokeStyle='#fff';ctx.lineWidth=2;if(goalBox.length===2)ctx.strokeRect(goalBox[0].x,goalBox[0].y,goalBox[1].x-goalBox[0].x,goalBox[1].y-goalBox[0].y);else if(goalBox.length===1)ctx.strokeRect(goalBox[0].x-4,goalBox[0].y-4,8,8)}const p=endpoint||start;if(p){ctx.strokeStyle='#19e8f4';ctx.lineWidth=2;ctx.beginPath();ctx.arc(p.x,p.y,7,0,2*Math.PI);ctx.stroke()}$('videoTime').textContent=clip.currentTime.toFixed(2)+' s'}
function seek(t){return new Promise((resolve,reject)=>{if(Math.abs(clip.currentTime-t)<.005&&clip.readyState>=2){resolve();return}const cleanup=()=>{clearTimeout(timer);clip.removeEventListener('seeked',done);clip.removeEventListener('error',failed)};const done=()=>{cleanup();resolve()};const failed=()=>{cleanup();reject(Error('Cannot decode this frame'))};const timer=setTimeout(failed,3500);clip.addEventListener('seeked',done);clip.addEventListener('error',failed);clip.currentTime=t})}
function enableTrack(){$('trackBall').disabled=busy||!start||end==null||end-start.t<.08||end-start.t>5}
function resetClip(){clearTimeout(openTimer);openTimer=null;epoch++;busy=false;loaded=false;needsCorrection=true;start=null;end=null;endpoint=null;goalBox=[];trace=[];mode='';clip.removeAttribute('src');clip.load();if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=null;$('videoEditor').hidden=true;$('videoScrub').disabled=false;$('trackReview').hidden=true;$('videoVerify').checked=false;$('videoCrossing').checked=false;$('videoStandard').checked=false;$('videoDistance').value='';$('videoOutcome').value='';$('cancelTrack').hidden=true;enableTrack()}
async function openVideo(file){resetClip();if(!file)return;const run=epoch;
 if(Number($('age').value)<13||!validVideoFile(file)){$('videoFile').value='';$('videoStatus').textContent='Choose an MP4, MOV or WebM under 100 MB (ages 13+).';return}
 $('videoStatus').textContent='Checking clip…';const valid=await validVideoSignature(file);if(run!==epoch)return;
 if(!valid){$('videoFile').value='';$('videoStatus').textContent='Unsupported video. Use MP4, MOV or WebM.';return}
 objectUrl=URL.createObjectURL(file);clip.src=objectUrl;$('videoStatus').textContent='Opening clip…';
 openTimer=setTimeout(()=>{if(run!==epoch||loaded)return;resetClip();$('videoFile').value='';$('videoStatus').textContent='Opening timed out. Try a shorter MP4.'},8000);
}
bindVideoSelection($('videoFile'),$('videoDrop'),()=>!$('studyPage').hidden&&!$('videoFile').disabled&&Number($('age').value)>=13,openVideo,message=>{$('videoStatus').textContent=message});
clip.addEventListener('loadeddata',()=>{if(!objectUrl)return;clearTimeout(openTimer);openTimer=null;if(!validClipMetadata(clip.duration,clip.videoWidth,clip.videoHeight)){resetClip();$('videoFile').value='';$('videoStatus').textContent='Use a readable clip, max 30 seconds and 4K.';return}const scale=Math.min(1,640/clip.videoWidth,480/clip.videoHeight);screen.width=raw.width=Math.round(clip.videoWidth*scale);screen.height=raw.height=Math.round(clip.videoHeight*scale);loaded=true;$('videoScrub').max=clip.duration;$('videoScrub').value=0;$('videoEditor').hidden=false;$('videoStatus').textContent='Clip ready. Mark the ball.';drawClip()});
clip.addEventListener('error',()=>{if(objectUrl){resetClip();$('videoFile').value='';$('videoStatus').textContent='Could not read video. Try MP4.'}});
clip.addEventListener('seeked',()=>{if(!busy)drawClip()});
$('videoScrub').addEventListener('input',()=>{if(loaded&&!busy){clip.currentTime=Number($('videoScrub').value);$('videoVerify').checked=false}});
$('markStart').addEventListener('click',()=>{if(!busy){mode='start';vnote('Click the ball at impact.')}});
$('markEnd').addEventListener('click',()=>{if(busy||!loaded||clip.seeking)return;const t=clip.currentTime;if(!start||t-start.t<.08||t-start.t>5){vnote('Choose a frame 0.08–5 seconds after the kick.');return}end=t;endpoint=null;needsCorrection=true;$('videoVerify').checked=false;trace=[];goalBox=[];$('trackReview').hidden=true;vnote('End frame set. Track the ball.');enableTrack()});
screen.addEventListener('pointerdown',e=>{if(!mode||busy||!loaded||clip.seeking)return;const b=screen.getBoundingClientRect(),p={x:Math.max(0,Math.min(screen.width-1,Math.round((e.clientX-b.left)*screen.width/b.width))),y:Math.max(0,Math.min(screen.height-1,Math.round((e.clientY-b.top)*screen.height/b.height)))};if(mode==='start'){drawClip();start={...p,t:clip.currentTime,template:patch(rctx.getImageData(0,0,raw.width,raw.height),p.x,p.y)};end=null;endpoint=null;trace=[];goalBox=[];$('trackReview').hidden=true;mode='';vnote('Ball marked. Select the end frame.')}else if(mode==='endpoint'){if(Math.abs(clip.currentTime-end)>.05){vnote('Return to the end frame to correct placement.');return}endpoint=p;needsCorrection=false;mode='';vnote('Endpoint corrected.')}else if(mode==='goal'){if(Math.abs(clip.currentTime-end)>.05){vnote('Return to the end frame to mark the goal.');return}goalBox.push(p);if(goalBox.length===2){mode='';vnote('Goal corners marked.')}else vnote('Now click the bottom-right goal corner.')} $('videoVerify').checked=false;enableTrack();drawClip();showVideoMetrics()});
$('trackBall').addEventListener('click',async()=>{if(!start||end==null||busy)return;const run=++epoch,deadline=performance.now()+20000;busy=true;mode='';endpoint=null;needsCorrection=true;$('videoVerify').checked=false;$('trackReview').hidden=true;$('cancelTrack').hidden=false;$('videoScrub').disabled=true;enableTrack();trace=[{x:start.x,y:start.y}];let previous=trace[0],velocity={x:0,y:0},errors=[],confidence=[],adaptive=start.template.slice();const count=Math.min(75,Math.max(2,Math.ceil((end-start.t)*15)));try{for(let i=1;i<=count;i++){if(run!==epoch)return;if(performance.now()>deadline)throw Error('Tracking time exceeded');await seek(start.t+(end-start.t)*i/count);if(run!==epoch)return;rctx.drawImage(clip,0,0,raw.width,raw.height);const pred={x:Math.min(raw.width-5,Math.max(4,previous.x+velocity.x)),y:Math.min(raw.height-5,Math.max(4,previous.y+velocity.y))},next=trackPatch(rctx.getImageData(0,0,raw.width,raw.height),start.template,previous,pred,adaptive);if(next.confidence>.55&&next.error<28){const observed=patch(rctx.getImageData(0,0,raw.width,raw.height),next.x,next.y);adaptive=adaptive.map((v,j)=>.8*v+.2*observed[j])}velocity={x:.65*(next.x-previous.x)+.35*velocity.x,y:.65*(next.y-previous.y)+.35*velocity.y};previous=next;trace.push(next);errors.push(next.error);confidence.push(next.confidence);vnote('Tracking frame '+i+' of '+count);drawClip();await new Promise(r=>setTimeout(r,0))}endpoint={x:previous.x,y:previous.y};$('trackQuality').textContent=(needsCorrection=!reliableTrack(errors,confidence))?'Tracking uncertain. Correct the endpoint.':'Ball path estimated. Check the endpoint.'}catch(e){if(run!==epoch)return;endpoint=null;$('trackQuality').textContent='Tracking failed. Mark the endpoint manually.'}finally{if(run===epoch){busy=false;$('cancelTrack').hidden=true;$('videoScrub').disabled=false;$('videoScrub').value=end;try{await seek(end)}catch{}if(run!==epoch)return;$('trackReview').hidden=false;vnote('Review the path and outcome.');enableTrack();drawClip();showVideoMetrics()}}});
$('cancelTrack').addEventListener('click',()=>{epoch++;busy=false;endpoint=null;needsCorrection=true;trace=[];$('videoVerify').checked=false;$('trackReview').hidden=true;$('videoScrub').disabled=false;$('cancelTrack').hidden=true;enableTrack();vnote('Tracking canceled.')});
$('markEndpoint').addEventListener('click',async()=>{const run=epoch;try{await seek(end);if(run!==epoch||!loaded)return;mode='endpoint';vnote('Click the actual ball endpoint.')}catch{vnote('Unable to show the end frame.')}});
$('markGoal').addEventListener('click',async()=>{const run=epoch;try{await seek(end);if(run!==epoch||!loaded)return;goalBox=[];mode='goal';vnote('Click the top-left corner of the visible goal.')}catch{vnote('Unable to show the end frame.')}});
function videoMeasurements(){const outcome=$('videoOutcome').value,dist=Number($('videoDistance').value),speed=$('videoCrossing').checked&&outcome==='goal'&&endpoint?flightSpeed(dist,end-start?.t):null,zone=outcome==='goal'?goalZone(endpoint,goalBox):null;return {outcome,speed,zone}}
function showVideoMetrics(){const m=videoMeasurements(),root=$('videoMetrics');root.replaceChildren();progressMetric(root,'Placement',m.zone||'—','Verified goal area');progressMetric(root,'Flight speed',m.speed==null?'—':Math.round(m.speed)+' km/h','Average flight speed, not radar speed')}
for(const id of ['videoOutcome','videoDistance','videoCrossing','videoStandard'])$(id).addEventListener('input',()=>{$('videoVerify').checked=false;showVideoMetrics()});
$('saveVideoTrial').addEventListener('click',()=>{const m=videoMeasurements();if(!loaded||busy||Number($('age').value)<13||needsCorrection||!start||!Number.isFinite(end)||end-start.t<.08||end-start.t>5||!['goal','save','wall','miss'].includes(m.outcome)||!$('videoVerify').checked||!endpoint){$('videoStatus').textContent='Confirm placement, outcome and the review checkbox.';vnote('Review is incomplete.');return}const type=$('videoType').value,standard=type==='free-kick'&&$('videoStandard').checked,id=makeId(),profile=trialProfile();roadmap.videos.push({id,date:dailyKey(),type,...m,standard});if(roadmap.videos.length>500)roadmap.videos.shift();if(standard){roadmap.trials.push({id,date:dailyKey(),source:'video',profile,attempts:1,goals:m.outcome==='goal'?1:0});applyMatchingTrials(roadmap.trials.at(-1));renderTrials()}saveRoadmap();if(typeof queueAccountAutosave==='function')queueAccountAutosave();resetClip();$('videoFile').value='';$('videoStatus').textContent=standard?'Shot saved; prediction updated. Include misses.':'Shot saved in My progress. Drills and penalties stay separate.'});
$('resetVideo').addEventListener('click',()=>{resetClip();$('videoFile').value='';$('videoStatus').textContent='Choose another clip.'});
$('videoType').addEventListener('change',()=>{$('videoVerify').checked=false;$('videoStandard').checked=false;$('videoStandard').disabled=$('videoType').value!=='free-kick'});

window.syncVideoAccess=function(active){const eligible=Number($('age').value)>=13;$('videoFile').disabled=!eligible;if(!active||!eligible){$('videoDrop').classList.remove('is-over');resetClip();$('videoFile').value=''}if(!eligible)$('videoStatus').textContent='Ages 10–12: manual trials only. Video is 13+.';else if($('videoStatus').textContent.startsWith('Ages 10–12'))$('videoStatus').textContent='Choose a clip.';};
window.addEventListener('pagehide',()=>{resetClip()});
})();
