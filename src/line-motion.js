import {CurvePath, LineCurve3, QuadraticBezierCurve3, Vector3} from 'three';
import {carryBetween,ramp} from './cell-motion.js';
import {isPrepHandoff,makePrepRoute} from './prep-motion.js';

export const parallelBayPitch=7;
const designCarrierSpeed=1.5;
const stageX=index=>(index-2)*7;

export function aislePosition(input) {
  return (Math.max(...input.stages.map(stage=>stage.count))-1)*parallelBayPitch/2+3.85;
}

export function benchLocation(input,stage,slot) {
  return new Vector3(stageX(stage),0,(slot-(input.stages[stage].count-1)/2)*parallelBayPitch);
}

function dockLocation(input,location) {
  const {kind,stage,slot}=location;
  if(kind==='source') return new Vector3(-17,0,0);
  if(kind==='output') return new Vector3(17.04+.72*(slot%2),0,-1.44+.72*Math.floor(slot/2));
  if(kind==='shipping') return new Vector3(19.8,0,aislePosition(input));
  if(kind==='rack') {
    const spacing=.66;
    const count=input.stages[stage].count;
    const length=Math.max(1.2,(input.buffer+count)*spacing+.16);
    return new Vector3(stageX(stage)-(stage===1?3.9:2.2),0,-length/2+.31+slot*spacing);
  }
  const bench=benchLocation(input,stage,slot);
  if(stage===1) bench.add(kind==='dispatch'?new Vector3(1.83,0,.53):new Vector3(-2.05,0,.18));
  return bench;
}


const smooth=t=>t*t*t*(10+t*(-15+6*t));

export function transportProgress(time,start,end) {
  const fraction=Math.max(0,Math.min(1,(time-start)/(end-start)));
  return {
    position:smooth(fraction),
    gate:ramp(fraction/.15)*(1-ramp((fraction-.85)/.15)),
  };
}

export function makeTransportPath(points) {
  const route=new CurvePath();
  const distinct=points.filter((point,index)=>!index||point.distanceToSquared(points[index-1])>1e-8);
  let previous=distinct[0];
  for(let index=1;index<distinct.length-1;index++) {
    const corner=distinct[index],next=distinct[index+1];
    const radius=Math.min(.38,previous.distanceTo(corner)*.4,corner.distanceTo(next)*.4);
    const entry=corner.clone().lerp(previous,radius/corner.distanceTo(previous));
    const exit=corner.clone().lerp(next,radius/corner.distanceTo(next));
    route.add(new LineCurve3(previous,entry));
    route.add(new QuadraticBezierCurve3(entry,corner,exit));
    previous=exit;
  }
  route.add(new LineCurve3(previous,distinct.at(-1)));
  return route;
}

// The operator completes a single pick, application and return against the actual
// assembly. The wrist reaches the tool before the tool leaves its holder.
export function sampleBenchWork(point,rest,contact,time,{installs=false}={}) {
  const grip=.15, place=.40, finish=.60, release=.88;
  const reach=ramp(time/grip)*(1-ramp((time-release)/(1-release)));
  if (time<grip) point.copy(rest);
  else if(time<place) carryBetween(point,rest,contact,(time-grip)/(place-grip),.10);
  else if(installs||time<finish) point.copy(contact);
  else if(time<release) carryBetween(point,contact,rest,(time-finish)/(release-finish),.10);
  else point.copy(rest);
  return reach;
}

export function guideAlongAisle(start,end,aisle,exit,entry) {
  const v=(x,y,z)=>new Vector3(x,y,z);
  const points=[start];
  if(exit) points.push(v(start.x,start.y,exit.z+1.52),v(exit.x+.32,start.y,exit.z+1.52),
    v(exit.x+.32,start.y,exit.z+2.84),v(exit.x+3.95,start.y,exit.z+2.84),v(exit.x+3.95,start.y,aisle));
  else points.push(v(start.x,start.y,aisle));
  if(entry) points.push(v(entry.x+3.95,end.y,aisle),v(entry.x+3.95,end.y,entry.z+2.84),
    v(entry.x+.32,end.y,entry.z+2.84),v(entry.x+.32,end.y,entry.z+1.52),v(end.x,end.y,entry.z+1.52));
  else points.push(v(end.x,end.y,aisle));
  points.push(end);
  return makeTransportPath(points);
}

export function shuttleYaw(path,position,reversing) {
  const tangent=path.getTangent(position);
  return Math.atan2(tangent.x,tangent.z)+(reversing?Math.PI*(1-ramp(position/.22)):0);
}

export function routeForHandoff(input,from,to,start=dockLocation(input,from),end=dockLocation(input,to)) {
  const v=(x,y,z)=>new Vector3(x,y,z);
  if(from.kind==='source') return makeTransportPath([start,end]);
  if(from.kind==='rack'&&to.kind==='bench') {
    if(to.stage!==1) return makeTransportPath([start,v(start.x,start.y,end.z+.91),v(end.x,end.y,end.z+.91),end]);
    const bay=benchLocation(input,to.stage,to.slot);
    const spine=bay.x-4.7;
    return makeTransportPath([start,v(spine,start.y,start.z),v(spine,end.y,bay.z+2.84),
      v(bay.x+.32,end.y,bay.z+2.84),v(bay.x+.32,end.y,bay.z+1.52),v(end.x,end.y,bay.z+1.52),end]);
  }
  const exit=from.stage===1&&from.kind==='dispatch'?benchLocation(input,1,from.slot):null;
  return guideAlongAisle(start,end,aislePosition(input),exit,null);
}

export function handoffDuration(input,from,to) {
  if(isPrepHandoff(from,to)) return makePrepRoute(input,from,to,aislePosition(input),parallelBayPitch).seconds;
  const distance=routeForHandoff(input,from,to).getLength();
  // Peak normalized speed of the quintic travel is 1.875 times average.
  return Math.ceil(3+1.875*distance/designCarrierSpeed);
}
