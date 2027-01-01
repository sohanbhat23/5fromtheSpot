// Dedicated, same-origin worker; video frame crops never leave this device.
import * as ort from './vision-assets/ort.wasm.min.mjs';
import {prepareBallInput,decodeBallOutput,SIDE} from './ball-detector-core.js';
ort.env.wasm.numThreads=1; // No cross-origin isolation or extra worker needed.
ort.env.wasm.proxy=false;
ort.env.wasm.wasmPaths=new URL('./vision-assets/',self.location.href).href;
let session;
self.onmessage=async ({data:msg})=>{
 const id=msg?.id;
 try{
  if(msg.type==='init'){
   session??=await ort.InferenceSession.create(new URL('./vision-assets/yolox_nano.onnx',self.location.href).href,{executionProviders:['wasm'],graphOptimizationLevel:'all'});
   if(session.inputNames[0]!=='images'||session.outputNames[0]!=='output')throw Error('Unsupported model');
   self.postMessage({id,ready:true});return;
  }
  if(msg.type!=='detect'||!session)throw Error('Detector not ready');
  const meta=prepareBallInput(msg.frame);
  const result=await session.run({images:new ort.Tensor('float32',meta.input,[1,3,SIDE,SIDE])});
  const output=result.output;
  if(output.dims.join(',')!=='1,3549,85')throw Error('Unexpected model shape');
  self.postMessage({id,balls:decodeBallOutput(output.data,meta)});
 }catch{self.postMessage({id,error:true})}
};
