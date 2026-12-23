import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {aislePosition,handoffDuration,parallelBayPitch} from './line-motion.js';
import {defaultLineInputs,lineSnapshot,simulateLine} from './line-model.js';
import {
  makePrepRoute,prepCarrier,prepDock,prepDockSolids,prepWingSolids,samplePrepRoute,samplePrepWork,
} from './prep-motion.js';

const source={kind:'source'};
const dock=(stage,slot)=>({kind:'rack',stage,slot});
const prep=(kind,slot)=>({kind,stage:0,slot});
const routeFor=(input,from,to)=>makePrepRoute(input,from,to,aislePosition(input),parallelBayPitch);

function bodyBoxes({x,y,z,yaw}) {
  const {width,length,palletWidth,palletDepth,palletThickness}=prepCarrier;
  const box=(cy,sx,sy,sz,angle)=>({center:new Vector3(x,cy,z),size:new Vector3(sx,sy,sz),angle});
  return [
    box(.125,width+.018,.25,length,yaw),
    box((.19+y)/2,.23,y-.19,.23,yaw),
    box(y+palletThickness/2,palletWidth,palletThickness,palletDepth,0),
  ];
}

function intersects(moving,fixed) {
  const dx=moving.center.x-fixed.center.x,dz=moving.center.z-fixed.center.z;
  const c=Math.cos(moving.angle),s=Math.sin(moving.angle);
  if(Math.abs(moving.center.y-fixed.center.y)>=(moving.size.y+fixed.size.y)/2-1e-8||
    Math.abs(dx)>(moving.size.x+moving.size.z+fixed.size.x)/2||
    Math.abs(dz)>(moving.size.x+moving.size.z+fixed.size.z)/2) return false;
  return [[1,0],[0,1],[c,-s],[s,c]].every(([ax,az])=>{
    const limit=(Math.abs(ax*c-az*s)*moving.size.x+Math.abs(ax*s+az*c)*moving.size.z+
      Math.abs(ax)*fixed.size.x+Math.abs(az)*fixed.size.z)/2;
    return Math.abs(ax*dx+az*dz)<limit-1e-8;
  });
}

test('the loaded prep carrier clears the rendered dock and wing solids throughout each transfer',()=>{
  for(const [count,buffer] of [[1,2],[2,0],[4,12]]) {
    const input=defaultLineInputs();
    input.buffer=buffer; input.stages[0].count=count; input.stages[1].count=count;
    const racks=Array.from({length:buffer+count},(_,slot)=>[dock(0,slot),dock(1,slot)]).flat();
    const benches=Array.from({length:count},(_,slot)=>prep('bench',slot));
    const obstacles=[source,...racks,...benches].flatMap(d=>prepDockSolids(prepDock(input,d,parallelBayPitch)));
    for(const bench of benches) obstacles.push(...prepWingSolids(-14,prepDock(input,bench,parallelBayPitch).point.z));
    const outgoing=[0,buffer+count-1];
    for(const slot of outgoing) for(const bench of benches) {
      for(const [from,to] of [[source,dock(0,slot)],[dock(0,slot),bench],[prep('dispatch',bench.slot),dock(1,slot)]]) {
        const route=routeFor(input,from,to);
        const frames=route.seconds*60;
        assert.equal(route.seconds,handoffDuration(input,from,to));
        let previous=samplePrepRoute(route,0);
        for(let i=0;i<=frames;i++) {
          const pose=samplePrepRoute(route,i/frames);
          for(const moving of bodyBoxes(pose)) for(const fixed of obstacles) {
            if(intersects(moving,fixed)) assert.fail(JSON.stringify({from,to,seconds:i/60,pose,solid:fixed.center.toArray()}));
          }
          const dx=pose.x-previous.x,dz=pose.z-previous.z;
          assert.ok(Math.hypot(dx,dz)<1.26/60);
          // A differential-drive turn happens at rest, with opposite wheel travel.
          if(Math.abs(pose.yaw-previous.yaw)<1e-8) {
            assert.ok(Math.abs(dx*Math.cos(pose.yaw)-dz*Math.sin(pose.yaw))<1e-8);
          }
          previous=pose;
        }
        assert.ok(new Vector3(previous.x,previous.y,previous.z).distanceTo(route.end.point)<1e-8);
      }
    }
  }
});

test('the prep sequence seats each kit component in order and keeps the driver on its fastener during rundown',()=>{
  const items=[-.56,.56,-.285,.285,.60].map(x=>({rest:new Vector3(x,.94,.44),seat:new Vector3(0,1.189,0)}));
  const tool={rest:new Vector3(-.37,.9425,.585),seat:new Vector3(-.015,1.241,.014)};
  const n=75*60;
  let previous=samplePrepWork(0,items,tool);
  for(let i=1;i<=n;i++) {
    const pose=samplePrepWork(i/n,items,tool);
    for(const [index,position] of pose.positions.entries()) {
      assert.ok(position.distanceTo(previous.positions[index])<.016);
      if(index<pose.active) assert.ok(position.distanceTo(items[index].seat)<1e-8);
      if(index>pose.active) assert.ok(position.distanceTo(items[index].rest)<1e-8);
    }
    assert.ok(pose.tool.distanceTo(previous.tool)<.016);
    if(pose.spindle>0&&pose.spindle<4*Math.PI) {
      assert.ok(pose.tool.distanceTo(tool.seat)<1e-8);
      assert.equal(pose.grip,1);
    }
    previous=pose;
  }
  assert.ok(previous.tool.distanceTo(tool.rest)<1e-8);
});

test('the first kit reaches prep, stays there while the operator works, then transfers to the frame buffer',async()=>{
  const run=await simulateLine({...defaultLineInputs(),timedTransfers:true,seconds:600});
  const [inbound,loading,work,release]=run.events.filter(e=>e.job===1&&e.stage===0);
  assert.equal(inbound.end,loading.start);
  assert.equal(loading.end,work.start);
  assert.equal(work.end,release.start);
  for(const event of [inbound,loading,release]) {
    assert.equal(lineSnapshot(run,(event.start+event.end)/2).transfers[0].job,1);
  }
  const during=lineSnapshot(run,(work.start+work.end)/2);
  assert.equal(during.stations[0].units[0].job,1);
  assert.equal(during.stations[0].units[0].state,'working');
  assert.ok(!during.transfers.some(transfer=>transfer.job===1));
  assert.ok(run.events.some(e=>e.job===1&&e.stage===1&&e.kind==='loading'&&e.start===release.end));
});
