import {makeCycle} from './cell.js';
import {simulateLine} from './line-model.js';
import {referenceSetups} from './line-reference.js';
import {components} from './product.js';
import './how-flow.css';

const checks = {
  base: ['Locate the prepared lower plate in the frame fixture.', 'Correct orientation and full seating.', 'Check plate orientation and contact with the fixture locators.'],
  top: ['Place the upper plate after routing the arm leads.', 'Plate sits flat and clears the wires.', 'Check seating and wire clearance before clamping.'],
  roots: ['Seat each purchased arm module in its frame position.', 'Correct position and full seating.', 'Check that each root contacts its locating surfaces.'],
  tubes: ['Receive with the arm modules and seat the modules in the fixture.', 'Correct arm and undamaged tube.', 'Verify kit identity and inspect the tube before loading.'],
  mounts: ['Receive installed on the arm modules.', 'Motor mounting face is secure and undamaged.', 'Inspect the incoming mount and verify the module identity.'],
  motors: ['Receive installed on the arm modules and check connections at the bench.', 'Correct motor position and connection.', 'Check motor identification and bench test record.'],
  esc: ['Route and park the arm leads before closing the frame.', 'Leads are connected as specified and clear of pinch points.', 'Inspect routing and connectors before closing the frame.'],
  screws: ['Feed and drive the frame screws in the defined sequence.', 'The correct screw is installed and accepted at each of 16 joints.', 'Reconcile one accepted fastening result per joint.'],
  nuts: ['Place retained locknuts in the fixture before loading the plate.', 'A locknut is seated at each required joint.', 'Check presence and seating before covering the nut locations.'],
  rails: ['Fit the rails and supports during lower-frame preparation.', 'Correct orientation and secure supports.', 'Inspect seating and verify rail retention.'],
  landing: ['Attach the landing gear during lower-frame preparation.', 'Both assemblies seat and are retained.', 'Check mounting points and retention.'],
  power: ['Mount the power hardware and stage the connections before closure.', 'Correct orientation and secure connections.', 'Inspect mounting and verify connections before bench checks.'],
  batteryDeck: ['Install the deck and pad on the prepared lower assembly.', 'Deck is secure and the pad is in position.', 'Inspect deck retention and pad placement.'],
  deck: ['Accessory platform appears for product context.', 'Mounting location depends on the selected accessory configuration.', 'Define a check if the option is added to the modeled route.'],
  props: ['Install after bench checks during final assembly.', 'Correct propeller at each position and secure attachment.', 'Verify identification, orientation, and retention in final inspection.'],
  controller: ['Mount and connect at avionics installation.', 'Correct orientation, secure mount, and correct connections.', 'Inspect the installation and verify the configuration at bench check.'],
  gps: ['Mount and connect at avionics installation.', 'Mount is secure and the connection is correct.', 'Check mounting and connection, then verify the bench check record.'],
  radio: ['Install during avionics integration when specified.', 'Optional radio is present, secure, and connected for the selected configuration.', 'Check configuration, mount, and connectivity if installed.'],
};

function renderComponentProcess() {
  const rows = components.map(({id, name, quantity}) => {
    const [operation, requirement, check] = checks[id];
    return '<tr><th scope="row">'+name+' ×'+quantity+'</th><td>'+operation+'</td><td>'+requirement+'</td><td>'+check+'</td></tr>';
  });
  document.getElementById('component-process').innerHTML = '<table><thead><tr><th scope="col">Incoming part or subassembly</th><th scope="col">Assembly operation</th><th scope="col">Quality requirement</th><th scope="col">Proposed check</th></tr></thead><tbody>'+rows.join('')+'</tbody></table>';
}

