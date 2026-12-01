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
