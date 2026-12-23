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
    const describe=({input,output})=>{
      const delta=output.good-input.target;
      return delta===0?'Meets target':delta<0?`${-delta} short`:`${delta} above target`;
    };
    const paused=minutes>0?` · ${minutes}-minute pause halfway through`:'';
    status.textContent='Calculating simulated output…';
    results.setAttribute('inert','');
    try {
      if(!cache.has(minutes)) cache.set(minutes,Promise.all(setups.map(async (setup,index)=>({
        ...setup,output:index===0&&minutes===0?baseline.nominal:await simulateLine(setup.input,{capture:false}),
      }))));
      const runs=await cache.get(minutes);
      if(id!==request) return;
      results.innerHTML=runs.map((run,index)=>{
        const {equipment,area}=designMetrics(run.input);
        return `<article><h3>${run.name}</h3><p class="setup-output"><strong>${run.output.good}</strong> <span>${describe(run)}</span></p>
          <p>${equipment} workstations · ${area.toFixed(0)} m² equipment footprint</p>
          <button type="button" data-setup="${index}" aria-label="Open ${run.name.toLowerCase()} in the simulator">Open in simulator</button></article>`;
      }).join('');
      for(const button of results.querySelectorAll('button')) {
        button.onclick=()=>onLoad(runs[Number(button.dataset.setup)].input);
      }
      status.textContent='Simulated output per shift'+paused+'.';
      if(minutes===0) byId('hero-comparison').textContent=
        `Modeled per shift: ${runs[0].output.good} with operator loading, ${runs[1].output.good} with robot loading, ${runs[2].output.good} with a second frame station.`;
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
      `${study.input.seconds/60} minutes · ${study.input.operators} operators. All three setups use robotic fastening.`;
    pause.disabled=false;
    render();
  };
}
