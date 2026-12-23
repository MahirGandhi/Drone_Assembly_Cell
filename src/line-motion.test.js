import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {makeTransportPath,sampleBenchWork,transportProgress} from './line-motion.js';

test('a rounded aisle transfer has continuous poses, exact dock positions and a settled gate',()=>{
  const points=[new Vector3(-14,.87,0),new Vector3(-14,.87,3.25),
    new Vector3(-6.68,.89,3.25),new Vector3(-6.68,.89,1.52),new Vector3(-9.05,.89,.18)];
  const route=makeTransportPath(points);
  const frames=600;
  let previous=points[0];
  for(let i=0;i<=frames;i++) {
    const time=80+i/frames*10;
    const pose=transportProgress(time,80,90);
    const now=route.getPoint(pose.position);
    assert.ok(previous.distanceTo(now)<.055,'A playback frame jumped along the transfer');
    assert.ok(now.y>=.87-1e-8&&now.y<=.89+1e-8);
    previous=now;
  }
  assert.ok(previous.distanceTo(points.at(-1))<1e-10);
  assert.equal(transportProgress(80,80,90).gate,0);
  assert.equal(transportProgress(85,80,90).gate,1);
  assert.equal(transportProgress(90,80,90).gate,0);
});

test('the generic bench tool interpolates to its contact point and back',()=>{
  const home=new Vector3(-13.59,.89,.30),contact=new Vector3(-13.955,1.114,.055);
  const point=new Vector3();
  let previous=home;
  for(let i=0;i<=600;i++) {
    const reach=sampleBenchWork(point,home,contact,i/600);
    assert.ok(point.distanceTo(previous)<.019);
    if(i/600>=.40&&i/600<=.60) assert.ok(point.distanceTo(contact)<1e-10);
    if(point.distanceTo(home)>1e-9) assert.equal(reach,1);
    previous=point.clone();
  }
  assert.ok(point.distanceTo(home)<1e-10);
});

test('the route to a rear parallel bay stays outside the neighbouring guarded bay', async()=>{
  const {guideAlongAisle}=await import('./line-motion.js');
  const entry=new Vector3(-7,0,-3);
  const path=guideAlongAisle(new Vector3(-10.9,.78,0),new Vector3(-9.05,.895,-2.82),6.25,null,entry);
  for(let i=0;i<=720;i++) {
    const point=path.getPoint(i/720);
    const inOtherBay=Math.abs(point.x+7)<3.48&&point.z>.62&&point.z<5.32;
    assert.equal(inOtherBay,false);
  }
});

test('the entire carrier clears adjacent guards through departures from four parallel bays',async()=>{
  const {guideAlongAisle,parallelBayPitch,shuttleYaw}=await import('./line-motion.js');
  const positions=Array.from({length:4},(_,i)=>(i-1.5)*parallelBayPitch);
  const aisle=positions.at(-1)+3.85;
  for(const origin of positions) {
    const path=guideAlongAisle(new Vector3(-5.17,.875,origin+.53),new Vector3(-2.2,.78,0),aisle,
      new Vector3(-7,0,origin),null);
    for(let frame=0;frame<=1000;frame++) {
      const progress=frame/1000;
      const point=path.getPoint(progress);
      const yaw=shuttleYaw(path,progress,true);
      for(const x of [-.29,.29]) for(const z of [-1.08,.12]) {
        const px=point.x+x*Math.cos(yaw)+z*Math.sin(yaw);
        const pz=point.z-x*Math.sin(yaw)+z*Math.cos(yaw);
        for(const neighbour of positions.filter(position=>position!==origin)) {
          assert.ok(Math.abs(px+7)>=3.33||Math.abs(pz-neighbour)>=2.22,
            `Carrier footprint entered adjacent bay from ${origin} at frame ${frame}`);
        }
      }
    }
  }
});

test('the receiving route to each of four bays clears neighbouring guards and has a distance-based duration',async()=>{
  const {benchLocation,routeForHandoff,handoffDuration,shuttleYaw}=await import('./line-motion.js');
  const input={buffer:2,stages:[{count:1},{count:4},{count:1},{count:1},{count:1}]};
  for(let slot=0;slot<4;slot++) {
    const from={kind:'rack',stage:1,slot},to={kind:'bench',stage:1,slot};
    const path=routeForHandoff(input,from,to);
    const duration=handoffDuration(input,from,to);
    assert.ok(path.getLength()*1.875/duration<1.5);
    for(let frame=0;frame<=720;frame++) {
      const progress=frame/720;
      const point=path.getPoint(progress),yaw=shuttleYaw(path,progress,true);
      for(const x of [-.29,.29]) for(const z of [-1.08,.12]) {
        const px=point.x+x*Math.cos(yaw)+z*Math.sin(yaw);
        const pz=point.z-x*Math.sin(yaw)+z*Math.cos(yaw);
        for(let other=0;other<4;other++) {
          if(other===slot) continue;
          const bay=benchLocation(input,1,other);
          assert.ok(Math.abs(px-bay.x)>=3.33||Math.abs(pz-bay.z)>=2.22,
            `Carrier footprint entered adjacent bay approaching ${slot} at frame ${frame}`);
        }
      }
    }
  }
});
