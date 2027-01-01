import fs from 'node:fs';
import vm from 'node:vm';
import * as ort from 'onnxruntime-web/wasm';
import {prepareBallInput,decodeBallOutput,SIDE} from '../../web/ball-detector-core.js';
const src=fs.readFileSync('web/video-trials.js','utf8');
const prefix=src.slice(0,src.indexOf('(()=>{'));
const h=vm.runInNewContext(prefix+';({cropBallFrame,selectYoloBall,selectContextBall})',{Uint8ClampedArray});
const root=(process.argv[3]||'.cache/vision-public/benchmark').replace(/\/$/,'')+'/',split=process.argv[2];
if(!['train','val'].includes(split))throw Error('Use train or val as the first argument');
const data=JSON.parse(fs.readFileSync(root+split+'.json'));
ort.env.wasm.numThreads=1;
const session=await ort.InferenceSession.create(fs.readFileSync('public/vision-assets/yolox_nano.onnx'),{executionProviders:['wasm']});
async function infer(frame,guide,pred,impl,wide=false) {
  const crop=impl.cropBallFrame(frame,guide,pred,wide),meta=prepareBallInput(crop),before=performance.now();
  const res=await session.run({images:new ort.Tensor('float32',meta.input,[1,3,SIDE,SIDE])});
  const hit=(wide?impl.selectContextBall:impl.selectYoloBall)(decodeBallOutput(res.output.data,meta),crop,guide,pred);
  return {hit,ms:performance.now()-before,crop:crop.width};
}
const results=[];
for (const r of data) {
 const frame={width:r.width,height:r.height,data:new Uint8ClampedArray(fs.readFileSync(root+r.frame))};
 const base=await infer(frame,r.guide,r.pred,h);
 const extra=!base.hit?await infer(frame,r.guide,r.pred,h,true):null;
 const candidate={...base,hit:base.hit||extra?.hit||null,ms:base.ms+(extra?.ms||0)};
 const score=o=>{
 const p=o.hit,dist=p&&r.balls.length?Math.min(...r.balls.map(b=>Math.hypot(p.x-b.x,p.y-b.y))):null;
 const correct=!!p&&r.balls.some(b=>Math.hypot(p.x-b.x,p.y-b.y)<=Math.max(6,Math.sqrt(b.w*b.h)/2));return {...o,correct,dist};};
 results.push({id:r.id,balls:r.balls,guide:r.guide,base:score(base),candidate:score(candidate)});
 if(results.length%10===0)console.log('PROGRESS',split,results.length,'/',data.length);
}
await session.release();
function summary(key,rows){
 const pos=rows.filter(r=>r.balls.length),neg=rows.filter(r=>!r.balls.length),hits=rows.filter(r=>r[key].hit);
 const truepos=pos.filter(r=>r[key].correct),wrongpos=pos.filter(r=>r[key].hit&&!r[key].correct),falsepos=neg.filter(r=>r[key].hit);
 return {frames:rows.length,positive:pos.length,negative:neg.length,correct:truepos.length,wrongPositive:wrongpos.length,falsePositive: falsepos.length,missed:pos.length-truepos.length-wrongpos.length,precision:hits.length?truepos.length/hits.length:null,recall:pos.length?truepos.length/pos.length:null,meanError: truepos.length?truepos.reduce((a,r)=>a+r[key].dist,0)/truepos.length:null,meanMs:rows.reduce((a,r)=>a+r[key].ms,0)/rows.length}
}
const output={split,metrics:{baseline:summary('base',results),candidate:summary('candidate',results),smallBaseline:summary('base',results.filter(r=>r.guide.size<=8)),smallCandidate:summary('candidate',results.filter(r=>r.guide.size<=8))},results};
fs.writeFileSync(root+split+'-gated-context-results.json',JSON.stringify(output,null,2));console.log(JSON.stringify(output.metrics,null,2));
