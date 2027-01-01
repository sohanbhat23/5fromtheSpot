import {createHash} from 'node:crypto';
import {readFileSync,copyFileSync,mkdirSync,renameSync,rmSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const MODEL='yolox_nano.onnx';
const HASH='c789161ed43c8269fcd4e67c67eeeb4e80c622da2eb296a20bc6007bd18a0b7d';
const URL='https://github.com/Megvii-BaseDetection/YOLOX/releases/download/0.1.1rc0/'+MODEL;
const cache='.cache/vision/'+MODEL,root='public/vision-assets/';
const verified=path=>{try{return createHash('sha256').update(readFileSync(path)).digest('hex')===HASH}catch{return false}};
export function prepareVisionAssets(){
 mkdirSync('.cache/vision',{recursive:true});
 if(!verified(cache)){
  const temp=cache+'.download';
  try{
   execFileSync('curl',['--fail','--silent','--show-error','--location','--max-time','90','--max-filesize','5000000','--proto','=https','--proto-redir','=https',URL,'--output',temp],{stdio:'inherit'});
   if(!verified(temp))throw Error('YOLOX model checksum mismatch');
   renameSync(temp,cache);
  }finally{rmSync(temp,{force:true})}
 }
 mkdirSync(root,{recursive:true});
 copyFileSync(cache,root+MODEL);
 for(const name of ['ort.wasm.min.mjs','ort-wasm-simd-threaded.mjs','ort-wasm-simd-threaded.wasm'])copyFileSync('node_modules/onnxruntime-web/dist/'+name,root+name);
 for(const name of ['YOLOX.txt','ONNX-Runtime.txt'])copyFileSync('docs/licenses/'+name,root+name);
 console.log('Prepared pinned YOLOX-Nano and ONNX Runtime Web assets (lazy-loaded only for video analysis).');
}
