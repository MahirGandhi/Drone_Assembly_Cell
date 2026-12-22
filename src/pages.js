import {components} from './product.js';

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

export function initPages({onLeaveSimulator,onOpenDashboard}) {
  const simulator = document.getElementById('simulator-page');
  const basis = document.getElementById('engineering-basis');
  renderComponentProcess();
  function show(page) {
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
    const heading = document.getElementById(technical ? 'basis-title' : 'product-tour-title');
    heading.tabIndex = -1;
    heading.focus({preventScroll:true});
    window.scrollTo({top:0,behavior:'instant'});
  }
  document.getElementById('open-simulator').onclick = () => show('simulator');
  document.getElementById('open-basis').onclick = () => show('basis');
  document.getElementById('basis-back').onclick = () => show('simulator');
  document.getElementById('how-dashboard').onclick = () => {
    show('simulator');
    onOpenDashboard();
  };
}

const stationNotes = [
  ['Fit rails, landing gear and power hardware before closing the frame.', 'An operator is needed for the entire operation. A completed kit holds the prep station if the frame buffer is full.'],
  ['Locate the plates and arm modules from the reference STEP. The workcell requires a recorded acceptance at all 16 joints before unload.', 'The operator and automatic phases follow the modeled cell sequence. SimScript takes an operator only for the operator phases. Joint-level fault recovery is demonstrated in the workcell.'],
  ['Mount the controller and connect the electronics before bench checks.', 'The assembly occupies the workstation and a shared operator for the full installation.'],
  ['Check configuration and function before installing propellers.', 'An operator sets up the test, then returns to the shared pool while the test finishes.'],
  ['Fit propellers and check retention before accepting the assembly.', 'An operator completes the full operation. An accepted assembly uses an output position until the next collection.'],
];

export function renderHowBaseline({input,nominal}) {
  const route = document.getElementById('how-route');
  const detail = document.getElementById('how-stage-detail');
  const buttons = input.stages.map((stage,index) => {
    const row = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    const name = document.createElement('strong');
    name.textContent = stage.name;
    const duration = document.createElement('span');
    duration.textContent = stage.seconds+' s assumed cycle';
    button.append(name,duration);
    button.onclick = () => selectStation(index);
    row.append(button);
    route.append(row);
    return button;
  });
  function selectStation(index) {
    buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===index)));
    const stage = input.stages[index];
    const [evidence,rule] = stationNotes[index];
    const machine = +(stage.seconds-stage.touch).toFixed(1);
    detail.innerHTML = `<div><h3>Assembly requirement</h3><p>${evidence}</p></div>
      <div><h3>Assumed work time</h3><p>${stage.seconds} s total = ${stage.touch} s operator + ${machine} s other work</p></div>
      <div><h3>Model rule</h3><p>${rule}</p></div>`;
  }
  selectStation(1);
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
  const segments = [
    ['Prep',prep.start,prep.end,'work'],
    ['Blocked at prep',blocked.start,blocked.end,'blocked'],
    ['Waiting in frame buffer',blocked.end,first.start,'waiting'],
    ['Frame assembly',first.start,last.end,'work'],
  ];
  const time = value => Number(value.toFixed(1));
  const total = last.end-prep.start;
  trace.innerHTML = `<p>Assembly ${part.id} · operator-loading baseline</p>
    <ol class="how-trace">${segments.map(([label,start,end,kind])=>
      `<li style="--fraction:${100*(end-start)/total}%;" data-kind="${kind}"><strong>${label}</strong><span>${time(start)}–${time(end)} s</span></li>`
    ).join('')}</ol><p>Prep stays blocked for ${time(blocked.end-blocked.start)} s until a frame-buffer position opens.</p>`;
}
