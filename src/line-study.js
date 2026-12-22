import {defaultLineInputs,lineStages,studyLine,lineSnapshot,designMetrics} from './line-model.js';
import './line-study.css';
import {dashboardScenario,dashboardReplay} from './production-dashboard.js';

const byId=id=>document.getElementById(id);
const n=value=>Number(value).toFixed(1);
const names={working:'Working',rework:'Repair and recheck','scrap-handling':'Scrap handling','staff-wait':'Waiting for operator',blocked:'Blocked',repair:'Equipment repair','repair-wait':'Waiting for technician','planned-stop':'Scheduled pause',idle:'Awaiting input'};
export function initLineStudy({onLayout,onState,onFocus,onStationFocus=()=>{},onBaseline=()=>{}}) {
  const form=byId('line-form'),initial=defaultLineInputs();
  let baseline,study,suggestion,playing=false,time=0,last=performance.now(),lastUI=0,busy=false,stale=true;
  const stationNames=['Lower-frame prep','Frame assembly','Avionics installation','Bench test','Final assembly & inspection'];
  initial.auto=false;
  Object.assign(initial.stages[1],{seconds:220.6,touch:93});
  let selectedStage=null;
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
  function selectStation(index) {
    const button=flowButtons[index];
    flowButtons.forEach(other=>other.setAttribute('aria-pressed',String(other===button)));
    selectedStage=index;
    byId('station-details').hidden=false;
    byId('station-detail-name').textContent=stationNames[index];
    byId('watch-cell').hidden=index!==1;
    update();
    byId('station-detail-requirement').textContent=lineStages[index].requirement;
    byId('loading-method').hidden=index!==1;
    syncStationInputs();
    onStationFocus(index);
  }
  flowButtons.forEach((button,index)=>button.addEventListener('click',()=>selectStation(index)));
  for(const key of ['count','seconds','touch','defect']) {
    const label=document.createElement('label');
    label.dataset.field=key;
    const input=document.createElement('input');
    input.type='number';
    label.append(inputLabels[key],input);
    byId('station-detail-inputs').append(label);
    input.addEventListener('input',()=>{
      const control=form.elements.namedItem('s'+selectedStage+'-'+key);
      control.value=input.value;
      markStale();
    });
  }
  function syncStationInputs() {
    if(selectedStage===null) return;
    for(const label of byId('station-detail-inputs').querySelectorAll('label')) {
      const original=form.elements.namedItem('s'+selectedStage+'-'+label.dataset.field);
      const input=label.querySelector('input');
      for(const attribute of ['min','max','step']) input.setAttribute(attribute,original.getAttribute(attribute));
      input.value=original.value;
    }
  }
  function updateTakt() {
    const target=Number(form.elements.namedItem('target').value);
    const minutes=Number(form.elements.namedItem('minutes').value);
    byId('line-takt').textContent=target>0&&minutes>0?'Takt time: '+n(minutes*60/target)+' s per required good unit':'';
  }
  function read() {
    const input=defaultLineInputs(),values=new FormData(form);
    for(const key of Object.keys(input)) if(typeof input[key]==='number'&&values.has(key)) input[key]=Number(values.get(key));
    input.seconds=Number(values.get('minutes'))*60;
    input.auto=values.get('auto')==='true';input.timingProfile=values.get('timingProfile');input.variation=Number(values.get('variationPercent'))/100;
    input.weights=Object.fromEntries(['equipment','labor','space'].map(key=>[key,Number(values.get('weight-'+key))]));
    input.stages=input.stages.map((stage,index)=>({...stage,...Object.fromEntries(['count','seconds','touch','defect','area','cost'].map(key=>[key,Number(values.get(`s${index}-${key}`))]))}));
    return input;
  }
  function pause() {
    const wasPlaying=playing;
    playing=false;
    byId('line-play').textContent='Play shift';
    if(wasPlaying) update();
  }
  function setAvailability() {
    const disabled=!study||stale||busy;
    for(const id of ['line-play','line-time','line-export']) byId(id).disabled=disabled;
    byId('suggest-layout').hidden=disabled||study.nominal.good>=study.input.target;
    for(const input of byId('station-detail-inputs').querySelectorAll('input')) input.disabled=busy;
    byId('apply-layout').disabled=busy;
  }
  function clearSuggestion() {
    suggestion=undefined;
    byId('layout-suggestion').hidden=true;
    byId('apply-layout').hidden=true;
  }
  function markStale(message='Inputs changed. Run the comparison again to update the results and replay.') {
    pause();stale=true;clearSuggestion();updateTakt();setAvailability();
    byId('line-result-state').textContent=study?'Previous calculation: '+message:message;
    byId('line-result-state').dataset.stale='true';
    byId('line-results').dataset.stale=String(Boolean(study));
    byId('dashboard-stale').hidden=!study;
    byId('line-results').classList.toggle('is-stale',Boolean(study));
    byId('line-study').querySelector('.evidence-tag').textContent='Inputs changed · calculate again';
  }
  function update() {
    if(!study) return;
    const snapshot=lineSnapshot(study.nominal,time);
    byId('line-time').value=time;byId('line-clock').textContent=n(time/60)+' min simulated';
    dashboardReplay(snapshot,study.input.seconds);
    snapshot.stations.forEach((stage,index)=>{
      const button=flowButtons[index],states=[...new Set(stage.units.map(unit=>names[unit.state]??unit.state))];
      button.querySelector('.flow-resources').textContent=`${stage.units.length} workstation${stage.units.length===1?'':'s'}`;
      button.querySelector('.flow-state').textContent=states.join(' · ');
      button.querySelector('.flow-queue').textContent=`${stage.queued} waiting · ${stage.completed} processed`;
      const state=stage.units.some(unit=>unit.state==='working')?'working':stage.units.find(unit=>unit.state!=='idle')?.state??'idle';
      button.dataset.state=state;
    });
    if(selectedStage!==null) {
      const station=snapshot.stations[selectedStage];
      byId('station-detail-state').textContent=station.queued+' waiting. '+station.units.map((unit,index)=>
        'Workstation '+(index+1)+': '+(names[unit.state]??unit.state)+(unit.job?' (assembly '+unit.job+')':'')).join('. ');
    }
    onState(snapshot,playing,Number(byId('line-speed').value));
  }
  function display() {
    const r=study.nominal,input=study.input,metrics=designMetrics(input),target=input.target;
    const describe=(run)=>{
      const output=run.nominal;
      const gap=output.good-run.input.target;
      const fpy=output.firstPassYield;
      return [
        output.good+' / '+run.input.target+' ('+(gap===0?'target met':Math.abs(gap)+(gap<0?' short':' above target'))+')',
        n(output.good/(run.input.seconds/3600))+' good units/hour',
        fpy===null?'N/A':n(fpy*100)+'%',
        String(output.wip),
      ];
    };
    const original=describe(baseline), compared=describe(study);
    const labels=['Good units per shift','Throughput rate','First-pass yield','End-of-shift WIP'];
    const rows=labels.map((label,index)=>'<tr><th scope="row">'+label+'</th><td>'+original[index]+'</td><td>'+compared[index]+'</td></tr>').join('');
    const blocked=r.stations.reduce((max,station)=>station.blocked>max.blocked?station:max);
    const observed=blocked.blocked>0?stationNames[blocked.index]+' accumulated '+n(blocked.blocked/60)+' workstation-minutes waiting for transfer.':'No workstation time was lost waiting for transfer in this run.';
    byId('line-results').innerHTML='<div class="table-scroll"><table><thead><tr><th scope="col">Modeled measure</th><th scope="col">Baseline</th><th scope="col">Your scenario</th></tr></thead><tbody>'+rows+'</tbody></table></div><p>'+observed+'</p><p>'+metrics.equipment+' workstations, '+input.operators+' assembly operators and '+n(metrics.area)+' m² equipment footprint.</p>';
    const confidence=study.conditionalTargetInterval?`${study.targetMet} of ${study.samples.length} runs met demand. Conditional 95% Wilson interval: ${n(study.conditionalTargetInterval[0]*100)}–${n(study.conditionalTargetInterval[1]*100)}%. This describes sampling under the entered assumptions and excludes parameter uncertainty.`:'This scenario is deterministic. Repeating it does not establish statistical confidence.';
    const breakdown=[
      ['busy','Working, rework and scrap handling','#a5ce77'],['staffWait','Waiting for an operator','#e8bd68'],
      ['blocked','Waiting for transfer','#d59072'],['down','Breakdown and repair','#d57070'],
      ['planned','Scheduled pause','#ad98d5'],['unoccupied','Unoccupied / awaiting input','#71869a']
    ].map(([key,label,color])=>({key,label,color,seconds:r.stations.reduce((total,stage)=>total+stage[key],0)}));
    const total=breakdown.reduce((sum,item)=>sum+item.seconds,0);
    const key=breakdown.map(item=>`<span><i style="background:${item.color}"></i>${item.label}: ${n(item.seconds/60)} min (${n(total?item.seconds/total*100:0)}%)</span>`).join('');
    byId('line-analysis').innerHTML=`<h2>Where production time went</h2><p>Full-shift time across all workstations. Times add across parallel workstations.</p><div class="time-breakdown" role="img" aria-label="Workstation time breakdown; values listed below">${breakdown.map(item=>`<span style="width:${total?item.seconds/total*100:0}%;background:${item.color}" title="${item.label}: ${n(item.seconds/60)} min"></span>`).join('')}</div><div class="time-key">${key}</div><details class="analysis-details"><summary>Station details and model limits</summary><p>End-of-shift work in process: ${r.wip} · scrap: ${r.scrap} · equipment failures: ${r.repairs} · repair-and-recheck attempts: ${r.reworkAttempts} · direct labor: ${r.laborMinutesPerGood===null?'—':n(r.laborMinutesPerGood)+' operator min/good unit'} · mean accepted lead time: ${r.leadSeconds===null?'—':n(r.leadSeconds/60)+' min'}.</p><div class="table-scroll"><table><thead><tr><th>Workstation</th><th>Parallel stations</th><th>Productive utilization</th><th>Wait for operator</th><th>Blocked transfer</th><th>Equipment downtime</th><th>Scheduled pause</th><th>Unoccupied time</th></tr></thead><tbody>${r.stations.map((stage,index)=>`<tr><th scope="row">${stationNames[index]}</th><td>${stage.count}</td><td>${n(stage.utilization*100)}%</td><td>${n(stage.staffWait/60)} min</td><td>${n(stage.blocked/60)} min</td><td>${n(stage.down/60)} min</td><td>${n(stage.planned/60)} min</td><td>${n(stage.unoccupied/60)} min</td></tr>`).join('')}</tbody></table></div><p>Working time includes processing, rework and scrap handling. Downtime includes waiting for a technician and repair. Scheduled pause is time occupied work spent paused. Unoccupied time includes startup and waiting for incoming work. Work in process = admitted assemblies − accepted − scrapped. Material transfer time, inspection detection errors, worker travel and special-cause disruptions are outside this model. Search evaluates at most 24 designs and does not prove global optimality.</p></details><details class="analysis-details"><summary>Sampling and confidence</summary><p>${confidence} Factory predictive accuracy remains unvalidated.</p></details>`;
    byId('line-playback').hidden=false;byId('line-time').max=input.seconds;
    byId('line-results').dataset.stale='false';
    byId('line-results').classList.remove('is-stale');
    byId('line-study').querySelector('.evidence-tag').textContent='Simulation · assumed inputs';
    byId('line-result-state').dataset.stale='false';
    byId('line-result-state').textContent='Calculation complete. The forecast covers the full shift; replay clock shows its current position.';
    dashboardScenario(study);
    onLayout(study);update();
  }
  async function calculate(search=false,focus=true) {
    if(busy) return;
    if(!search) markStale('Recalculation requested.');
    else if(stale||!study||study.nominal.good>=study.input.target) return;
    else pause();
    const invalid=[...form.elements].find(control=>control.willValidate&&!control.validity.valid);
    if(invalid) {
      for(let container=invalid.parentElement;container;container=container.parentElement) {
        if(container.tagName==='DETAILS') container.open=true;
      }
      invalid.reportValidity();
      return;
    }
    const input=search?study.input:read();
    busy=true;
    byId('line-error').hidden=true;
    const controls=[...form.elements],disabled=controls.map(control=>control.disabled);
    controls.forEach(control=>control.disabled=true);
    setAvailability();
    byId('line-calculating').textContent=search?'Testing alternative layouts…':'Calculating the schedule…';
    try {
      const result=await studyLine(input,{search});
      if(search) {
        showSuggestion(result);
        return;
      }
      study=result;
      if (!baseline) {
        baseline=result;
        onBaseline(baseline);
      }
      time=0;
      stale=false;
      display();
      if(focus) onFocus();
    } catch(error) {
      byId('line-error').textContent=error.message;
      byId('line-error').hidden=false;
      if(!search) markStale('Recalculation failed. Check the inputs and try again.');
    } finally {
      controls.forEach((control,index)=>control.disabled=disabled[index]);
      byId('line-calculating').textContent='';
      busy=false;
      setAvailability();
    }
  }
  function showSuggestion(result) {
    suggestion=result;
    const changes=result.input.stages.flatMap((stage,index)=>{
      const delta=stage.count-study.input.stages[index].count;
      return delta?[stationNames[index]+' '+(delta>0?'+':'')+delta+(Math.abs(delta)===1?' workstation':' workstations')]:[];
    });
    const labor=result.input.operators-study.input.operators;
    if(labor) changes.unshift('Assembly operators '+(labor>0?'+':'')+labor);
    const gap=result.input.target-result.nominal.good;
    const panel=byId('layout-suggestion');
    panel.textContent=(gap>0?'Best tested layout: '+gap+' units short. ':'Suggested layout meets the target in this run. ')+result.nominal.good+' good units per shift. '+(changes.length?changes.join(', ')+'.':'Same staffing and workstations.')+' '+result.designs.length+' layouts tested.';
    panel.hidden=false;
    byId('apply-layout').hidden=false;
    panel.scrollIntoView({block:'nearest'});
  }
  byId('apply-layout').onclick=()=>{
    if(!suggestion||stale||busy) return;
    pause();
    study=suggestion;
    clearSuggestion();
    form.elements.namedItem('operators').value=study.input.operators;
    study.input.stages.forEach((stage,index)=>form.elements.namedItem('s'+index+'-count').value=stage.count);
    syncStationInputs();
    time=0;
    display();
    byId('line-export').focus();
  };
  form.addEventListener('submit',event=>{event.preventDefault();calculate(event.submitter?.value==='search');});
  form.addEventListener('input',()=>{
    syncStationInputs();
    markStale();
  });
  form.addEventListener('change',()=>markStale());
  form.elements.namedItem('auto').addEventListener('change',()=>{
    const auto=form.elements.namedItem('auto').value==='true';
    form.elements.namedItem('s1-seconds').value=auto?192.6:220.6;
    form.elements.namedItem('s1-touch').value=auto?36:93;
    syncStationInputs();
    markStale();
  });
  updateTakt();
  byId('line-loss-example').onclick=()=>{
    for(const [key,value] of Object.entries({mtbf:7200,repairSeconds:180,reworkSeconds:60,repairSuccess:80,maxReworks:2,stopAt:12600,stopSeconds:900,'s3-defect':5,variationPercent:10})) form.elements.namedItem(key).value=value;
    markStale('Example assumptions loaded. Run the comparison to see the results.');
  };
  byId('line-export').onclick=()=>{
    if(!study||stale||busy) return;
    const url=URL.createObjectURL(new Blob([JSON.stringify({schemaVersion:1,baseline,scenario:study},null,2)],{type:'application/json'}));
    const link=document.createElement('a');link.href=url;link.download='x500-shift-comparison.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  byId('line-play').onclick=()=>{if(!study||stale||busy) return;onFocus();if(time>=study.input.seconds) time=0;playing=!playing;last=performance.now();byId('line-play').textContent=playing?'Pause shift':'Play shift';update();};
  byId('line-time').oninput=()=>{
    if(!study||stale||busy) return;
    const requestedTime=Number(byId('line-time').value);
    pause();
    time=requestedTime;
    onFocus();
    update();
  };
  document.addEventListener('visibilitychange',()=>{last=performance.now();});
  setAvailability();
  return {pause,selectStation,selectedLoading(){return study?.input.auto??false;},focus(){if(study){onFocus();update();}else calculate(false);},calculate,
    tick(now){if(playing&&!stale&&!document.hidden&&study){time=Math.min(study.input.seconds,time+(now-last)/1000*Number(byId('line-speed').value));if(now-lastUI>=85||time>=study.input.seconds){update();lastUI=now;}if(time>=study.input.seconds) pause();}last=now;}};
}
