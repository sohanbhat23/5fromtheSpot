/* SI-unit deterministic ball flight, informed by Bray & Kerwin (2003).
   This is a simplified, research-informed forward model; sliders do not measure spin. */
const BALL={mass:.43,radius:.11,air:1.225,cd:.275,cl:.26,g:9.81};
const ballK=BALL.air*Math.PI*BALL.radius**2/(2*BALL.mass);
const flightClamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const flightSigmoid=x=>1/(1+Math.exp(-x));
const flightCache=new Map();
function flightAcceleration(vx,vy,vz,curve){
 const v=Math.hypot(vx,vy,vz),side=.8*curve,top=Math.sqrt(1-side*side),lift=BALL.cl*(.4+.6*Math.abs(curve));
 return [ballK*v*(-BALL.cd*vx+lift*(top*vz-side*vy)),ballK*v*(-BALL.cd*vy+lift*side*vx),ballK*v*(-BALL.cd*vz-lift*top*vx)-BALL.g];
}
function flightTrace(D,sy,wallX,speed,elevation,azimuth,curve){
 let x=0,y=sy,z=BALL.radius,vx=speed*Math.cos(elevation)*Math.cos(azimuth),vy=speed*Math.cos(elevation)*Math.sin(azimuth),vz=speed*Math.sin(elevation),time=0,wallY=sy,wallZ=BALL.radius,goalY=sy,goalZ=BALL.radius,wallSeen=false,reached=false;
 const dt=.02;
 for(let step=0;step<250&&vx>.15;step++){
  const [ax,ay,az]=flightAcceleration(vx,vy,vz,curve);
  const [bx,by,bz]=flightAcceleration(vx+ax*dt/2,vy+ay*dt/2,vz+az*dt/2,curve);
  const nx=x+(vx+ax*dt/2)*dt,ny=y+(vy+ay*dt/2)*dt,nz=z+(vz+az*dt/2)*dt;
  if(!wallSeen&&nx>=wallX){const f=(wallX-x)/(nx-x);wallY=y+(ny-y)*f;wallZ=z+(nz-z)*f;wallSeen=true}
  if(nx>=D){const f=(D-x)/(nx-x);goalY=y+(ny-y)*f;goalZ=z+(nz-z)*f;time+=dt*f;reached=true;break}
  x=nx;y=ny;z=nz;vx+=bx*dt;vy+=by*dt;vz+=bz*dt;time+=dt;goalY=y;goalZ=z;
 }
 return {wallY,wallZ,goalY,goalZ,time,reached,wallSeen};
}
function flightAtTarget(body,t,s){
 const D=s.dist*.9144,sy=s.angle*7,wallX=9.15*D/Math.hypot(D,sy),targetY=t.x*(3.66-BALL.radius),targetZ=BALL.radius+t.y*(2.44-2*BALL.radius),speed=flightClamp(body*(12+18*s.power),9,40);
 const key=[D,sy,speed,s.curve,t.x,t.y].map(v=>v.toFixed(4)).join('|');
 if(flightCache.has(key))return flightCache.get(key);
 const distance=Math.hypot(D,targetY-sy),T=distance/speed*1.22;
 let elevation=flightClamp(Math.atan2(targetZ-BALL.radius+BALL.g*T*T/2,distance),-.05,.82),azimuth=flightClamp(Math.atan2(targetY-sy,D),-.8,.8),trace;
 // Solve launch direction for the intended goal point. The shot may remain infeasible
 // at a low speed even after reaching the allowed launch-angle bounds.
 for(let i=0;i<4;i++){
  trace=flightTrace(D,sy,wallX,speed,elevation,azimuth,s.curve);
  if(i<3){elevation=flightClamp(elevation+.82*Math.atan2(targetZ-trace.goalZ,D),-.05,.82);azimuth=flightClamp(azimuth+.82*Math.atan2(targetY-trace.goalY,D),-.8,.8)}
 }
 const error=Math.hypot(trace.goalY-targetY,trace.goalZ-targetZ),feasible=trace.reached?Math.exp(-.30*error):0;
 const result={...trace,D,sy,wallX,targetY,targetZ,speed,elevation,azimuth,error,feasible};
 if(flightCache.size>=12000)flightCache.clear();
 flightCache.set(key,result);return result;
}
function flightWall(body,t,s,tech=5){
 const a=flightAtTarget(body,t,s),wallCenter=a.sy*(1-a.wallX/a.D)+s.wall*2.7;
 const lateral=Math.abs(a.wallY-wallCenter)-(s.wallSize*.55/2+BALL.radius),vertical=a.wallZ-(2.10+BALL.radius),margin=Math.max(lateral,vertical);
 const spread=.48-.025*flightClamp(tech,1,10);
 const clear=a.wallSeen?flightSigmoid(margin/spread):0;
 // Keep the existing reference-scale goal-rate model, with physical feasibility
 // replacing the heuristic wall overlap. The clearance-to-goal transfer is assumed.
 return {...a,lateral,vertical,margin,clear,over:lateral<0&&vertical<0,wall:flightClamp((.55+.55*clear)*(.55+.45*a.feasible),.30,1.10)};
}
// Pre-shot blocked-vs-not model fitted on measured freeze-frame features.
// The game represents an assumed centrally positioned keeper at 1.1m from goal.
function statsbombBlock(s,a){
 const m=STATSBOMB_FK.models.blocked,dist=Math.hypot(a.D,a.sy),angle=Math.atan2(Math.abs(a.sy),a.D);
 // Recreate the training geometry from the simulated wall positions.
 const uX=a.D/dist,uY=-a.sy/dist,center=a.sy*(1-a.wallX/a.D)+s.wall*2.7;
 let count=0,central=0;
 for(let j=0;j<s.wallSize;j++){
  const y=center+(j-(s.wallSize-1)/2)*.55,dy=y-a.sy,along=a.wallX*uX+dy*uY,side=Math.abs(-a.wallX*uY+dy*uX);
  if(along>=7&&along<=11.5&&side<=3.5){count++;central+=Math.max(0,1-side/1.75)}
 }
 const x=[(dist-20)/10,angle,count/4,central/3,0,1.1/3];
 const pred=model=>flightSigmoid(model.intercept+model.coef.reduce((v,b,i)=>v+b*x[i],0));
 const baseline=pred(m.baseline),geometry=m.accepted?pred(m.geometry):baseline;
 return {baseline,geometry,relative:flightClamp((1-geometry)/(1-baseline),.65,1.25),accepted:m.accepted};
}
