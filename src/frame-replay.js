import {Cell} from './cell.js';

const frameStage = 1;
const timeTolerance = 1e-7;

export function frameReplayAt(part, shiftTime) {
  let latest, working;
  for (const event of part.trace) {
    if (event.time > shiftTime) break;
    latest = event;
    if (event.stage === frameStage && event.frame) working = event;
  }
  const recipeTime = working
    ? working.frame.start + (Math.min(shiftTime, working.ends) - working.time) * working.frame.rate
    : 0;
  const state = !latest ? 'Awaiting input' : latest.stage > frameStage ? 'Transferred'
    : latest.stage < frameStage || latest.state === 'queued' ? 'Waiting for frame fixture'
    : ({
        loading:'Moving into frame station',transfer:'Released for transfer',blocked:'Output blocked', 'staff-wait':'Waiting for operator', 'planned-stop':'Scheduled pause',
        repair:'Equipment repair', 'repair-wait':'Waiting for technician', rework:'Repair and recheck',
        'scrap-handling':'Scrap handling', scrapped:'Scrapped',
      })[latest.state] ?? 'Working';
  return {recipeTime, state, active:state === 'Working'};
}

export function frameReplayStops(part, cycle, horizon) {
  let boundary = 0;
  const operations = cycle.map(operation => boundary += operation.duration);
  const starts = [];
  for (const event of part.trace) {
    if (event.stage > frameStage && starts.length) {starts.push(event.time);break;}
    if (event.stage !== frameStage) continue;
    if (event.state==='transfer') {starts.push(event.time);break;}
    if (event.state==='loading'||event.state==='queued'&&event.rackSlot!==undefined) continue;
    starts.push(event.time);
    if (!event.frame) continue;
    starts.push(event.ends);
    for (const position of operations) {
      const time = event.time + (position - event.frame.start) / event.frame.rate;
      if (time > event.time && time < event.ends) starts.push(time);
    }
  }
  const last = part.trace.at(-1);
  if (last?.stage === frameStage && last.state !== 'scrapped') starts.push(horizon);
  return starts.filter(time=>time<=horizon).sort((a,b)=>a-b)
    .filter((time,index,times)=>index===times.length-1||times[index+1]-time>timeTolerance);
}

export function createFrameReplay(auto) {
  let cell = new Cell({auto});
  cell.start();
  const duration = cell.cycle.reduce((total, operation) => total + operation.duration, 0);
  return {
    seek(recipeTime) {
      const time = Math.min(duration, Math.max(0, recipeTime));
      if (time < cell.time - 1e-7) {
        cell = new Cell({auto});
        cell.start();
      }
      if (time > cell.time) cell.tick(time - cell.time);
      return cell;
    },
  };
}
