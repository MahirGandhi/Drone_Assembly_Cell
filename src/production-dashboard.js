const byId = id => document.getElementById(id);

export function dashboardScenario(study) {
  const {input, nominal} = study;
  const elapsedMinutes = input.seconds / 60;
  byId('dashboard-scenario').textContent = elapsedMinutes+' min · '+input.operators+' operators · '+(input.auto?'robot loading':'operator loading');
  byId('dashboard-forecast').textContent = nominal.good+' / '+input.target;
  byId('dashboard-trend-summary').textContent = nominal.good+' forecast · '+input.target+' required · dashed line shows target pace';

  const maximum = Math.max(nominal.good,input.target,1);
  const x = seconds => 12+560*seconds/input.seconds;
  const y = units => 100-85*units/maximum;
  const accepted = nominal.parts.flatMap(part => part.accepted === null ? [] : [part.accepted]).sort((a,b) => a-b);
  const path = accepted.map((time,index) => 'H'+x(time).toFixed(2)+'V'+y(index+1).toFixed(2)).join('');
  byId('dashboard-trend').innerHTML = `<svg viewBox="0 0 584 124" preserveAspectRatio="none">
    <path class="dashboard-axis" d="M12 100H572"/>
    <path class="dashboard-target" d="M12 100L572 ${y(input.target)}"/>
    <path class="dashboard-output" d="M12 100${path}H572"/>
    <line id="dashboard-cursor" x1="12" x2="12" y1="10" y2="100"/>
    <text x="12" y="120">0 min</text><text x="572" y="120" text-anchor="end">${elapsedMinutes} min</text>
  </svg>`;
  const maxBlocked = Math.max(...nominal.stations.map(station => station.blocked),1);
  byId('dashboard-blocked').replaceChildren(...nominal.stations.map((station,index) => {
    const row = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = input.stages[index].name;
    const bar = document.createElement('span');
    bar.className = 'dashboard-loss-bar';
    bar.setAttribute('aria-hidden','true');
    const fill = document.createElement('i');
    fill.style.width = (100*station.blocked/maxBlocked)+'%';
    bar.append(fill);
    const value = document.createElement('strong');
    value.textContent = (station.blocked/60).toFixed(1);
    row.append(name,bar,value);
    return row;
  }));
  byId('dashboard-stale').hidden = true;
  byId('production-dashboard').hidden = false;
}

export function dashboardReplay(snapshot, seconds) {
  for (const [id,value] of [['accepted',snapshot.good],['wip',snapshot.wip],['scrap',snapshot.scrap]]) {
    const node=byId('dashboard-'+id);
    if (node.textContent !== String(value)) node.textContent=value;
  }
  const x = String(12+560*snapshot.time/seconds);
  const cursor = byId('dashboard-cursor');
  cursor.setAttribute('x1',x);
  cursor.setAttribute('x2',x);
}
