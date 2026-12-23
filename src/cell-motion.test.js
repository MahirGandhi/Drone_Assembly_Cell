import test from 'node:test';
import assert from 'node:assert/strict';
import {accessMotion,gateLine,operatorStance} from './cell-motion.js';

test('operator clears the gate opening before it starts to close',()=>{
  for (const start of [operatorStance,{x:1.83,z:1.24}]) {
    for(const step of ['enter','exit']) for(let i=0;i<=1000;i++) {
      const pose=accessMotion(step,i/1000,step==='exit',start);
      if (Math.abs(pose.z-gateLine)<.24) {
        assert.equal(pose.gate,1);
        assert.ok(Math.abs(pose.x)<.60);
      }
    }
    assert.equal(accessMotion('exit',0,true,start).x,start.x);
  }
  assert.ok(accessMotion('enter',0,false).z>gateLine);
  assert.deepEqual(accessMotion('enter',1,false),accessMotion('enter',1,true));
  assert.equal(accessMotion('exit',1,true).gate,0);
});

test('every handling frame keeps the load on support or attached and settles before release', async () => {
  const {Vector3}=await import('three');
  const {carryBetween,handlingFrame,releaseAt}=await import('./cell-motion.js');
  for(const [start,end] of [
    [new Vector3(-2.05,1.11,.18),new Vector3(.15,1.09,.4)],
    [new Vector3(.15,1.09,.4),new Vector3(1.83,1.09,.53)],
  ]) {
    for(const grip of [.22,.29]) {
      let previous=start.clone();
      for(let frame=0;frame<=600;frame++) {
        const progress=frame/600;
        const sample=handlingFrame(progress,grip);
        const position=carryBetween(new Vector3(),start,end,sample.travel,.18);
        if(progress<grip) assert.ok(position.distanceTo(start)<1e-9);
        if(progress>=releaseAt) assert.ok(position.distanceTo(end)<1e-9);
        if(position.y>Math.max(start.y,end.y)+1e-8) assert.ok(sample.attached);
        assert.ok(position.distanceTo(previous)<.027);
        previous=position;
      }
      assert.equal(handlingFrame(grip,grip).reach,1);
      assert.equal(handlingFrame(releaseAt,grip).reach,1);
      assert.equal(handlingFrame(1,grip).reach,0);
    }
  }
});

test('operator reaches every staged part throughout each carried frame', async () => {
  const {Vector3}=await import('three');
  const {carryBetween,gloveTarget,handlingFrame,operatorCarryStance,operatingLean,operatorReach,shoulderDimensions}=await import('./cell-motion.js');
  const pickupPoints=[
    [-2.05,1.11,.18],[-1.8,.895,.29],[-1.47,.895,.29],
    [-1.8,.895,.68],[-1.47,.895,.68],[-2.05,.899,.53],
  ];
  const stance=new Vector3(operatorStance.x,0,operatorStance.z);
  for(let index=0;index<pickupPoints.length;index++) {
    const source=new Vector3(...pickupPoints[index]);
    const angle=[-2.356,-.785,2.356,.785][index-1];
    const destination=index===0?new Vector3(.15,1.09,.4):index===5?new Vector3(.15,1.122,.4)
      :new Vector3(.15+Math.cos(angle)*.076,1.106,.4+Math.sin(angle)*.076);
    const pickup=new Vector3(source.x,0,1.14);
    for(let frame=0;frame<=480;frame++) {
      const t=frame/480, sample=handlingFrame(t,.29);
      if (!sample.attached) continue;
      const part=carryBetween(new Vector3(),source,destination,sample.travel,.18);
      const body=operatorCarryStance(new Vector3(),stance,pickup,t,sample,.29);
      for(const sign of [-1,1]) {
        const hand=gloveTarget(new Vector3(),body,part,sign);
        const shoulder=new Vector3(sign*shoulderDimensions.halfWidth,shoulderDimensions.height-.16*operatingLean,operatingLean);
        assert.ok(hand.distanceTo(shoulder)<=operatorReach,`Unreachable grasp at slot ${index}, frame ${frame}`);
      }
    }
  }
});

test('feet return to the neutral stance at the end of each walking segment',async()=>{
  const {walkingEnvelope}=await import('./cell-motion.js');
  for(const [key,progress,carry] of [['enter',.38,0],['enter',1,0],['exit',.25,0],['exit',.73,0],
    ['base',.29,0],['base',.65,.8],['base',1,1],['unload',1,1]]) {
    assert.ok(walkingEnvelope(key,progress,carry,.29,true)<1e-9);
  }
});
