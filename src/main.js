import './style.css';
import {Cell,faults} from './cell.js';
import {createView} from './scene.js';
import {chooseLayout,compare,configurations,productionDefaults} from './capacity.js';
import {initProductTour} from './product-tour.js';
import asset from '../data/asset-manifest.json';
import {checkSupplyPlacement,supplyPositions} from './supply-layout.js';
import {initLineStudy} from './line-study.js';
import {initPages,renderHowBaseline} from './pages.js';
import {initReferenceComparison} from './line-reference.js';
import './usability.css';

const byId=id=>document.getElementById(id);
byId('open-about').addEventListener('click', () => byId('about-station').showModal());
for(const [key,[label]] of Object.entries(faults)) byId('fault').add(new Option(label,key));
let view;
let lineStudy;
let pages;
let supplyAssetLoaded=false;
try {view=createView(byId('scene'),(message,loaded=false)=>{
  supplyAssetLoaded=loaded;
  byId('asset-status').textContent=message;
  byId('supply-layout').querySelector('button').disabled=!loaded;
});}
catch(error) {
  console.error(error);
  byId('asset-status').textContent='Supply crate unavailable · renderer failed';
  byId('scene').textContent='The 3D view is unavailable. Cycle controls and shift planning are still available.';
}
let cell;
let lastTick;
let speed=Number(byId('speed').value);
let rendered=0;
let lastRefresh=0;
let activePlan;
let activeStudy;
let shiftPlaying=false;
let shiftTime=0;
let shiftLast;
let cameraKey='iso';
let liveCamera='iso';
let guidedCamera=false;
function reset() {
  byId('fault-launch-status').hidden=true;
  cell=new Cell({auto:byId('mode').value==='auto',fault:byId('fault').value,guided:byId('guided').checked});
  lastTick=performance.now();
  rendered=-1;
  renderCellTimeline();
  refresh();
}
function renderCellTimeline() {
  const duration=cell.cycle.reduce((sum,operation)=>sum+operation.duration,0);
  for (const [id,label,operator] of [['operator-work','Operator work',true],['automatic-work','Automatic work',false]]) {
    const row=byId(id);
    row.innerHTML='<strong>'+label+'</strong><div class="work-track"></div>';
    const track=row.lastElementChild;
    let time=0;
    for(const step of cell.cycle) {
      if((['operator','authorization'].includes(step.resource))===operator) {
        const segment=document.createElement('span');
        segment.title=step.label;
        segment.style.left=(100*time/duration)+'%';
        segment.style.width=(100*step.duration/duration)+'%';
        track.append(segment);
      }
      time+=step.duration;
    }
    track.setAttribute('aria-label',label+' across '+duration.toFixed(1)+' simulated seconds');
  }
  byId('cell-timeline').dataset.duration=duration;
}
function refresh() {
  const op=cell.op;
  const operation=(op?.label??'')+(op?.joint!==undefined?' · J'+String(op.joint+1).padStart(2,'0'):'');
  byId('status').dataset.state=cell.stopLatched?'emergency':cell.status;
  const status=cell.stopLatched?'Emergency stop':{
    ready:'Ready',running:'Running',waiting:'Awaiting confirmation',paused:'Paused',held:'Held',complete:'Complete'
  }[cell.status];
  if (byId('status').textContent!==status) byId('status').textContent=status;
  byId('time').textContent=cell.time.toFixed(1)+' s';
  const duration=Number(byId('cell-timeline').dataset.duration);
  if(duration>0) byId('cell-timeline').style.setProperty('--progress',Math.min(100,100*cell.time/duration)+'%');
  byId('joints').textContent=cell.accepted.size+' / 16';
  byId('input-kits').textContent=cell.stock.frames;
  byId('good-output').textContent=cell.output;
  byId('scrapped-screws').textContent=cell.scrap;
  byId('op').textContent=cell.status==='complete'?'Accepted frame at output':
    cell.status==='ready'?'Ready to start':operation;
  byId('bar').style.width=(op?100*cell.elapsed/op.duration:100)+'%';
  byId('confirm').hidden=cell.status!=='waiting';
  byId('confirm').disabled=cell.stopLatched;
  if (cell.status==='waiting') byId('confirm').textContent='Confirm: '+op.label;
  byId('recovery').hidden=cell.status!=='held'&&(!cell.accessOpen||cell.operatorAccess)&&!cell.stopLatched&&!cell.recoveryNeedsClosure;
  byId('reason').textContent=cell.held?.reason??'Close the gate before restarting.';
  byId('access').textContent=cell.accessOpen?'Close gate':'Open gate';
  byId('recover').disabled=!cell.accessOpen||cell.status!=='held';
  byId('run').textContent=['running','waiting'].includes(cell.status)?'Pause cycle':
    cell.status==='paused'?'Resume cycle':'Start cycle';
  byId('ack').disabled=!cell.stopLatched||cell.accessOpen;
  byId('reset').disabled=cell.stopLatched;
  byId('estop').disabled=cell.stopLatched||cell.status==='complete';
  byId('run').disabled=cell.stopLatched||cell.recoveryNeedsClosure||(cell.accessOpen&&!cell.operatorAccess)||['held','complete'].includes(cell.status);
  byId('mode').disabled=byId('fault').disabled=byId('guided').disabled=cell.status!=='ready'||cell.stopLatched;
  if(rendered!==cell.history.length) {
    rendered=cell.history.length;
    const lastHold=cell.history.findLast(event=>event.type==='held');
    const outcome=byId('fault-outcome');
    outcome.hidden=!lastHold;
    if(lastHold) {
      const result=cell.status==='complete'?' Frame accepted after recovery.':cell.status==='held'?' Frame held.':' Recovery in progress.';
      outcome.textContent=lastHold.time.toFixed(1)+' s · '+lastHold.text.replace(/[.!?]$/,'')+'.'+result;
    }
    const entries=cell.history.slice(-9).reverse().map(e=>{
      const row=document.createElement('li');
      row.textContent=e.time.toFixed(1)+' s  '+e.text+(e.joint!==undefined?' [J'+String(e.joint+1).padStart(2,'0')+']':'');
      return row;
    });
    if(!entries.length) {
      const row=document.createElement('li');row.textContent='Waiting for cycle start.';entries.push(row);
    }
    byId('events').replaceChildren(...entries);
  }
}
byId('run').onclick=()=>{
  if(['running','waiting'].includes(cell.status)) cell.stop();
  else if (cell.start()) lastTick=performance.now();
  if (cameraKey==='plan') selectCamera(liveCamera);
  refresh();
};
function canReplaceRun() {
  return !cell.stopLatched&&(['ready','complete'].includes(cell.status)||
    window.confirm('Discard this modeled run? Export the run record first to keep it.'));
}
byId('reset').onclick=()=>{if(canReplaceRun()) reset();};
byId('estop').onclick=()=>{cell.emergencyStop();refresh();};
byId('ack').onclick=()=>{cell.acknowledgeStop();refresh();};
byId('mode').onchange=()=>{
  reset();
  if (activePlan) calculatePlan('estimate',false);
};
byId('fault').onchange=reset;
byId('guided').onchange=reset;
byId('confirm').onclick=()=>{
  if (cell.confirm()) {
    lastTick=performance.now();
    if (cameraKey==='plan') selectCamera(liveCamera);
  }
  refresh();
};
byId('access').onclick=()=>{
  if(cell.accessOpen) cell.closeAccess();else cell.openAccess();
  refresh();
};
byId('recover').onclick=()=>{cell.recover();refresh();};
const cameraNames={top:'Overhead',iso:'Isometric',focus:'Fixture close-up',plan:'Shift layout',line:'Assembly line'};
function selectCamera(key) {
  const wholeLine=key==='line';
  document.body.dataset.workspace=wholeLine?'line':'cell';
  byId('workspace-cell').setAttribute('aria-pressed',String(!wholeLine));
  byId('workspace-line').setAttribute('aria-pressed',String(wholeLine));
  byId('line-camera').textContent=wholeLine?'Reset line view':'View whole line';
  if(!wholeLine) lineStudy?.pause();
  else if(['running','waiting'].includes(cell.status)) {cell.stop();refresh();}
  if (key!=='plan') {
    shiftPlaying=false;
    byId('shift-play').textContent='Play shift';
  }
  cameraKey=key;
  if(wholeLine) guidedCamera=false;
  byId('station').setAttribute('aria-label',wholeLine?'3D assembly line':'3D frame assembly cell');
  if (!['plan','line'].includes(key)) liveCamera=key;
  view?.setCamera(key);
  byId('camera-label').textContent=cameraNames[key];
  byId('scene-readout').hidden=wholeLine||key==='plan';
  for (const name of Object.keys(cameraNames)) {
    byId(name==='line'?'line-camera':name).setAttribute('aria-pressed',String(name===key));
  }
  const planning=key==='plan';
  byId('shift-layout-details').hidden=!planning;
  byId('station-legend').hidden=planning||wholeLine;
  byId('part-guide').hidden=planning||wholeLine || !byId('guide-part').textContent;
}
for (const key of ['top','iso','focus']) byId(key).onclick=()=>{guidedCamera=false;selectCamera(key);};

