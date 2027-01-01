import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as ort from 'onnxruntime-web/wasm';
import {prepareBallInput,decodeBallOutput,ROWS,CHANNELS,SIDE} from '../web/ball-detector-core.js';
const source=readFileSync('web/video-trials.js','utf8');
const cv=vm.runInNewContext(source.slice(0,source.indexOf('(()=>{'))+';({cropBallFrame,selectYoloBall,selectContextBall})',{Uint8ClampedArray});
const pixels=new Uint8ClampedArray(100*200*4);
for(let i=0;i<pixels.length;i+=4){pixels[i]=25;pixels[i+1]=50;pixels[i+2]=75;pixels[i+3]=255}
const prep=prepareBallInput({data:pixels,width:100,height:200});
assert.equal(prep.input[0],75);assert.equal(prep.input[SIDE*SIDE],50);assert.equal(prep.input[2*SIDE*SIDE],25);assert.equal(prep.input[400],114);
assert.throws(()=>prepareBallInput({width:100,height:200,data:[]}));
const data=new Float32Array(ROWS*CHANNELS);
const seed=(gx,gy,{x=.5,y=.5,w=2,h=2,score=.8,cls=32}={})=>{
 const i=(gy*52+gx)*CHANNELS;data.set([x,y,Math.log(w),Math.log(h),1],i);data[i+5+cls]=score;
};
seed(10,10);seed(11,10,{x:-.45,score:.7}); // overlapping box
seed(15,15,{cls:0}); // person, not sports ball
seed(18,12,{score:.1});seed(50,41); // low-confidence and letterbox padding
const det=decodeBallOutput(data,prep);
assert.equal(det.length,1);assert(Math.abs(det[0].x-84/2.08)<.001);assert.equal(det[0].score,data[(10*52+10)*CHANNELS+37]);
assert.throws(()=>decodeBallOutput(new Float32Array(1),prep));
const frame={width:400,height:300,data:new Uint8ClampedArray(400*300*4)},guide={x:195,y:140,size:8},pred={x:200,y:140};
const crop=cv.cropBallFrame(frame,guide,pred);
const ball={x:guide.x-crop.x,y:guide.y-crop.y,w:16,h:16,score:.8};
assert.equal(cv.selectYoloBall([ball],crop,guide,pred).x,guide.x);
assert.equal(cv.selectYoloBall([{...ball,w:200,h:200}],crop,guide,pred),null);
assert.equal(cv.selectYoloBall([{...ball,score:NaN}],crop,guide,pred),null);
assert.equal(cv.selectYoloBall([{...ball,score:.2}],crop,guide,pred),null);
assert.equal(cv.selectYoloBall([ball,{...ball,x:ball.x+20,score:.82}],crop,guide,pred),null);
const contextCrop=cv.cropBallFrame(frame,guide,pred,true);
assert(contextCrop.width>crop.width);
const contextBall={...ball,x:guide.x-contextCrop.x,y:guide.y-contextCrop.y};
assert.equal(cv.selectContextBall([contextBall],contextCrop,guide,pred).x,guide.x);
assert.equal(cv.selectContextBall([{...contextBall,score:.28}],contextCrop,guide,pred),null);
assert.equal(cv.selectContextBall([{...contextBall,x:contextBall.x+39}],contextCrop,guide,pred),null);
assert.equal(cv.selectContextBall([{...contextBall,w:5,h:5}],contextCrop,guide,pred),null);
const edge=cv.cropBallFrame(frame,{x:0,y:0,size:4},{x:0,y:0});assert.equal(edge.x,0);assert.equal(edge.y,0);
assert.equal(edge.data.length,edge.width*edge.height*4);
// Real, hash-pinned weights run in exactly the same WASM runtime used by
// the browser. A uniform blank frame must not become a confident ball.
ort.env.wasm.numThreads=1;
const sess=await ort.InferenceSession.create(readFileSync('public/vision-assets/yolox_nano.onnx'),{executionProviders:['wasm']});
assert.deepEqual(sess.inputNames,['images']);assert.deepEqual(sess.outputNames,['output']);
const blank=prepareBallInput({width:100,height:200,data:new Uint8ClampedArray(100*200*4).fill(114)});
const output=await sess.run({images:new ort.Tensor('float32',blank.input,[1,3,SIDE,SIDE])});
assert.deepEqual(output.output.dims,[1,ROWS,CHANNELS]);assert.equal(decodeBallOutput(output.output.data,blank).length,0);
await sess.release();
console.log('PASS: real YOLOX-Nano WASM inference, BGR/letterbox, COCO class filtering, NMS, crop remapping, ambiguity checks and blank frame rejection.');
