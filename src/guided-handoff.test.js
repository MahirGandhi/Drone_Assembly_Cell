import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultLineInputs,simulateLine,lineSnapshot} from './line-model.js';
import {guidedHandoff} from './guided-handoff.js';
import {frameReplayAt,createFrameReplay} from './frame-replay.js';
import {referenceSetups} from './line-reference.js';

const input={...defaultLineInputs(),timedTransfers:true,auto:false};
Object.assign(input.stages[1],{seconds:220.6,touch:93});

test('the guided handoff follows one assembly from a full buffer to release',async()=>{
  const result=await simulateLine(input);
  const guide=guidedHandoff(result,input);
  const id=guide.part.id;
  const [,blocked,moving,queued,fasten,release]=guide.steps;
  const waiting=lineSnapshot(result,blocked.time);
  assert.equal(waiting.stations[0].units[0].job,id);
  assert.equal(waiting.stations[0].units[0].state,'blocked');
  assert.equal(waiting.stations[1].queued,input.buffer);
  assert.ok(lineSnapshot(result,moving.time).transfers.some(transfer=>transfer.job===id&&transfer.to.kind==='rack'));
  assert.ok(lineSnapshot(result,queued.time).stations[1].queue.includes(id));
  const replay=createFrameReplay(input.auto);
  assert.equal(replay.seek(frameReplayAt(guide.part,fasten.time).recipeTime).op.key,'run');
  assert.equal(replay.seek(frameReplayAt(guide.part,release.time).recipeTime).accepted.size,16);
});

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
