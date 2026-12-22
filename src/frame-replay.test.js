import assert from 'node:assert/strict';
import test from 'node:test';
import {makeCycle} from './cell.js';
import {defaultLineInputs,simulateLine} from './line-model.js';
import {createFrameReplay,frameReplayAt,frameReplayStops} from './frame-replay.js';

test('frame detail reproduces the same operation and contact state after a backward seek', async () => {
  const input = defaultLineInputs();
  input.auto = false;
  Object.assign(input.stages[1],{seconds:220.6,touch:93});
  const run = await simulateLine(input);
  const part = run.parts[0];
  const replay = createFrameReplay(input.auto);
  const stops = frameReplayStops(part, makeCycle(input.auto),input.seconds);
  assert.equal(stops[0],75);
  assert.ok(stops.includes(77));
  assert.equal(replay.seek(frameReplayAt(part,81).recipeTime).op.key,'prepare');
  const fasteningTime = frameReplayAt(part,175).recipeTime;
  const first = replay.seek(fasteningTime);
  assert.equal(first.op.key,'tighten');
  const state = {key:first.op.key, elapsed:first.elapsed, joint:first.op.joint, access:first.accessOpen};
  assert.equal(replay.seek(frameReplayAt(part,295.6).recipeTime).accepted.size,16);
  const again = replay.seek(fasteningTime);
  assert.deepEqual({key:again.op.key,elapsed:again.elapsed,joint:again.op.joint,access:again.accessOpen},state);
  assert.equal(run.good,111);
  const held = {trace:[
    {stage:1,time:15,ends:25,frame:{start:0,rate:1}},
    {stage:1,time:25,state:'blocked'},
    {stage:2,time:100,state:'queued'},
  ]};
  assert.equal(frameReplayStops(held,makeCycle(false),200).at(-1),100);
  assert.equal(frameReplayAt(held,75).state,'Output blocked');
  assert.equal(frameReplayAt(held,100).state,'Transferred');
  held.trace.pop();
  assert.equal(frameReplayStops(held,makeCycle(false),200).at(-1),200);
  const blocked = frameReplayAt(run.parts[4],450);
  assert.equal(blocked.active,false);
  assert.equal(blocked.recipeTime,0);
});
