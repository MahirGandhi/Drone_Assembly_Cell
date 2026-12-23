import {makeCycle} from './cell.js';

// Each view uses one assembly's timestamps from the same simulated shift.
export function guidedHandoff(result,input) {
  const cycle=makeCycle(input.auto);
  const fastening=cycle.slice(0,cycle.findIndex(op=>op.key==='run')).reduce((sum,op)=>sum+op.duration,0);
  for(const wait of result.events) {
    if(wait.stage!==0||wait.kind!=='blocked'||wait.end-wait.start<1) continue;
    const part=result.parts.find(item=>item.id===wait.job);
    const pickup=result.events.find(event=>event.job===part.id&&event.stage===0&&
      event.kind==='transfer'&&event.start===wait.end);
    const receiving=part.trace.find(event=>event.stage===1&&event.state==='queued'&&event.time===pickup?.end);
    const prep=result.events.findLast(event=>event.job===part.id&&event.stage===0&&
      event.kind==='working'&&event.end<=wait.start);
    const fixture=part.trace.find(event=>event.stage===1&&event.frame&&
      event.frame.start+event.frame.rate*(event.ends-event.time)>fastening+1e-7);
    const release=part.trace.find(event=>event.stage===1&&event.state==='blocked');
    if(!receiving||!fixture||!prep||!release) continue;
    return {part,wait:wait.end-wait.start,steps:[
      {id:'prep',label:'Prep work',time:(prep.start+prep.end)/2,station:0},
      {id:'blocked',label:'Buffer full',time:wait.start,station:0},
      {id:'moving',label:'Space opens',time:pickup.start+(pickup.end-pickup.start)*.45,station:null},
      {id:'queued',label:'Pallet arrives',time:receiving.time,station:1},
      {id:'fasten',label:'See fastening',time:fixture.time+(fastening-fixture.frame.start)/fixture.frame.rate+.001,station:1,closeup:true},
      {id:'release',label:'Frame passes',time:release.time,station:1,closeup:true},
    ]};
  }
}