export function initPages({onLeaveSimulator,onOpenDashboard,onOpenFault}) {
  const simulator = document.getElementById('simulator-page');
  const basis = document.getElementById('engineering-basis');
  renderComponentProcess();
  function show(page,{focusHeading=true}={}) {
    const technical = page === 'basis';
    if (technical) onLeaveSimulator();
    simulator.hidden = technical;
    basis.hidden = !technical;
    document.body.dataset.page = page;
    for (const key of ['simulator','basis']) {
      const button = document.getElementById('open-' + key);
      if (key === page) button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
    }
    if(focusHeading) {
      const heading = document.getElementById(technical ? 'basis-title' : 'product-tour-title');
      heading.tabIndex = -1;
      heading.focus({preventScroll:true});
    }
    window.scrollTo({top:0,behavior:'instant'});
  }
  function navigate(page) {
    const hash=page==='basis'?'#how':'';
    if(location.hash!==hash) history.pushState(null,'',location.pathname+location.search+hash);
    show(page);
  }
  function followAddress(event) {
    const page=location.hash==='#how'?'basis':'simulator';
    if(document.body.dataset.page!==page) show(page,{focusHeading:Boolean(event)});
    const anchor=location.hash==='#setup-comparison'?document.getElementById('setup-comparison'):null;
    anchor?.scrollIntoView({block:'start'});
  }
  window.addEventListener('popstate',followAddress);
  followAddress();
  document.getElementById('open-simulator').onclick = () => navigate('simulator');
  document.getElementById('open-basis').onclick = () => navigate('basis');
  document.getElementById('how-dashboard').onclick = () => {
    navigate('simulator');
    onOpenDashboard();
  };
  document.getElementById('how-fault').onclick = () => {
    navigate('simulator');
    onOpenFault();
  };
}

const loadSteps = [
  ['Load retained nuts',['prepare']],
  ['Seat lower plate and four arms',['base','arm0','arm1','arm2','arm3']],
  ['Inspect and route leads',['wire']],
  ['Seat upper plate',['top']],
];

const operationGroups = [
  ['Open the cell and load parts', [
    ['Park robot and open guard',['park','enter'],0], ...loadSteps,
    ['Exit, reset and authorize',['exit','resetAccess','authorize'],0],
  ]],
  ['Clamp, fasten and inspect', [
    ['Confirm fixture clamps',['clamp']], ['Acquire screwdriver',['dock']],
    ['Fasten 16 joints',['pick','move','run','tighten']], ['Reconcile joints and inspect',['inspect']],
    ['Return screwdriver',['undock']],
  ]],
  ['Unload frame', [
    ['Park robot and open guard',['park','enter'],1], ['Transfer frame to output',['unload']],
    ['Exit, reset and authorize',['exit','resetAccess','authorize'],1],
  ]],
];

function renderRecipe() {
  const cycle=makeCycle(false);
  const seconds=value=>Number(value.toFixed(1));
  const sum=operations=>seconds(operations.reduce((total,op)=>total+op.duration,0));
  const total=sum(cycle);
  const node=document.getElementById('how-recipe');
  const rows=operationGroups.map(([name,steps])=> {
    const operations=steps.map(([label,keys,occurrence])=>{
      const matches=keys.flatMap(key=>{
        const found=cycle.filter(op=>op.key===key);
        return occurrence===undefined?found:[found[occurrence]];
      });
      const time=sum(matches);
      return `<li><span>${label}</span><strong>${time} s</strong></li>`;
    });
    return `<section><h3>${name}</h3><ol>${operations.join('')}</ol></section>`;
  });
  const screw=cycle.filter(op=>op.joint===0);
  const fastening=cycle.filter(op=>Number.isInteger(op.joint));
  const jointCount=new Set(fastening.map(op=>op.joint)).size;
  const loadKeys=new Set(loadSteps.flatMap(([,keys])=>keys));
  const loadSeconds=sum(cycle.filter(op=>loadKeys.has(op.key)));
  const fasteningSeconds=sum(fastening);
  const frameTimes=[
    ['Load parts and route leads', loadSeconds],
    [`Fasten ${jointCount} joints at ${sum(screw)} s each`, fasteningSeconds],
    ['Guard access, tooling, inspection, and unload', seconds(total-loadSeconds-fasteningSeconds)],
    ['Total with operator loading', total],
  ];
  document.getElementById('how-frame-time').innerHTML=frameTimes.map(([label,time])=>
    `<div><dt>${label}</dt><dd>${time} s</dd></div>`).join('');
  node.innerHTML=`<div class="recipe-groups">${rows.join('')}</div>
    <p class="recipe-equation"><strong>${total} s per frame</strong> · Fastening = ${jointCount} × (${screw.map(op=>op.duration).join(' + ')}) = ${fasteningSeconds} s.</p>`;
}

