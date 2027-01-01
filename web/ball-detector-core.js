// YOLOX-Nano official COCO ONNX release, 416x416 BGR float32 input.
// Reference: https://github.com/Megvii-BaseDetection/YOLOX/tree/main/demo/ONNXRuntime
export const SIDE=416, ROWS=3549, CHANNELS=85, BALL_CLASS=32;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
// Letterbox the anchor-guided crop. Use bilinear interpolation and the
// upstream model's unnormalized BGR values, with 114 padding.
export function prepareBallInput(frame){
 const {width:w,height:h,data}=frame;
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w*h>1e6||data?.length!==w*h*4)throw Error('Invalid frame');
 const scale=Math.min(SIDE/w,SIDE/h),nw=Math.max(1,Math.floor(w*scale)),nh=Math.max(1,Math.floor(h*scale)),plane=SIDE*SIDE;
 const input=new Float32Array(plane*3);input.fill(114);
 for(let y=0;y<nh;y++){
  const sy=clamp((y+.5)*h/nh-.5,0,h-1),y0=Math.floor(sy),y1=Math.min(h-1,y0+1),fy=sy-y0;
  for(let x=0;x<nw;x++){
   const sx=clamp((x+.5)*w/nw-.5,0,w-1),x0=Math.floor(sx),x1=Math.min(w-1,x0+1),fx=sx-x0;
   const a=(y0*w+x0)*4,b=(y0*w+x1)*4,c=(y1*w+x0)*4,d=(y1*w+x1)*4;
   for(let k=0;k<3;k++){const ch=2-k;input[k*plane+y*SIDE+x]=(data[a+ch]*(1-fx)+data[b+ch]*fx)*(1-fy)+(data[c+ch]*(1-fx)+data[d+ch]*fx)*fy}
  }
 }
 return {input,scaleX:nw/w,scaleY:nh/h,width:w,height:h};
}
function overlap(a,b){
 const i=Math.max(0,Math.min(a.x+a.w/2,b.x+b.w/2)-Math.max(a.x-a.w/2,b.x-b.w/2))*Math.max(0,Math.min(a.y+a.h/2,b.y+b.h/2)-Math.max(a.y-a.h/2,b.y-b.h/2));
 return i/(a.w*a.h+b.w*b.h-i);
}
// The upstream release exports grid offsets (not final corners); decode
// strides 8/16/32. Ignore every COCO class except sports ball.
export function decodeBallOutput(data,meta,threshold=.25){
 if(data?.length!==ROWS*CHANNELS)throw Error('Unexpected YOLOX output');
 const {width,height,scaleX,scaleY}=meta,found=[];let row=0;
 for(const stride of [8,16,32]){
  const grid=SIDE/stride;
  for(let gy=0;gy<grid;gy++)for(let gx=0;gx<grid;gx++,row++){
   const k=row*CHANNELS,objectness=data[k+4],ball=data[k+5+BALL_CLASS],score=objectness*ball;
   if(!Number.isFinite(score)||score<threshold||score>1||objectness<0||objectness>1||ball<0||ball>1)continue;
   const x=(data[k]+gx)*stride/scaleX,y=(data[k+1]+gy)*stride/scaleY,w=Math.exp(data[k+2])*stride/scaleX,h=Math.exp(data[k+3])*stride/scaleY;
   if(![x,y,w,h].every(Number.isFinite)||x<0||y<0||x>=width||y>=height||w<2||h<2||w>width||h>height||w/h<.35||w/h>2.85)continue;
   found.push({x,y,w,h,score});
  }
 }
 // Same-class non-max suppression; keep only the best few candidates.
 found.sort((a,b)=>b.score-a.score);
 const kept=[];for(const item of found){if(kept.every(p=>overlap(p,item)<.45)){kept.push(item);if(kept.length===8)break}}
 return kept;
}
