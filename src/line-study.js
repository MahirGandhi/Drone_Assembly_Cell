import {defaultLineInputs,lineStages,studyLine,lineSnapshot,designMetrics} from './line-model.js';
import './line-study.css';

const byId=id=>document.getElementById(id);
const n=value=>Number(value).toFixed(1);
const names={working:'Working',rework:'Repair and recheck','scrap-handling':'Scrap handling','staff-wait':'Waiting for operator',blocked:'Waiting for transfer',repair:'Equipment repair','repair-wait':'Waiting for technician','planned-stop':'Scheduled pause',idle:'Awaiting input'};
export function initLineStudy({onLayout,onState,onFocus,onStationFocus=()=>{}}) {
  const form=byId('line-form'),initial=defaultLineInputs();
  let study,playing=false,time=0,last=performance.now(),lastUI=0,busy=false,stale=true;
  const stationNames=['Prepare lower frame','Assemble frame','Install avionics','Configure and bench-check','Final assembly and inspection'];
  const inputLabels={count:'Parallel workstations',seconds:'Total cycle time in seconds',touch:'Operator work in seconds',defect:'First-pass failures in percent',area:'Footprint per workstation in square metres',cost:'Installed cost per workstation in dollars'};
  const field=(name,label,value,min,max,step='1')=>`<label>${label}<input name="${name}" type="number" value="${value}" min="${min}" max="${max}" step="${step}" required></label>`;
  byId('line-station-fields').innerHTML=initial.stages.map((stage,index)=>`<tr><th scope="row">${stage.name}</th>${[
    ['count',stage.count,1,4,1],['seconds',stage.seconds,1,3600,.1],['touch',stage.touch,0,3600,.1],['defect',stage.defect,0,100,.1],['area',stage.area,1,200,.1],['cost',stage.cost,0,1e7,1]
  ].map(([key,value,min,max,step])=>`<td><input aria-label="${stage.name}: ${inputLabels[key]}" name="s${index}-${key}" type="number" value="${value}" min="${min}" max="${max}" step="${step}" required></td>`).join('')}</tr>`).join('');
  const lossFields=[
    ['arrival','Kit arrival interval (s)',60,1,3600],['kits','Available kits',500,1,2000],['buffer','Waiting spaces / station',2,0,12],
    ['outputCapacity','Accepted-output capacity',8,1,100],['pickupInterval','Output collection interval (s)',900,1,7200],
    ['mtbf','Average operating time between breakdowns (s; 0 = no breakdowns)',0,0,86400],['repairSeconds','Equipment repair duration (s)',180,1,7200],['technicians','Shared maintenance technicians',1,1,3],
    ['reworkSeconds','Repair and recheck per attempt (s)',60,1,3600],['repairSuccess','Chance a repair passes recheck (%)',90,0,100],['maxReworks','Maximum repair attempts',2,0,5],
    ['stopAt','Scheduled pause starts (s)',12600,0,43200],['stopSeconds','Scheduled pause duration (s)',0,0,7200],['variationPercent','Assumed time variation (±%)',0,0,50],
  ];
  byId('line-loss-fields').innerHTML=lossFields.map(args=>field(...args)).join('');
  byId('line-objective-fields').innerHTML=[['maxResources','Maximum station resources',12,5,20],['maxOperators','Maximum operators',6,1,6],['maxArea','Maximum equipment footprint (m²)',160,1,1000],['weight-equipment','Equipment / capital weight',1,0,10],['weight-labor','Staffing weight',1,0,10],['weight-space','Footprint weight',1,0,10]].map(args=>field(...args)).join('');
  byId('line-requirements').innerHTML=`<table><thead><tr><th>Workstation</th><th>Product requirement and process check</th></tr></thead><tbody>${lineStages.map(stage=>`<tr><th scope="row">${stage.name}</th><td>${stage.requirement}</td></tr>`).join('')}</tbody></table>`;
  // Keep the interactive route in place while only its text changes during replay.
  const flow=byId('line-flow');
  flow.innerHTML=stationNames.map((name,index)=>`<li><button type="button" data-stage="${index}" aria-pressed="false"><strong>${name}</strong><span class="flow-resources"></span><small class="flow-state">Calculate a shift to see the work.</small><small class="flow-queue"></small></button></li>`).join('');
  const flowButtons=[...flow.querySelectorAll('button')];
  flowButtons.forEach((button,index)=>button.addEventListener('click',()=>{
    flowButtons.forEach(other=>other.setAttribute('aria-pressed',String(other===button)));
    onStationFocus(index);
  }));
  for(const [value,label] of [['run','Calculate output'],['search','Suggest a layout']]) form.querySelector(`button[value="${value}"]`).textContent=label;
  function read() {
    const input=defaultLineInputs(),values=new FormData(form);
    for(const key of Object.keys(input)) if(typeof input[key]==='number'&&values.has(key)) input[key]=Number(values.get(key));
    input.seconds=Number(values.get('minutes'))*60;
    input.auto=values.get('auto')==='true';input.timingProfile=values.get('timingProfile');input.variation=Number(values.get('variationPercent'))/100;
    input.weights=Object.fromEntries(['equipment','labor','space'].map(key=>[key,Number(values.get('weight-'+key))]));
    input.stages=input.stages.map((stage,index)=>({...stage,...Object.fromEntries(['count','seconds','touch','defect','area','cost'].map(key=>[key,Number(values.get(`s${index}-${key}`))]))}));
    return input;
  }
  function pause() {playing=false;byId('line-play').textContent='Play replay';}
  function setAvailability() {
    const disabled=!study||stale||busy;
    for(const id of ['line-play','line-time','line-export']) byId(id).disabled=disabled;
  }
  function markStale(message='Inputs changed. Calculate output again to update the forecast and replay.') {
    pause();stale=true;setAvailability();
    byId('line-result-state').textContent=study?'Previous calculation: '+message:message;
    byId('line-result-state').dataset.stale='true';
    byId('line-results').dataset.stale=String(Boolean(study));
    byId('line-results').classList.toggle('is-stale',Boolean(study));
    byId('line-study').querySelector('.evidence-tag').textContent='Inputs changed · calculate again';
    byId('line-scene-study').textContent=study?'Previous calculation: replay paused until recalculated.':'Calculate output to create a shift replay.';
  }
  function update() {
    if(!study) return;
    const snapshot=lineSnapshot(study.nominal,time);
    byId('line-time').value=time;byId('line-clock').textContent=n(time/60)+' min simulated';
    const counts=`${snapshot.good} accepted · ${snapshot.scrap} scrapped · ${snapshot.wip} in process`;
    byId('line-live-counts').textContent=counts;byId('line-scene-counts').textContent=counts;
    byId('line-monitor').innerHTML=`<h2>At ${n(time/60)} min in the shift</h2><p>${counts}</p><h3>Workstation state</h3><ol class="line-live-stations">${snapshot.stations.map((stage,index)=>`<li><strong>${stationNames[index]}</strong><span>${stage.units.map((unit,i)=>`Station ${i+1}: ${names[unit.state]??unit.state}${unit.job?' · assembly '+unit.job:''}`).join('<br>')}</span><small>${stage.queued} waiting · ${stage.completed} processed</small></li>`).join('')}</ol>`;
    snapshot.stations.forEach((stage,index)=>{
      const button=flowButtons[index],states=[...new Set(stage.units.map(unit=>names[unit.state]??unit.state))];
      button.querySelector('.flow-resources').textContent=`${stage.units.length} workstation${stage.units.length===1?'':'s'}`;
      button.querySelector('.flow-state').textContent=states.join(' · ');
      button.querySelector('.flow-queue').textContent=`${stage.queued} waiting · ${stage.completed} processed`;
      const state=stage.units.some(unit=>unit.state==='working')?'working':stage.units.find(unit=>unit.state!=='idle')?.state??'idle';
      button.dataset.state=state;
    });
    onState(snapshot);
  }
  function display(search,previous) {
    const r=study.nominal,input=study.input,metrics=designMetrics(input),target=input.target,met=r.good>=target;
    const baseline=study.designs.find(design=>design.operators===previous.operators&&design.counts.every((count,index)=>count===previous.stages[index].count));
    const comparison=search?`<details class="plan-comparison"><summary>Compare entered and suggested plans</summary><p>${study.designs.length} designs evaluated. ${met?'The selected plan meets the target in the nominal scenario.':'No evaluated design meets the target; this is the highest-output plan found.'}</p><div class="table-scroll"><table><thead><tr><th scope="col">Plan measure</th><th scope="col">Entered plan</th><th scope="col">Suggested plan</th></tr></thead><tbody><tr><th scope="row">Accepted assemblies</th><td>${baseline?.good??'—'}</td><td>${r.good}</td></tr><tr><th scope="row">Shared operators</th><td>${previous.operators}</td><td>${input.operators}</td></tr>${input.stages.map((stage,index)=>`<tr><th scope="row">${stationNames[index]}: workstations</th><td>${previous.stages[index].count}</td><td>${stage.count}</td></tr>`).join('')}</tbody></table></div><p>The search tests at most 24 designs and does not prove a global optimum. Search limits and priorities apply to the suggested plan.</p></details>`:'';
    byId('line-results').innerHTML=`<div class="forecast-heading"><h3>Full-shift forecast</h3><span class="target-badge" data-met="${met}">${met?'Target met':target-r.good+' short of target'}</span></div><div class="line-kpis"><div><small>ACCEPTED OUTPUT</small><strong>${r.good} / ${target}</strong><span>assemblies in ${n(input.seconds/60)} min</span></div><div><small>REQUIRED PACE</small><strong>${n(input.seconds/target)} s</strong><span>per accepted assembly</span></div><div><small>FIRST-PASS YIELD</small><strong>${r.firstPassYield===null?'—':n(r.firstPassYield*100)+'%'}</strong><span>finished assemblies only</span></div><div><small>OPERATOR TIME / ASSEMBLY</small><strong>${r.laborMinutesPerGood===null?'—':n(r.laborMinutesPerGood)+' min'}</strong><span>per accepted assembly</span></div></div><p>${study.conditionalTargetInterval?`Nominal output: ${r.good}. Sampled output: ${study.sampleRange.join('–')} accepted assemblies across ${study.samples.length} runs.`:`One deterministic scenario: ${r.good} accepted assemblies.`} Planning model · uncalibrated.</p><p>${metrics.equipment} workstations · ${input.operators} assembly operators + ${input.technicians} maintenance technician${input.technicians===1?'':'s'} · ${n(metrics.area)} m² equipment footprint. ${metrics.allPriced?'Entered installed equipment cost: $'+metrics.pricedCapital.toLocaleString()+'.':'Equipment costs are incomplete; ranking uses workstation count.'}</p>${comparison}`;
    const confidence=study.conditionalTargetInterval?`${study.targetMet} of ${study.samples.length} runs met demand. Conditional 95% Wilson interval: ${n(study.conditionalTargetInterval[0]*100)}–${n(study.conditionalTargetInterval[1]*100)}%. This describes sampling under the entered assumptions and excludes parameter uncertainty.`:'This scenario is deterministic. Repeating it does not establish statistical confidence.';
    const breakdown=[
      ['busy','Working, rework and scrap handling','#a5ce77'],['staffWait','Waiting for an operator','#e8bd68'],
      ['blocked','Waiting for transfer','#d59072'],['down','Breakdown and repair','#d57070'],
      ['planned','Scheduled pause','#ad98d5'],['unoccupied','Unoccupied / awaiting input','#71869a']
    ].map(([key,label,color])=>({key,label,color,seconds:r.stations.reduce((total,stage)=>total+stage[key],0)}));
    const total=breakdown.reduce((sum,item)=>sum+item.seconds,0);
    const key=breakdown.map(item=>`<span><i style="background:${item.color}"></i>${item.label}: ${n(item.seconds/60)} min (${n(total?item.seconds/total*100:0)}%)</span>`).join('');
    byId('line-analysis').innerHTML=`<h2>Where production time went</h2><p>Full-shift time across all workstations. Times add across parallel workstations.</p><div class="time-breakdown" role="img" aria-label="Workstation time breakdown; values listed below">${breakdown.map(item=>`<span style="width:${total?item.seconds/total*100:0}%;background:${item.color}" title="${item.label}: ${n(item.seconds/60)} min"></span>`).join('')}</div><div class="time-key">${key}</div><details class="analysis-details"><summary>Station details and model limits</summary><p>End-of-shift work in process: ${r.wip} · scrap: ${r.scrap} · equipment failures: ${r.repairs} · repair-and-recheck attempts: ${r.reworkAttempts} · mean accepted lead time: ${r.leadSeconds===null?'—':n(r.leadSeconds/60)+' min'}.</p><div class="table-scroll"><table><thead><tr><th>Workstation</th><th>Parallel stations</th><th>Productive utilization</th><th>Wait for operator</th><th>Blocked transfer</th><th>Equipment downtime</th><th>Scheduled pause</th><th>Unoccupied time</th></tr></thead><tbody>${r.stations.map((stage,index)=>`<tr><th scope="row">${stationNames[index]}</th><td>${stage.count}</td><td>${n(stage.utilization*100)}%</td><td>${n(stage.staffWait/60)} min</td><td>${n(stage.blocked/60)} min</td><td>${n(stage.down/60)} min</td><td>${n(stage.planned/60)} min</td><td>${n(stage.unoccupied/60)} min</td></tr>`).join('')}</tbody></table></div><p>Working time includes processing, rework and scrap handling. Downtime includes waiting for a technician and repair. Scheduled pause is time occupied work spent paused. Unoccupied time includes startup and waiting for incoming work. Work in process = admitted assemblies − accepted − scrapped. Material transfer time, inspection detection errors, worker travel and special-cause disruptions are outside this model. Search evaluates at most 24 designs and does not prove global optimality.</p></details><details class="analysis-details"><summary>Sampling and confidence</summary><p>${confidence} Factory predictive accuracy remains unvalidated.</p></details>`;
    byId('line-playback').hidden=false;byId('line-time').max=input.seconds;
    byId('line-results').dataset.stale='false';
    byId('line-results').classList.remove('is-stale');
    byId('line-result-state').dataset.stale='false';
    byId('line-result-state').textContent='Calculation complete. The forecast covers the full shift; replay starts at 0 min.';
    byId('line-scene-study').textContent=`Replay of the calculated ${n(input.seconds/60)} min shift · 120× speed.`;
    onLayout(study);update();
  }
  async function calculate(search=false,focus=true) {
    if(busy) return;
    markStale('Recalculation requested.');
    if(!form.reportValidity()) return;
    const input=read(),previous=structuredClone(input);busy=true;byId('line-error').hidden=true;setAvailability();
    const controls=[...form.elements],disabled=controls.map(control=>control.disabled);controls.forEach(control=>control.disabled=true);
    byId('line-calculating').textContent='Calculating the schedule…';
    try {
      study=await studyLine(input,{search,onProgress:count=>{byId('line-calculating').textContent=`${count} design${count===1?'':'s'} evaluated…`;}});
      time=0;
      study.input.stages.forEach((stage,index)=>form.elements.namedItem(`s${index}-count`).value=stage.count);
      form.elements.namedItem('operators').value=study.input.operators;
      display(search,previous);stale=false;
      byId('line-study').querySelector('.evidence-tag').textContent='Planning model · uncalibrated';
      if(focus) onFocus();
    } catch(error) {byId('line-error').textContent=error.message;byId('line-error').hidden=false;markStale('Recalculation failed. Check the inputs and calculate again.');}
    finally {controls.forEach((control,index)=>control.disabled=disabled[index]);byId('line-calculating').textContent='';busy=false;setAvailability();}
  }
  form.addEventListener('submit',event=>{event.preventDefault();calculate(event.submitter?.value==='search');});
  form.addEventListener('input',()=>markStale());
  form.addEventListener('change',()=>markStale());
  form.elements.namedItem('auto').addEventListener('change',()=>{
    const auto=form.elements.namedItem('auto').value==='true';
    form.elements.namedItem('s1-seconds').value=auto?192.6:220.6;form.elements.namedItem('s1-touch').value=auto?36:93;
  });
  byId('line-loss-example').onclick=()=>{
    for(const [key,value] of Object.entries({mtbf:7200,repairSeconds:180,reworkSeconds:60,repairSuccess:80,maxReworks:2,stopAt:12600,stopSeconds:900,'s3-defect':5,variationPercent:10})) form.elements.namedItem(key).value=value;
    markStale('Example assumptions loaded. Calculate output again.');
  };
  byId('line-export').onclick=()=>{
    if(!study||stale||busy) return;
    const url=URL.createObjectURL(new Blob([JSON.stringify(study,null,2)],{type:'application/json'}));
    const link=document.createElement('a');link.href=url;link.download='x500-line-study.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  byId('line-play').onclick=()=>{if(!study||stale||busy) return;onFocus();if(time>=study.input.seconds) time=0;playing=!playing;last=performance.now();byId('line-play').textContent=playing?'Pause replay':'Play replay';update();};
  byId('line-time').oninput=()=>{if(!study||stale||busy) return;pause();time=Number(byId('line-time').value);onFocus();update();};
  document.addEventListener('visibilitychange',()=>{last=performance.now();});
  setAvailability();
  return {pause,focus(){if(study){onFocus();update();}else calculate(false);},calculate,
    tick(now){if(playing&&!stale&&!document.hidden&&study){time=Math.min(study.input.seconds,time+(now-last)/1000*120);if(now-lastUI>=150||time>=study.input.seconds){update();lastUI=now;}if(time>=study.input.seconds) pause();}last=now;}};
}