async function renderHowResults(input,nominal) {
  const [operator,robot]=referenceSetups(input);
  const comparison=await simulateLine(robot.input,{capture:false});
  const rows=[[operator,nominal],[robot,comparison]].map(([setup,result])=>{
    const frame=setup.input.stages.find(stage=>stage.id==='frame');
    return `<tr><th scope="row">${setup.name}</th><td>${frame.seconds} s</td><td>${result.good}</td></tr>`;
  }).join('');
  document.getElementById('how-results').innerHTML=`
    <table aria-labelledby="how-result-title">
      <thead><tr><th scope="col">Fixture loading method</th><th scope="col">Frame processing time</th><th scope="col">Accepted assemblies per shift</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <p>The target is ${input.target} accepted assemblies in ${input.seconds/60} minutes with ${input.operators} operators. Both setups use robotic fastening.</p>`;
  document.getElementById('how-metrics').textContent=
    `Takt = ${input.seconds.toLocaleString('en-US')} ÷ ${input.target} = ${(input.seconds/input.target).toFixed(0)} s. Operator-loading WIP = ${nominal.parts.length} admitted − ${nominal.good} accepted − ${nominal.scrap} scrapped = ${nominal.wip}.`;
}

export function renderHowBaseline({input,nominal}) {
  renderRecipe();
  renderHowResults(input,nominal).catch(()=>{
    document.getElementById('how-results').textContent='The loading comparison could not be calculated.';
  });
  const routeTimes=document.querySelectorAll('#how-route [data-stage-time]');
  for(const value of routeTimes) {
    const stage=input.stages.find(item=>item.id===value.dataset.stageTime);
    value.textContent=`${stage.seconds} s`;
  }
  document.getElementById('how-shift-inputs').textContent = input.seconds/60+' min · '+input.operators+' shared operators · '+input.buffer+' waiting positions per station · kits offered every '+input.arrival+' s';

  const trace = document.getElementById('how-trace');
  const blocked = nominal.events.find(event=>event.stage===0 && event.kind==='blocked');
  const part = blocked && nominal.parts.find(item=>item.id===blocked.job);
  const prep = part && nominal.events.find(event=>event.job===part.id && event.stage===0 && event.kind==='working');
  const frameWork = part && nominal.events.filter(event=>event.job===part.id && event.stage===1 && event.kind==='working');
  if (!prep || !frameWork?.length) {
    trace.textContent = 'The baseline did not record an assembly completing this sequence.';
    return;
  }
  const first = frameWork[0], last = frameWork.at(-1);
  const transport=nominal.events.find(event=>event.job===part.id&&event.stage===0&&event.kind==='transfer'&&event.start>=blocked.end);
  const loading=nominal.events.find(event=>event.job===part.id&&event.stage===1&&event.kind==='loading');
  const segments = [
    ['Prep',prep.start,prep.end,'work'],
    ['Blocked at prep',blocked.start,blocked.end,'blocked'],
    ['Transfer',transport?.start??blocked.end,transport?.end??blocked.end,'work'],
    ['Frame queue',transport?.end??blocked.end,loading?.start??first.start,'waiting'],
    ['Load',loading?.start??first.start,first.start,'work'],
    ['Frame assembly',first.start,last.end,'work'],
  ].filter(([,start,end])=>end-start>.05);
  const time = value => Number(value.toFixed(1));
  const total = last.end-prep.start;
  trace.innerHTML = `<p>Assembly ${part.id} · operator-loading baseline</p>
    <ol class="how-trace">${segments.map(([label,start,end,kind])=>
      `<li style="--fraction:${100*(end-start)/total}%;" data-kind="${kind}"><strong>${label}</strong><span>${time(start)}–${time(end)} s</span></li>`
    ).join('')}</ol><p>Prep stays blocked for ${time(blocked.end-blocked.start)} s until a frame-buffer position opens.</p>`;
}
