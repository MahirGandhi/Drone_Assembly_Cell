import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultLineInputs} from './line-model.js';
import {referenceSetups} from './line-reference.js';

const input={...defaultLineInputs(),timedTransfers:true,auto:false};
Object.assign(input.stages[1],{seconds:220.6,touch:93});

test('the same scheduled pause reaches all three example setups',()=>{
  const [operator,robot,second]=referenceSetups(input,10).map(setup=>setup.input);
  for(const setup of [operator,robot,second]) {
    assert.equal(setup.stopAt,input.seconds/2);
    assert.equal(setup.stopSeconds,600);
    assert.equal(setup.operators,input.operators);
  }
  assert.equal(operator.stages[1].count,1);
  assert.equal(robot.stages[1].count,1);
  assert.equal(robot.auto,true);
  assert.equal(second.auto,false);
  assert.equal(second.stages[1].count,2);
  assert.equal(input.stopSeconds,0);
  assert.equal(input.stages[1].count,1);
});
