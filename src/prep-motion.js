import {MathUtils, Vector3} from 'three';
import {carryBetween, ramp} from './cell-motion.js';

export const prepCarrier = {
  width: .42, length: .46, wheelRadius: .062, wheelTrack: .36,
  palletWidth: .48, palletDepth: .48, palletThickness: .035, liftWidth: .18,
};
export const prepSupportOffset=.257;
export const prepRackSpacing=.66;

export function prepRackLength(input,stage) {
  return Math.max(1.2,(input.buffer+input.stages[stage].count)*prepRackSpacing+.16);
}

export function prepDock(input,location,bayPitch) {
  const {kind,stage,slot}=location;
  if(kind==='source') return {point:new Vector3(-17,.687,0),yaw:Math.PI};
  if(kind==='rack') {
    const z=-prepRackLength(input,stage)/2+.31+slot*prepRackSpacing;
    return {point:new Vector3(stage===0?-16.2:-10.9,.782,z),yaw:stage===0?-Math.PI/2:Math.PI/2};
  }
  const z=(slot-(input.stages[0].count-1)/2)*bayPitch;
  return {point:new Vector3(-14,.962,z),yaw:Math.PI/2};
}

// Both beams support the pallet edges. The drive and lifting column pass between them.
export function prepDockSolids({point,yaw}) {
  const acrossX=Math.abs(Math.cos(yaw))>.5;
  const solids=[];
  const add=(cross,along,y,width,height,depth)=>{
    const sign=Math.abs(MathUtils.euclideanModulo(yaw,2*Math.PI)-1.5*Math.PI)<.1?-1:1;
    const offset=acrossX?new Vector3(cross,0,-along):new Vector3(along*sign,0,cross);
    solids.push({center:offset.add(point).setY(y),size:new Vector3(acrossX?width:depth,height,acrossX?depth:width)});
  };
  for(const side of [-1,1]) {
    add(side*.21,0,point.y-.026,.055,.052,.59);
    add(side*.29,.225,(point.y-.052)/2,.055,point.y-.052,.07);
    add(side*.29,-.225,(point.y-.052)/2,.055,point.y-.052,.07);
    for(const end of [-.225,.225]) add(side*.25,end,point.y-.073,.14,.044,.08);
  }
  return solids;
}

export function prepWingSolids(x,z) {
  const solids=[];
  for(const side of [-1,1]) {
    const center=x+side*.47;
    solids.push({center:new Vector3(center,.875,z+.45),size:new Vector3(.44,.065,.38)});
    for(const depth of [.30,.60]) {
      solids.push({center:new Vector3(center,.42,z+depth),size:new Vector3(.065,.84,.065)});
    }
  }
  return solids;
}

export function isPrepHandoff(from,to) {
  return from.kind==='source'||(from.stage===0&&to.stage<=1);
}

const horizontalSpeed=1.25;
const turnSpeed=2.3;
const dockClearance=.045;
const shortAngle=(from,to)=>Math.atan2(Math.sin(to-from),Math.cos(to-from));

export function makePrepRoute(input,from,to,aisle,bayPitch) {
  const start=prepDock(input,from,bayPitch);
  const end=prepDock(input,to,bayPitch);
  const xClear=-15.13;
  const aisleZ=Math.max(aisle,prepRackLength(input,0)/2+.8,prepRackLength(input,1)/2+.8);
  const a=start.point, b=end.point;
  const between=from.kind==='source'
    ? [[a.x,aisleZ],[xClear,aisleZ],[xClear,b.z]]
    : from.kind==='rack'&&from.stage===0
      ? [[xClear,a.z],[xClear,b.z]]
      : [[xClear,a.z],[xClear,aisleZ],[-12.02,aisleZ],[-12.02,b.z]];

  const segments=[];
  const cruiseY=Math.max(a.y,b.y)+dockClearance;
  let x=a.x,z=a.z,yaw=start.yaw,elapsed=0,left=0,right=0;
  function append(seconds,next) {
    if(seconds<=1e-7) return;
    segments.push({seconds,elapsed,x,z,yaw,left,right,...next});
    elapsed+=seconds;
    x=next.endX??x; z=next.endZ??z; yaw=next.endYaw??yaw;
    left=next.endLeft??left; right=next.endRight??right;
  }
  function turn(target) {
    const angle=shortAngle(yaw,target);
    const wheelTravel=angle*prepCarrier.wheelTrack/2;
    append(Math.abs(angle)*1.5/turnSpeed,{endYaw:yaw+angle,endLeft:left+wheelTravel,endRight:right-wheelTravel});
  }
  function drive(endX,endZ,backward=false) {
    const distance=Math.hypot(endX-x,endZ-z);
    const travel=distance*(backward?-1:1);
    append(distance*1.5/horizontalSpeed,{endX,endZ,endLeft:left+travel,endRight:right+travel});
  }

  append(.85,{liftFrom:a.y,liftTo:cruiseY});
  for(const [index,[nextX,nextZ]] of [...between,[b.x,b.z]].entries()) {
    if(Math.hypot(nextX-x,nextZ-z)<1e-7) continue;
    if(index>0) turn(Math.atan2(nextX-x,nextZ-z));
    drive(nextX,nextZ,index===0);
  }
  turn(end.yaw);
  append(.85,{liftFrom:cruiseY,liftTo:b.y});
  return {segments,seconds:Math.ceil(elapsed),elapsed,cruiseY,start,end};
}

export function samplePrepRoute(route,fraction) {
  const clock=MathUtils.clamp(fraction,0,1)*route.elapsed;
  const segment=route.segments.find(item=>clock<item.elapsed+item.seconds)??route.segments.at(-1);
  const t=ramp((clock-segment.elapsed)/segment.seconds);
  const at=(key,endKey)=>MathUtils.lerp(segment[key],segment[endKey]??segment[key],t);
  return {
    x:at('x','endX'),z:at('z','endZ'),yaw:at('yaw','endYaw'),
    left:at('left','endLeft'),right:at('right','endRight'),
    y:segment.liftFrom===undefined?route.cruiseY:MathUtils.lerp(segment.liftFrom,segment.liftTo,t),
  };
}

export const prepSteps=['left-rail','right-rail','left-gear','right-gear','power-board','driver'];

export function samplePrepWork(progress,moves,tool) {
  const active=Math.min(prepSteps.length-1,Math.floor(progress*prepSteps.length));
  const phase=progress*prepSteps.length-active;
  const result=moves.map(({rest,seat},index)=>{
    const point=new Vector3();
    if(index<active) return point.copy(seat);
    if(index>active) return point.copy(rest);
    return carryBetween(point,rest,seat,(phase-.2)/.58,.05);
  });
  const release=active<moves.length?.81:.88;
  const grip=ramp(phase/.2)*(1-ramp((phase-release)/(1-release)));
  if(active<moves.length) return {active,positions:result,grip,tool:tool.rest};
  const target=tool.seat.clone();
  const point=new Vector3();
  if(phase<.2||phase>=release) point.copy(tool.rest);
  else if(phase<.51) carryBetween(point,tool.rest,target,(phase-.2)/.31,.044);
  else if(phase<.61) point.copy(target);
  else carryBetween(point,target,tool.rest,(phase-.61)/(release-.61),.044);
  return {active,positions:result,grip,tool:point,spindle:ramp((phase-.51)/.1)*4*Math.PI};
}
