import {defaultLineInputs,lineStages,studyLine,lineSnapshot,designMetrics} from './line-model.js';
import './line-study.css';
import {makeCycle} from './cell.js';
import {createFrameReplay,frameReplayAt,frameReplayStops} from './frame-replay.js';
import {dashboardScenario,dashboardReplay} from './production-dashboard.js';
import {guidedHandoff} from './guided-handoff.js';

const byId=id=>document.getElementById(id);
const n=value=>Number(value).toFixed(1);
const names={working:'Working',rework:'Repair and recheck','scrap-handling':'Scrap handling','staff-wait':'Waiting for operator',blocked:'Blocked',loading:'Receiving assembly',transfer:'Assembly in transfer',repair:'Equipment repair','repair-wait':'Waiting for technician','planned-stop':'Scheduled pause',idle:'Awaiting input'};
export function initLineStudy({onLayout,onState,onFocus,onStationFocus=()=>{},onBaseline=()=>{},onFrameView=()=>{},onTrack=()=>{},onWholeLine=()=>{}}) {
  const form=byId('line-form'),initial=defaultLineInputs();
  let baseline,baselineGuide,study,suggestion,playing=false,time=0,last=performance.now(),lastUI=0,busy=false,stale=true;
  const searchButton=byId('suggest-layout');
  const stationNames=['Lower-frame prep','Frame assembly','Avionics installation','Bench test','Final assembly & inspection'];
  initial.auto=false;
  Object.assign(initial.stages[1],{seconds:220.6,touch:93});
  let selectedStage=null, preview=false, detail, guide;
  let changedCounts=[];
  const run=()=>guide?baseline:preview?suggestion:study;
  const play=byId('line-play');
  const speedControl=byId('line-speed');
  const readout=byId('frame-replay-readout');
  const frameControls=byId('frame-controls');
  const timeline=byId('line-time');
  const framePrevious=byId('frame-prev'),frameNext=byId('frame-next');
  const watch=byId('watch-cell');
  let overviewSpeed=speedControl.value;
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
    closeFrame();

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
    const input={...defaultLineInputs(),timedTransfers:true},values=new FormData(form);
    for(const key of Object.keys(input)) if(typeof input[key]==='number'&&values.has(key)) input[key]=Number(values.get(key));
    input.seconds=Number(values.get('minutes'))*60;
    input.auto=values.get('auto')==='true';input.timingProfile=values.get('timingProfile');input.variation=Number(values.get('variationPercent'))/100;
    input.weights=Object.fromEntries(['equipment','labor','space'].map(key=>[key,Number(values.get('weight-'+key))]));
    input.stages=input.stages.map((stage,index)=>({...stage,...Object.fromEntries(['count','seconds','touch','defect','area','cost'].map(key=>[key,Number(values.get(`s${index}-${key}`))]))}));
    return input;
  }
  function updatePlayLabel() {
    play.textContent=detail?(playing?'Pause assembly':'Play assembly'):(playing?'Pause shift':'Play shift');
  }
  function pause() {
    const wasPlaying=playing;
    playing=false;
    updatePlayLabel();
    if(wasPlaying) update();
  }
  function setAvailability() {
    const disabled=!study||stale||busy;
    for(const id of ['line-play','line-time','line-export','line-step']) byId(id).disabled=disabled;
    byId('layout-next-step').hidden=!study||stale||Boolean(suggestion)||study.nominal.good>=study.input.target;
    searchButton.disabled=busy;
    for(const input of byId('station-detail-inputs').querySelectorAll('input')) input.disabled=busy;
    byId('apply-layout').disabled=busy;
    byId('preview-layout').disabled=busy;
    byId('follow-project-frame').disabled=disabled||!baselineGuide;
    watch.hidden=!study;
    watch.disabled=disabled||!run()?.nominal.parts.some(part=>part.trace.some(event=>event.stage===1&&event.frame));
    updateFrameControls();
  }
  function clearSuggestion() {
    if(preview) {
      preview=false;
      display();
    }
    suggestion=undefined;
    byId('line-proposal').hidden=true;
  }
  function markStale(message='Settings changed. Run the current setup to update the result.') {
    closeGuide();pause();closeFrame();stale=true;clearSuggestion();updateTakt();setAvailability();
    byId('line-result-state').textContent=message;
    byId('line-result-state').dataset.stale='true';
    byId('line-results').dataset.stale=String(Boolean(study));
    byId('dashboard-stale').hidden=!study;
    byId('line-results').classList.toggle('is-stale',Boolean(study));
    byId('line-study').querySelector('.evidence-tag').textContent='Inputs changed · calculate again';
  }
  function update() {
    if(!study) return;
    const {input,nominal}=run();
    const snapshot=lineSnapshot(nominal,time);
    byId('line-time').value=time;
    byId('line-clock').textContent=detail||speedControl.value==='1'?time.toFixed(3)+' s into shift':n(time/60)+' min simulated';
    dashboardReplay(snapshot,input.seconds);
    const pickup=Math.floor(time/input.pickupInterval)*input.pickupInterval;
    const onRack=snapshot.output.filter(item=>item.time>=pickup).length;
    const buffer=input.buffer?'Frame buffer '+snapshot.stations[1].queued+'/'+input.buffer:'No frame buffer';
    byId('dashboard-buffer').textContent=buffer+' · Output rack '+onRack+'/'+input.outputCapacity+(onRack>10?' (10 shown)':'');
    snapshot.stations.forEach((stage,index)=>{
      const button=flowButtons[index],states=[...new Set(stage.units.map(unit=>names[unit.state]??unit.state))];
      button.querySelector('.flow-resources').textContent=`${stage.units.length} workstation${stage.units.length===1?'':'s'}`;
      button.querySelector('.flow-state').textContent=states.join(' · ');
      button.querySelector('.flow-queue').textContent=input.buffer?`${stage.queued}/${input.buffer} waiting`:'No buffer';
      const state=stage.units.some(unit=>unit.state==='working')?'working':stage.units.find(unit=>unit.state!=='idle')?.state??'idle';
      button.dataset.state=state;
    });
    if(selectedStage!==null) {
      const station=snapshot.stations[selectedStage];
      byId('station-detail-state').textContent=station.queued+' waiting. '+station.units.map((unit,index)=>
        'Workstation '+(index+1)+': '+(names[unit.state]??unit.state)+(unit.job?' (assembly '+unit.job+')':'')).join('. ');
    }
    onState(snapshot);
    updateGuide(snapshot);
    updateFrameReadout();
    updateFrameControls();
    updatePlayLabel();
  }
  function display() {
    const current=run();
    const r=current.nominal,input=current.input,metrics=designMetrics(input);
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
    const original=describe(baseline), compared=describe(current);
    const labels=['Good units per shift','Throughput rate','First-pass yield','End-of-shift WIP'];
    const rows=labels.map((label,index)=>'<tr><th scope="row">'+label+'</th><td>'+original[index]+'</td><td>'+compared[index]+'</td></tr>').join('');
    const blocked=r.stations.reduce((max,station)=>station.blocked>max.blocked?station:max);
    const observed=blocked.blocked>0?stationNames[blocked.index]+' accumulated '+n(blocked.blocked/60)+' workstation-minutes waiting for transfer.':'No workstation time was lost waiting for transfer in this run.';
    const comparedName=guide?'Guided baseline':preview?'Proposed setup':current===baseline?'Current setup':'Applied setup';
    byId('line-results').innerHTML='<div class="table-scroll"><table><thead><tr><th scope="col">Modeled measure</th><th scope="col">Baseline</th><th scope="col">'+comparedName+'</th></tr></thead><tbody>'+rows+'</tbody></table></div><p>'+observed+'</p><p>'+metrics.equipment+' workstations, '+input.operators+' assembly operators and '+n(metrics.area)+' m² equipment footprint.</p>';
    const confidence=current.conditionalTargetInterval?`${current.targetMet} of ${current.samples.length} runs met demand. Conditional 95% Wilson interval: ${n(current.conditionalTargetInterval[0]*100)}–${n(current.conditionalTargetInterval[1]*100)}%. This describes sampling under the entered assumptions and excludes parameter uncertainty.`:'This scenario is deterministic. Repeating it does not establish statistical confidence.';
    const breakdown=[
      ['busy','Working, rework and scrap handling','#a5ce77'],['staffWait','Waiting for an operator','#e8bd68'],
      ['blocked','Waiting for transfer space','#d59072'],['handling','Material transfer and loading','#729e9b'],['down','Breakdown and repair','#d57070'],
      ['planned','Scheduled pause','#ad98d5'],['unoccupied','Unoccupied / awaiting input','#71869a']
    ].map(([key,label,color])=>({key,label,color,seconds:r.stations.reduce((total,stage)=>total+stage[key],0)}));
    const total=breakdown.reduce((sum,item)=>sum+item.seconds,0);
    const key=breakdown.map(item=>`<span><i style="background:${item.color}"></i>${item.label}: ${n(item.seconds/60)} min (${n(total?item.seconds/total*100:0)}%)</span>`).join('');
    byId('line-analysis').innerHTML=`<h2>Where production time went</h2><p>Full-shift time across all workstations. Times add across parallel workstations.</p><div class="time-breakdown" role="img" aria-label="Workstation time breakdown; values listed below">${breakdown.map(item=>`<span style="width:${total?item.seconds/total*100:0}%;background:${item.color}" title="${item.label}: ${n(item.seconds/60)} min"></span>`).join('')}</div><div class="time-key">${key}</div><details class="analysis-details"><summary>Station details and model limits</summary><p>End-of-shift work in process: ${r.wip} · scrap: ${r.scrap} · equipment failures: ${r.repairs} · repair-and-recheck attempts: ${r.reworkAttempts} · direct labor: ${r.laborMinutesPerGood===null?'—':n(r.laborMinutesPerGood)+' operator min/good unit'} · mean accepted lead time: ${r.leadSeconds===null?'—':n(r.leadSeconds/60)+' min'}.</p><div class="table-scroll"><table><thead><tr><th>Workstation</th><th>Parallel stations</th><th>Productive utilization</th><th>Wait for operator</th><th>Blocked transfer</th><th>Equipment downtime</th><th>Scheduled pause</th><th>Unoccupied time</th></tr></thead><tbody>${r.stations.map((stage,index)=>`<tr><th scope="row">${stationNames[index]}</th><td>${stage.count}</td><td>${n(stage.utilization*100)}%</td><td>${n(stage.staffWait/60)} min</td><td>${n(stage.blocked/60)} min</td><td>${n(stage.down/60)} min</td><td>${n(stage.planned/60)} min</td><td>${n(stage.unoccupied/60)} min</td></tr>`).join('')}</tbody></table></div><p>Working time includes processing, rework and scrap handling. Downtime includes waiting for a technician and repair. Scheduled pause is time occupied work spent paused. Unoccupied time includes startup and waiting for incoming work. Work in process = admitted assemblies − accepted − scrapped. The model times each carrier route and assumes a carrier is available for every transfer. The prep route includes lifting, turning and docking. Inspection detection errors, worker travel and special-cause disruptions are outside this model. Search evaluates at most 24 designs and does not prove global optimality.</p></details><details class="analysis-details"><summary>Sampling and confidence</summary><p>${confidence} Factory predictive accuracy remains unvalidated.</p></details>`;
    byId('line-playback').hidden=false;byId('line-time').max=input.seconds;
    byId('line-results').dataset.stale='false';
    byId('line-results').classList.remove('is-stale');
    byId('line-study').querySelector('.evidence-tag').textContent='Simulation · assumed inputs';
    byId('line-result-state').dataset.stale='false';
    const gap=study.input.target-study.nominal.good;
    const verdict=gap===0?'Target met.':gap>0?`${gap} short.`:`${-gap} above target.`;
    byId('line-result-state').textContent=
      `Current setup · ${study.nominal.good} of ${study.input.target} good assemblies per shift. ${verdict}`;
    dashboardScenario(current);
    byId('dashboard-scenario').textContent=(guide?'Guided baseline · ':preview?'Proposed · ':'Applied · ')+byId('dashboard-scenario').textContent;
    const counts=preview?study.input.stages.map(stage=>stage.count):changedCounts;
    onLayout(current,counts);
    update();
  }
  async function calculate(search=false,focus=true) {
    if(busy) return;
    closeGuide();
    if(!search) markStale('');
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
    const invalidTiming=input.stages.findIndex(stage=>stage.touch>stage.seconds);
    if(invalidTiming>=0) {
      const cycle=form.elements.namedItem('s'+invalidTiming+'-seconds');
      for(let parent=cycle.parentElement;parent;parent=parent.parentElement) if(parent.tagName==='DETAILS') parent.open=true;
      byId('line-error').textContent=stationNames[invalidTiming]+' cycle time must be at least as long as operator work.';
      byId('line-error').hidden=false;
      cycle.focus();
      return;
    }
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
      closeFrame();
      changedCounts=[];
      study=result;
      if (!baseline) {
        baseline=result;
        baselineGuide=guidedHandoff(result.nominal,result.input);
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
      if(search&&suggestion) {
        const next=byId('preview-layout');
        (next.hidden?byId('layout-suggestion'):next).focus({preventScroll:true});
      }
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
    const goal=gap>0?`Still ${gap} short.`:'Meets the target.';
    const comparison=`Proposed forecast: ${result.nominal.good} good assemblies per shift (current setup: ${study.nominal.good}). ${goal}`;
    panel.textContent=changes.length
      ?`${comparison} ${changes.join(' · ')}.`
      :`The current setup had the highest output of the ${result.designs.length} tested. ${goal}`;
    panel.tabIndex=-1;
    byId('line-proposal').hidden=false;
    const button=byId('preview-layout');
    button.hidden=!changes.length;
    byId('apply-layout').hidden=!changes.length;
    button.textContent='Preview on floor';
    button.setAttribute('aria-pressed','false');
    byId('station').scrollIntoView({block:'start',behavior:'instant'});
  }
  byId('preview-layout').onclick=()=>{
    if(!suggestion||stale||busy) return;
    closeGuide();
    pause();
    closeFrame();
    preview=!preview;
    byId('preview-layout').textContent=preview?'Show current setup':'Preview on floor';
    byId('preview-layout').setAttribute('aria-pressed',String(preview));
    display();
  };
  byId('apply-layout').onclick=()=>{
    if(!suggestion||stale||busy) return;
    closeGuide();
    pause();
    closeFrame();
    changedCounts=study.input.stages.map(stage=>stage.count);
    study=suggestion;
    preview=false;
    clearSuggestion();
    form.elements.namedItem('operators').value=study.input.operators;
    study.input.stages.forEach((stage,index)=>form.elements.namedItem('s'+index+'-count').value=stage.count);
    syncStationInputs();
    display();
    play.focus({preventScroll:true});
  };
  searchButton.onclick=()=>calculate(true);
  form.addEventListener('submit',event=>{event.preventDefault();calculate();});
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
    markStale('Example assumptions loaded. Run the current setup to see the result.');
  };
  byId('line-export').onclick=()=>{
    if(!study||stale||busy) return;
    const url=URL.createObjectURL(new Blob([JSON.stringify({schemaVersion:1,baseline,scenario:run(),layoutStatus:preview?'proposed':'applied'},null,2)],{type:'application/json'}));
    const link=document.createElement('a');link.href=url;link.download='x500-shift-comparison.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  function closeFrame() {
    if(!detail) return;
    pause();
    detail=undefined;
    speedControl.value=overviewSpeed;
    speedControl.disabled=false;
    byId('line-step').hidden=true;
    timeline.min='0';
    timeline.max=run().input.seconds;
    timeline.step='1';
    readout.hidden=true;
    watch.textContent='Follow frame assembly';
    onFrameView(false);
    updatePlayLabel();
  }
  function frameAt(clock) {
    if(!detail) return;
    const phase=frameReplayAt(detail.part,clock);
    return {phase,cell:detail.replay.seek(phase.recipeTime)};
  }
  function updateFrameReadout() {
    const frame=frameAt(time);
    if(!frame) return;
    const label=frame.phase.active
      ? (frame.cell.op?.label??'Frame work complete')+(frame.cell.op?.joint===undefined?'':' · J'+String(frame.cell.op.joint+1).padStart(2,'0'))
      : frame.phase.state;
    const operation=byId('frame-replay-operation');
    const summary=label+' · '+frame.cell.accepted.size+'/16 joints accepted';
    if(operation.textContent!==summary) operation.textContent=summary;
    byId('line-step').disabled=stale||busy||time>=detail.stops.at(-1)-1e-7;

  }
  const guidePanel=byId('guided-handoff');
  const guideSteps=byId('guided-steps');

  function closeGuide() {
    if(!guide) return;
    pause();
    closeFrame();
    time=guide.previousTime;
    guide=undefined;
    guidePanel.hidden=true;
    onTrack(null);
    onWholeLine();
    display();
  }

  function updateGuide(snapshot) {
    if(!guide) return;
    const {part,steps,wait}=baselineGuide;
    const id=part.id;
    const waiting=snapshot.stations[1].queued;
    const room=baseline.input.buffer;
    const maxRooms=room+baseline.input.stages[1].count;
    const transfer=snapshot.transfers.find(item=>item.job===id);
    const held=snapshot.stations[0].units.some(unit=>unit.job===id&&unit.state==='blocked');
    const queued=snapshot.stations[1].queue.includes(id);
    const prep=snapshot.stations[0].units.some(unit=>unit.job===id&&unit.state==='working');
    const step=detail?(time>=steps.at(-1).time-1e-7?'release':'fasten'):
      held?'blocked':transfer?.from.kind==='dispatch'&&transfer.from.stage===0?'moving':queued?'queued':prep?'prep':'';
    Array.from(guideSteps.children).forEach((button,index)=>button.setAttribute('aria-pressed',String(steps[index].id===step)));
    const text={
      prep:'The pallet stays at prep while the operator fits the lower-frame parts.',
      blocked:`The frame stays at prep for ${wait.toFixed(1)} seconds. ${room>0&&waiting===room?'The frame buffer is full.':`All ${maxRooms} receiving positions are occupied or reserved.`}`,
      moving:'A place opens and is reserved for this pallet. The cart carries the same frame across.',
      queued:`The pallet is in the frame buffer. ${waiting} of ${room} waiting spaces are occupied.`,
      fasten:'The fixture holds this frame while the robot fastens it. The frame leaves after all 16 joints pass.',
      release:'All 16 modeled joint checks passed. The completed frame can move to the next station when space is available.',
    }[step]??'Choose a step to follow this frame through the handoff.';
    const event=byId('guided-event');
    if(event.textContent!==text) event.textContent=text;
  }

  function chooseGuideStep(index) {
    if(!guide||stale||busy) return;
    const step=baselineGuide.steps[index];
    if(!step) return;
    pause();
    closeFrame();
    time=step.time;
    if(step.closeup) openFrame(baselineGuide.part);
    else {
      onWholeLine();
      if(step.station!==null) onStationFocus(step.station);
      update();
    }
  }

  function openGuide() {
    if(!baselineGuide||stale||busy) return;
    if(guide) {chooseGuideStep(0);return;}
    pause();
    closeFrame();
    guide={previousTime:time};
    guidePanel.hidden=false;
    byId('guided-title').textContent='Follow frame '+baselineGuide.part.id;
    guideSteps.replaceChildren(...baselineGuide.steps.map(({label},index)=>{
      const button=document.createElement('button');
      button.type='button';
      button.textContent=label;
      button.onclick=()=>chooseGuideStep(index);
      return button;
    }));
    onFocus();
    onTrack(baselineGuide.part.id);
    time=baselineGuide.steps[0].time;
    display();
    chooseGuideStep(0);
  }

  byId('guided-close').onclick=()=>{
    closeGuide();
    play.focus();
  };

  function openFrame(part) {
    const {input,nominal}=run();
    if(!part) {
      const unit=lineSnapshot(nominal,time).stations[1].units.find(unit=>unit.job!==null);
      const hasFrame=item=>item.trace.some(event=>event.stage===1&&event.frame);
      part=(unit&&nominal.parts.find(item=>item.id===unit.job&&hasFrame(item)))
        || nominal.parts.find(item=>item.trace.some(event=>event.stage===1&&event.frame&&event.time>=time))
        || nominal.parts.findLast(hasFrame);
    }
    if(!part) return;
    pause();
    const stops=frameReplayStops(part,makeCycle(input.auto),input.seconds);
    if(!stops.length) return;
    detail={part,stops,replay:createFrameReplay(input.auto)};
    time=time>stops.at(-1)?stops[0]:Math.max(time,stops[0]);
    overviewSpeed=speedControl.value;
    speedControl.value='1';
    speedControl.disabled=true;
    byId('line-step').hidden=false;
    timeline.min=stops[0];
    timeline.max=stops.at(-1);
    timeline.step='any';
    readout.hidden=false;
    byId('frame-replay-job').textContent='Assembly '+part.id+' · Frame station · 1×';
    watch.textContent='Back to station overview';
    onFrameView(true);
    update();
  }
  watch.onclick=()=>{
    if(!run()||stale||busy) return;
    if(detail) {
      if(guide) chooseGuideStep(baselineGuide.steps.findIndex(step=>step.id==='queued'));
      else {closeFrame();onStationFocus(1);update();}
    } else if(guide) chooseGuideStep(baselineGuide.steps.findIndex(step=>step.id==='fasten'));
    else openFrame();
  };

  async function loadReference(input) {
    if(busy) return;
    closeGuide();
    const set=(name,value)=>{form.elements.namedItem(name).value=value;};
    for(const [key,value] of Object.entries(input)) {
      if((typeof value==='number'||typeof value==='boolean'||typeof value==='string')&&form.elements.namedItem(key)) set(key,value);
    }
    set('minutes',input.seconds/60);
    set('variationPercent',input.variation*100);
    for(const [key,value] of Object.entries(input.weights)) set('weight-'+key,value);
    input.stages.forEach((station,index)=>{
      for(const key of ['count','seconds','touch','defect','area','cost']) set('s'+index+'-'+key,station[key]);
    });
    syncStationInputs();
    await calculate(false,true);
  }

  function updateFrameControls() {
    const visible=Boolean(detail)||speedControl.value==='1';
    frameControls.hidden=!visible;
    if(!visible) return;
    const start=detail?.stops[0]??0;
    const end=detail?.stops.at(-1)??run()?.input.seconds??0;
    framePrevious.disabled=!run()||stale||busy||time<=start;
    frameNext.disabled=!run()||stale||busy||time>=end;
  }
  function stepFrame(direction) {
    if(!run()||stale||busy||frameControls.hidden) return;
    pause();
    const start=detail?.stops[0]??0;
    const end=detail?.stops.at(-1)??run().input.seconds;
    time=Math.max(start,Math.min(end,time+direction/60));
    update();
  }
  speedControl.onchange=()=>{last=performance.now();update();};
  framePrevious.onclick=()=>stepFrame(-1);
  frameNext.onclick=()=>stepFrame(1);
  byId('line-step').onclick=()=>{
    if(!detail||stale||busy) return;
    pause();
    const next=detail.stops.find(stop=>stop>time+1e-7);
    if(next!==undefined) time=Math.min(next+1e-6,run().input.seconds);
    update();
  };
  play.onclick=()=>{
    if(!run()||stale||busy) return;
    if(!detail) onFocus();
    const end=detail?detail.stops.at(-1):run().input.seconds;
    if(time>=end) time=detail?detail.stops[0]:0;
    playing=!playing;
    last=performance.now();
    update();
  };
  byId('line-time').oninput=()=>{
    if(!study||stale||busy) return;
    const requestedTime=Number(byId('line-time').value);
    pause();
    time=requestedTime;
    if(!detail) onFocus();
    update();
  };
  document.addEventListener('visibilitychange',()=>{last=performance.now();});
  setAvailability();
  return {
    pause,selectStation,calculate,closeFrame,closeGuide,openGuide,loadReference,
    focus(){closeGuide();closeFrame();if(study){onFocus();update();}else calculate(false);},
    time:()=>time,
    frame:()=>frameAt(time)?.cell,
    tick(now){
      if(playing&&!stale&&!document.hidden&&run()) {
        const end=detail?detail.stops.at(-1):run().input.seconds;
        time=Math.min(end,time+(now-last)/1000*Number(speedControl.value));
        if(time>=end) playing=false;
        if(now-lastUI>=85||!playing){update();lastUI=now;}
      }
      last=now;
    },
  };
}
