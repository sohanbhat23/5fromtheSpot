/* A finite, responsive SVG logo sequence. The actual chosen image is the last frame. */
(()=>{
 const el=id=>document.getElementById(id),root=el('introMark');
 if(!root||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const trace=el('introTrace'),five=el('introFive'),exact=el('introExact'),player=el('introAthlete'),ball=el('introBall');
 const clamp01=x=>Math.max(0,Math.min(1,x)),ease=x=>{x=clamp01(x);return x*x*(3-2*x)},lerp=(a,b,t)=>a+(b-a)*t;
 // Coordinates are in the same space as the selected artwork, relative to the hip.
 // head, shoulder, back elbow/hand, lead elbow/hand, kicking knee/ankle/toe, support knee/ankle/toe.
 const poses=[
  [[17,-82],[6,-59],[-22,-44],[-43,-18],[34,-46],[48,-65],[40,-12],[58,38],[73,44],[-28,28],[-63,53],[-78,54]],
  [[17,-82],[6,-59],[-34,-49],[-55,-39],[35,-34],[53,-19],[-21,44],[-28,79],[-13,82],[35,9],[56,35],[70,40]],
  [[18,-82],[7,-59],[-24,-30],[-7,-17],[33,-43],[48,-61],[32,-15],[52,27],[69,32],[-27,41],[-44,77],[-60,78]],
  [[19,-81],[7,-57],[-37,-52],[-62,-36],[31,-31],[53,-22],[-16,42],[-26,77],[-11,79],[34,9],[57,37],[71,40]],
  [[25,-82],[10,-57],[-42,-51],[-68,-30],[39,-39],[66,-28],[-35,14],[-51,52],[-63,55],[21,37],[-1,76],[-13,79]],
  [[37,-81],[22,-60],[-40,-50],[-72,-31],[49,-38],[91,-27],[46,-22],[112,-25],[135,-29],[12,43],[-24,80],[-32,83]],
  [[47,-82],[34,-59],[-39,-53],[-73,-29],[59,-38],[101,-28],[64,-1],[129,10],[147,3],[13,40],[-24,80],[-31,84]],
  [[23,-82],[13,-57],[-41,-50],[-66,-28],[37,-40],[72,-31],[69,48],[115,76],[126,77],[7,44],[-18,80],[-31,82]]
 ];
 // Determine the actual on-screen left edge in SVG coordinates. The mark itself
 // remains its original centered size; only the runner travels across the stage.
 const svg=root.querySelector?.('svg'),box=svg?.getBoundingClientRect?.(),stage=el('startPage')?.getBoundingClientRect?.();
 const scale=box?Math.min(box.width/552,box.height/392):1;
 const svgLeft=box?box.left+(box.width-552*scale)/2:0;
 const entry=stage&&scale>0?-110+(stage.left-svgLeft)/scale-65:-310;
 // Fast alternating sprint poses, then plant, strike, follow through and finish.
 const frames=[];
 for(let i=0;i<=8;i++){const u=i/8;frames.push([u*.96,lerp(entry,61,u),235-(i%2)*11,i%4])}
 frames.push([1.10,89,232,4],[1.25,100,232,7],[1.43,113,230,5],[1.66,113,230,6],[2.13,113,230,6]);
 const point=(a,x,y)=>[a[0]+x,a[1]+y];
 // Rounded, tapered organic outlines rather than straight polygon joins.
 function path(points){const mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2],xy=p=>p.map(n=>n.toFixed(2)).join(' ');let d='M'+xy(mid(points.at(-1),points[0]));for(let i=0;i<points.length;i++)d+='Q'+xy(points[i])+' '+xy(mid(points[i],points[(i+1)%points.length]));return d+'Z'}
 function strip(points,widths){const left=[],right=[];for(let i=0;i<points.length;i++){let a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)],dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1,w=widths[i]/2;left.push([points[i][0]-dy/l*w,points[i][1]+dx/l*w]);right.push([points[i][0]+dy/l*w,points[i][1]-dx/l*w])}return path(left.concat(right.reverse()))}
 function setPath(id,d){el(id).setAttribute('d',d)}
 function draw(t){
  let i=0;while(i<frames.length-2&&t>frames[i+1][0])i++;
  const a=frames[i],b=frames[i+1],u=clamp01((t-a[0])/(b[0]-a[0])),v=ease(u),x=lerp(a[1],b[1],u),y=lerp(a[2],b[2],v);
  const p=poses[a[3]].map((q,j)=>point([lerp(q[0],poses[b[3]][j][0],v),lerp(q[1],poses[b[3]][j][1],v)],x,y));
  const [head,shoulder,be,bh,fe,fh,kk,ka,kt,pk,pa,pt]=p,hip=[x,y];
  el('introHead').setAttribute('cx',head[0]);el('introHead').setAttribute('cy',head[1]);
  setPath('introBackArm',strip([shoulder,be,bh],[14,10,3]));setPath('introFrontArm',strip([shoulder,fe,fh],[13,10,3]));
  setPath('introTorso',strip([shoulder,hip],[32,42]));setPath('introKick',strip([hip,kk,ka],[40,29,10]));setPath('introBoot',strip([ka,kt],[12,4]));setPath('introPlant',strip([hip,pk,pa,pt],[30,21,12,2]));
  let f=ease((t-1.25)/.40),flight=clamp01((t-1.25)/.40),bx=lerp(241,280,f),by=lerp(309,233,f)-48*Math.sin(Math.PI*flight);ball.setAttribute('transform','translate('+bx+' '+by+') rotate('+(-185*flight)+')');
  const formed=ease((t-.85)/.70);five.style.opacity=String(formed);five.style.transformOrigin='166px 201px';five.style.transform='scale('+lerp(.93,1,formed)+')';
  // The vector drawing is a transition only; fade to the exact supplied logo.
  const fader=ease((t-1.48)/.42);trace.style.opacity=String(1-fader);exact.style.opacity=String(fader);
  exact.style.filter='brightness('+(1+.17*Math.sin(Math.PI*clamp01((t-1.65)/.46)))+')';
 }
 let start,finished=false;
 document.body.classList.add('intro-playing');
 draw(0);
 function finish(){finished=true;trace.style.opacity='0';exact.style.opacity='1';exact.style.filter='none';document.body.classList.remove('intro-playing')}
 window.addEventListener('five:enter',finish,{once:true});
 function tick(now){if(finished)return;if(start===undefined)start=now;const t=(now-start)/1000;if(!document.body.classList.contains('on-start')||t>=2.16){finish();return}draw(t);if(t>=1.92)document.body.classList.remove('intro-playing');requestAnimationFrame(tick)}
 requestAnimationFrame(tick);
 // Fallback if animation frames are interrupted.
 setTimeout(finish,2600);
})();
