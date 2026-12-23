import {designMetrics,simulateLine} from './line-model.js';

const byId=id=>document.getElementById(id);

export function referenceSetups(input,pauseMinutes=0) {
  const common={...input,stopAt:input.seconds/2,stopSeconds:pauseMinutes*60};
  return [
    {name:'Operator loading',input:common},
    {name:'Robot loading',input:{...common,auto:true,stages:common.stages.map((stage,index)=>
      index===1?{...stage,seconds:192.6,touch:36}:stage)}},
    {name:'Extra frame workstation',input:{...common,stages:common.stages.map((stage,index)=>
      index===1?{...stage,count:stage.count+1}:stage)}},
  ];
}

export function initReferenceComparison({onLoad}) {
  const pause=byId('setup-pause'),results=byId('setup-results'),status=byId('setup-comparison-status');
  let baseline, request=0, cache=new Map();
  async function render() {
    const id=++request;
    const minutes=Number(pause.value);
    const setups=referenceSetups(baseline.input,minutes);
    status.textContent='Calculating simulated output…';
    results.setAttribute('inert','');
    try {
      if(!cache.has(minutes)) cache.set(minutes,Promise.all(setups.map(async (setup,index)=>({
        ...setup,output:index===0&&minutes===0?baseline.nominal:await simulateLine(setup.input,{capture:false}),
      }))));
      const runs=await cache.get(minutes);
      if(id!==request) return;
      const rows=runs.map((run,index)=>{
        const {equipment,area}=designMetrics(run.input);
        return `<tr><th scope="row">${run.name}
          <button type="button" data-setup="${index}" aria-label="Open ${run.name.toLowerCase()} in the simulator">Open in simulator</button></th>
          <td>${run.output.good}</td><td>${equipment}</td><td>${area.toFixed(0)}</td></tr>`;
      }).join('');
      results.innerHTML=`<table aria-label="Simulated line setup results"><thead><tr>
        <th scope="col">Setup</th><th scope="col">Good drones</th><th scope="col">Workstations</th><th scope="col">Equipment area (m²)</th>
        </tr></thead><tbody>${rows}</tbody></table>`;
      for(const button of results.querySelectorAll('button')) {
        button.onclick=()=>onLoad(runs[Number(button.dataset.setup)].input);
      }
      status.textContent=minutes===0?'':`The model pauses production for ${minutes} minutes at the midpoint of the shift.`;
    } catch(error) {
      cache.delete(minutes);
      if(id===request) status.textContent='The comparison could not be calculated. Try another pause length.';
    } finally {
      if(id===request) results.removeAttribute('inert');
    }
  }
  pause.onchange=render;
  return study=>{
    baseline=study;
    cache=new Map();
    byId('setup-comparison-context').textContent=
      `The model compares three setups against a target of ${study.input.target} good drones in a ${study.input.seconds/60}-minute shift with ${study.input.operators} operators.`;
    pause.disabled=false;
    render();
  };
}