initProductTour({onStation:index=>{
  lineStudy.closeGuide();
  if(cameraKey!=='line') selectCamera('line');
  lineStudy.selectStation(index);
  byId('station').scrollIntoView({block:'start'});
  byId('station').focus({preventScroll:true});
}});
const supplyStudy=byId('supply-study');
function updateSupplyLayout(showCamera) {
  if (!supplyAssetLoaded) {
    byId('supply-result').textContent='Load the recorded supply-crate geometry before checking its placement.';
    return;
  }
  const position=supplyPositions[byId('supply-position').value].translation;
  const result=checkSupplyPlacement(asset.browser.bounds,position,Number(byId('supply-allowance').value));
  view?.setSupplyPlacement(position,result,supplyStudy.open);
  const message=result.status==='obstructed'?'Bin overlaps the access envelope.':
    result.status==='below-allowance'?'Bin is closer than the required gap.':'Bin clears the assumed access envelope.';
  byId('supply-result').textContent=message+' Bounding-box gap: '+result.gapMm.toFixed(1)+' mm. Required: '+result.allowanceMm+' mm.';
  if (showCamera) selectCamera('top');
}
byId('supply-layout').onsubmit=event=>{
  event.preventDefault();
  if (byId('supply-layout').reportValidity()) updateSupplyLayout(true);
};
supplyStudy.addEventListener('toggle',()=>{
  if (byId('supply-layout').checkValidity()) updateSupplyLayout(false);
});
byId('clear-guide').onclick=()=>{
  view?.highlight(null);
  byId('guide-part').textContent='';
  byId('part-guide').hidden=true;
  byId('station').focus({preventScroll:true});
};
byId('export').onclick=()=>{
  const url=URL.createObjectURL(new Blob([JSON.stringify(cell.report(),null,2)],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download='x500-run.json';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
};
byId('export-study').onclick=()=>{
  if (!activeStudy) return;
  const url=URL.createObjectURL(new Blob([JSON.stringify(activeStudy,null,2)],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download='assembly-shift-study.json';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
};
const capacity=byId('capacity');
const configuration=byId('configuration');
for (const [cells,operators] of configurations) {
  configuration.add(new Option(`${cells} / ${operators}`,`${cells}:${operators}`));
}

function calculatePlan(request,showLayout) {
  const targetInput=byId('target');
  targetInput.required=request==='target';
  if (!capacity.reportValidity()) return;
  const target=targetInput.value==='' ? null : Number(targetInput.value);
  const minutes=Number(byId('minutes').value);
  const production=Object.fromEntries(Object.keys(productionDefaults).map(key=>[key,Number(byId(key).value)]));
  for (const key of Object.keys(productionDefaults)) if (!byId(key).reportValidity()) return;
  const rows=compare(target,minutes,cell.auto,production);
  const chosen=request==='target' ? chooseLayout(rows) :
    rows.find(row=>`${row.cells}:${row.operators}`===configuration.value);
  configuration.value=`${chosen.cells}:${chosen.operators}`;
  activePlan=chosen;
  activeStudy={schemaVersion:1,createdAt:new Date().toISOString(),target,minutes,auto:cell.auto,
    production,selected:{cells:chosen.cells,operators:chosen.operators},recipe:cell.report().recipe,
    operationTimes:cell.cycle,sourceAssetRevision:asset.source.revision,sourceAssetDigest:asset.browser.sha256,
    timingSeeds:[17,83,131,269,457],variation:.15,results:rows,
    evidence:'Modeled inputs and results. Physical qualification remains pending.'};
  byId('export-study').disabled=false;
  shiftPlaying=false;
  shiftTime=0;
  byId('shift-time').max=minutes*60;
  byId('shift-playback').hidden=false;
  byId('shift-play').textContent='Play shift';
  view?.setLayout(chosen);
  byId('layout-title').textContent=`${chosen.cells} assembly ${chosen.cells===1?'cell':'cells'} · ${chosen.operators} shared ${chosen.operators===1?'operator':'operators'}`;
  byId('layout-output').textContent=`${chosen.nominal} nominal good frames in ${minutes} min · ${chosen.waitingMinutes.toFixed(1)} min total cell wait for staff`;
  const bays=chosen.bays.map((bay,index)=>{
    const item=document.createElement('li');
    item.textContent=`Cell ${index+1} · ${bay.good} good frames · ${(bay.wait/60).toFixed(1)} min waiting`;
    return item;
  });
  byId('layout-bays').replaceChildren(...bays);
  const message=target===null ? `The selected layout produced ${chosen.nominal} good frames in the nominal shift.` :
    chosen.shortfall===0
    ? `The selected layout met the ${target}-frame target in all five modeled shifts.`
    : request==='target'
      ? `No evaluated layout met the target in all five modeled shifts. The closest layout was ${chosen.shortfall} frames short in its lowest-output sample.`
      : `The selected layout was ${chosen.shortfall} frames short in its lowest-output sample.`;
  const takt=target===null?'':` Required takt is <strong>${(minutes*60/target).toFixed(1)} s per good frame</strong> across the layout.`;
  byId('capacity-result').innerHTML=`<p>${message}${takt}</p>
    <table><thead><tr><th scope="col">Cells</th><th scope="col">Operators</th><th scope="col">Good frames</th><th scope="col">Good frames/hr</th><th scope="col">Operator utilization</th><th scope="col">Cell time waiting for staff</th><th scope="col">WIP</th><th scope="col">First-pass yield</th><th scope="col">Labor min/good frame</th><th scope="col">Supply wait</th><th scope="col">Blocked output</th><th scope="col">Good frames across samples</th><th scope="col">Shortfall at low sample</th></tr></thead><tbody>${
      rows.map(row=>`<tr aria-current="${row===chosen}"><td>${row.cells}</td><td>${row.operators}</td><td>${row.nominal}</td><td>${row.goodFramesPerHour.toFixed(1)}</td><td>${(100*row.operatorUtilization).toFixed(1)}%</td><td>${row.waitingMinutes.toFixed(1)} min</td><td>${row.wip}</td><td>${row.firstPassYield===null?'–':(row.firstPassYield*100).toFixed(1)+'%'}</td><td>${row.laborMinutesPerGood===null?'–':row.laborMinutesPerGood.toFixed(2)}</td><td>${row.starvedMinutes.toFixed(1)} min</td><td>${row.blockedMinutes.toFixed(1)} min</td><td>${row.min}–${row.max}</td><td>${row.shortfall??'–'}</td></tr>`).join('')
    }</tbody></table>
    <details class="kpi-method"><summary>How the shift KPIs are calculated</summary>
    <p>The model counts good frames when assembly and inspection finish and the frame reaches output. The hourly rate divides that count by available shift hours. Operator utilization divides busy time by available operator time. Cell wait adds up the time cells spend waiting for an operator. Takt divides available shift time by the good frames required.</p>
    <p>The table shows the nominal run and the range from five samples that vary assumed task times by up to 15%. Material capacities and delivery/collection intervals follow the entered assumptions. On-demand service uses 20 seconds per visit. The rework rate is a seeded scenario input, with all repairs recovering the frame. First-pass yield divides frames passing first inspection by all completed first inspections. WIP is started frames minus accepted output. Labor includes allocated service and repair time. Detailed fault scenarios remain available in the single-cell run.</p></details>`;
  updateShiftPlayback();
  if (showLayout) {
    selectCamera('plan');
    byId('station').focus({preventScroll:true});
    byId('station').scrollIntoView({block:'start'});
  }
}
capacity.onsubmit=event=>{
  event.preventDefault();
  calculatePlan(event.submitter?.value,true);
};
byId('plan').onclick=()=>{
  if (activePlan) selectCamera('plan');
  else calculatePlan('estimate',true);
};
function updateShiftPlayback() {
  if (!activePlan) return;
  byId('shift-time').value=shiftTime;
  byId('shift-clock').textContent=(shiftTime/60).toFixed(1)+' min';
  const states=activePlan.bays.map(bay=>{
    const event=bay.history.find(item=>item.start<=shiftTime && item.end>shiftTime);
    const good=bay.outputs.filter(time=>time<=shiftTime).length;
    const status=event?.kind??'idle';
    return {good,status,resource:event?.resource};
  });
  view?.setShiftState(states);
  byId('layout-bays').replaceChildren(...states.map((state,index)=>{
    const row=document.createElement('li');
    row.textContent='Cell '+(index+1)+' · '+state.status.replaceAll('-',' ')+' · '+state.good+' good frames';
    return row;
  }));
}
byId('shift-play').onclick=()=>{
  if (!activePlan) return;
  selectCamera('plan');
  if (shiftTime>=Number(byId('shift-time').max)) shiftTime=0;
  shiftPlaying=!shiftPlaying;
  shiftLast=performance.now();
  byId('shift-play').textContent=shiftPlaying?'Pause shift':'Play shift';
};
byId('shift-time').oninput=()=>{
  shiftPlaying=false;
  byId('shift-play').textContent='Play shift';
  shiftTime=Number(byId('shift-time').value);
  selectCamera('plan');
  updateShiftPlayback();
};
reset();
selectCamera('iso');
view?.animate(cell);

function advance(now) {
  if (lastTick!==undefined && !document.hidden && cell.status==='running') {
    cell.tick((now-lastTick)/1000*speed);
  }
  lastTick=now;
}
byId('speed').onchange=()=>{
  advance(performance.now());
  speed=Number(byId('speed').value);
};
document.addEventListener('visibilitychange',()=>{lastTick=performance.now();shiftLast=lastTick;});
function updateSceneReadout() {
  const step=cell.op;
  byId('scene-step').textContent=cell.status==='complete'?'Frame transferred to output':
    cell.status==='ready'?'Ready for frame assembly':step?.label??'Cycle complete';
  const joint=step?.joint!==undefined ? 'Joint '+String(step.joint+1).padStart(2,'0')+' · '+cell.accepted.size+' of 16 accepted' : '';
  const status=cell.stopLatched?'Emergency stop latched':cell.held?.reason ??
    (cell.status==='paused'?'Paused':cell.status==='waiting'?'Awaiting confirmation':
      cell.accessOpen?'Operator access · robot parked':step?.key==='enter'&&cell.inFlight?'Operator entering · robot parked':'');
  byId('scene-feedback').textContent=[joint,status].filter(Boolean).join(' · ');
}
function frame() {
  const now=performance.now();
  lineStudy?.tick(now);
  if (shiftPlaying && !document.hidden) {
    shiftTime=Math.min(Number(byId('shift-time').max),shiftTime+(now-shiftLast)/1000*120);
    updateShiftPlayback();
    if (shiftTime>=Number(byId('shift-time').max)) {
      shiftPlaying=false;
      byId('shift-play').textContent='Play shift';
    }
  }
  shiftLast=now;
  advance(now);
  if(now-lastRefresh>=100 || rendered!==cell.history.length) {
    refresh();
    if(cameraKey!=='line') updateSceneReadout();
    if(guidedCamera && cell.status==='running') {
      if(cameraKey==='iso' && ['dock','pick'].includes(cell.op?.key)) selectCamera('focus');
      if(cameraKey==='focus' && ['undock','park','unload'].includes(cell.op?.key)) selectCamera('iso');
    }
    lastRefresh=now;
  }
  view?.animate(cameraKey==='line'?lineStudy?.frame()??cell:cell,now,lineStudy?.time());
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

const referenceComparison=initReferenceComparison({async onLoad(input){
  await lineStudy.loadReference(input);
  byId('line-title').tabIndex=-1;
  byId('line-title').focus({preventScroll:true});
  byId('line-study').scrollIntoView({block:'start'});
}});
lineStudy=initLineStudy({
  onLayout:(study,previousCounts)=>view?.setLineLayout(study.input,previousCounts),
  onState:state=>view?.setLineState(state),
  onFrameView(active){
    view?.setCamera(active?'iso':'line');
    byId('camera-label').textContent=active?'Frame assembly':'Assembly line';
  },
  onFocus:()=>{if(cameraKey!=='line')selectCamera('line');},
  onStationFocus:index=>view?.focusLineStage(index),
  onBaseline(study){
    renderHowBaseline(study);
    referenceComparison(study);
  },
  onTrack:id=>view?.trackFrame(id),
  onWholeLine:()=>view?.setCamera('line'),
});
view?.setStationSelection(index=>lineStudy.selectStation(index));
byId('workspace-cell').onclick=()=>{
  lineStudy.closeGuide();
  lineStudy.closeFrame();
  selectCamera(liveCamera);
};
function openDashboard() {
  lineStudy.focus();
  const station = byId('station');
  station.focus({preventScroll:true});
  station.scrollIntoView({block:'start',behavior:'instant'});
}
byId('follow-project-frame').onclick=()=>{
  lineStudy.openGuide();
  const guide=byId('guided-handoff');
  if(!guide.hidden) {
    guide.scrollIntoView({block:'start'});
    guide.focus({preventScroll:true});
  }
};
byId('workspace-line').onclick=()=>lineStudy.focus();
byId('line-camera').onclick=()=>{lineStudy.focus();view?.setCamera('line');};
pages=initPages({onOpenDashboard:openDashboard,onOpenFault(){
  lineStudy.closeGuide();
  lineStudy.closeFrame();
  selectCamera('iso');
  byId('fault').closest('details').open=true;
  byId('station-controls').scrollIntoView({block:'start'});
  if(!canReplaceRun()) {
    const message=byId('fault-launch-status');
    message.textContent=cell.stopLatched
      ?'Close the gate and acknowledge the stop before starting the missing-nut example.'
      :'The current run is still available.';
    message.hidden=false;
    message.tabIndex=-1;
    message.focus({preventScroll:true});
    return;
  }
  byId('fault').value='nut';
  reset();
  byId('run').focus({preventScroll:true});
},onLeaveSimulator(){lineStudy.closeGuide();lineStudy.pause();shiftPlaying=false;byId('shift-play').textContent='Play shift';if(['running','waiting'].includes(cell.status)){cell.stop();refresh();}}});
selectCamera('line');
lineStudy.calculate(false,false);
