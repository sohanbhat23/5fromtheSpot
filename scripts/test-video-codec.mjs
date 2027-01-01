import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
const source=fs.readFileSync('web/video-trials.js','utf8');
const cv=vm.runInNewContext(source.slice(0,source.indexOf('(()=>{'))+';({ballTemplate,trackGuidedBall,shotGuide,tracePrediction})');
// Encode/decode controlled motion footage before evaluating the tracker. This
// is an offline codec fixture, not an independently labeled real football clip.
const w=640,h=360,n=20,size=w*h*4,fps=30;
const points=Array.from({length:n+1},(_,i)=>({x:Math.round(60+490*i/n),y:Math.round(268-155*i/n-45*Math.sin(Math.PI*i/n)),t:i/fps}));
const raw=Buffer.alloc(size*(n+1));
for(let i=0;i<=n;i++){
 const p=points[i],hidden=i>=9&&i<=11;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const k=i*size+(y*w+x)*4,noise=((x*17+y*11+i*3)%23)-11;
  let r=40+noise,g=100+noise,b=48+noise;
  if(Math.abs(y-(h*.72|0))<2||Math.abs(x-472)<2||Math.hypot(x-305,y-155)<4)r=g=b=225;
  // Elliptical edge/blur models a ball that changes its apparent size.
  const radius=4-1.5*i/n,dx=(x-p.x)/(radius*1.45),dy=(y-p.y)/radius;
  if(!hidden&&dx*dx+dy*dy<=1){r=234+noise;g=224+noise;b=210+noise}
  raw[k]=r;raw[k+1]=g;raw[k+2]=b;raw[k+3]=255;
 }
}
const maxBuffer=60*1024*1024;
function ffmpeg(args,input){
 const r=spawnSync('ffmpeg',['-hide_banner','-loglevel','error',...args],{input,maxBuffer});
 if(r.error||r.status!==0)throw Error(r.error?.message||r.stderr.toString());
 return r.stdout;
}
let samples=0,found=0,hiddenRejected=0,maxError=0;
for(const crf of [26,33]){
 const codec=ffmpeg(['-f','rawvideo','-pixel_format','rgba','-video_size',w+'x'+h,'-framerate',String(fps),'-i','pipe:0','-c:v','libx264','-pix_fmt','yuv420p','-preset','fast','-crf',String(crf),'-f','matroska','pipe:1'],raw);
 const decoded=ffmpeg(['-i','pipe:0','-f','rawvideo','-pix_fmt','rgba','pipe:1'],codec);
 assert.equal(decoded.length,size*(n+1));
 const frames=points.map((_,i)=>({width:w,height:h,data:new Uint8ClampedArray(decoded.buffer,decoded.byteOffset+size*i,size)}));
 const a={...points[0],template:cv.ballTemplate(frames[0],points[0])},b={...points[n],template:cv.ballTemplate(frames[n],points[n])};let last=a,older=null,oldGuide=a;
 for(let i=1;i<n;i++){
  const p=points[i],g=cv.shotGuide(a,b,p.t),pred=cv.tracePrediction(g,last,older,p.t),hit=cv.trackGuidedBall(frames[i],frames[i-1],g,pred,[a.template,b.template],Math.hypot(g.x-oldGuide.x,g.y-oldGuide.y));oldGuide=g;
  if(i>=9&&i<=11){assert(!hit||hit.confidence<.12,'False hit in hidden frame, CRF '+crf);hiddenRejected++;continue}
  samples++;if(hit&&hit.confidence>=.12){const error=Math.hypot(hit.x-p.x,hit.y-p.y);assert(error<=4,'Bad placement after compression: '+error);maxError=Math.max(maxError,error);found++;older=last;last={...hit,t:p.t}}
 }
}
assert(found>=samples*.85);
console.log('H.264 compressed synthetic footage:',found+'/'+samples,'visible samples,',hiddenRejected,'hidden rejected, max error',maxError.toFixed(2),'px.');
