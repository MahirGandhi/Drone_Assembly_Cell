import {createProductView} from './product-view.js';
import './product-tour.css';

// Group the visible hardware by the station that installs it.
const labels = [
  {id:'screws', name:'Frame fasteners', station:'Frame assembly', stage:1, side:'left', purpose:'The screws and nuts hold the frame plates against the four arms.'},
  {id:'props', name:'Propellers', station:'Final assembly', stage:4, side:'left', purpose:'Each propeller turns motor rotation into lift.'},
  {id:'tubes', name:'Motor and arm modules', station:'Frame assembly', stage:1, side:'left', purpose:'The arms hold the four motors in position around the frame.'},
  {id:'power', name:'Power board', station:'Lower-frame prep', stage:0, side:'left', purpose:'It distributes battery power to the drone’s electronics and motor controls.'},
  {id:'controller', name:'Flight controller', station:'Avionics', stage:2, side:'right', purpose:'It reads the sensors and adjusts the motor speeds to keep the drone stable.'},
  {id:'top', name:'Frame plates', station:'Frame assembly', stage:1, side:'right', purpose:'The plates sandwich the four arms and provide mounting surfaces for the electronics.'},
  {id:'landing', name:'Landing gear', station:'Lower-frame prep', stage:0, side:'right', purpose:'It supports the drone on the ground and keeps the frame clear of the surface.'},
];

export function initProductTour({onStation}) {
  const section = document.getElementById('product-tour');
  const host = document.getElementById('product-scene');
  const poster = document.getElementById('product-poster');
  const list = document.getElementById('product-parts');
  const callouts = document.getElementById('product-callouts');
  const toggle = document.getElementById('product-toggle');
  const playback = document.getElementById('product-playback');
  const explore = document.getElementById('product-components');
  const detail = document.getElementById('product-part-detail');
  const stationButton = document.getElementById('product-part-station');
  let autoplay = false;
  let expanded = false;
  let exploring = false;
  let selected;
  let view;

  function selectPart(part) {
    selected=part;
    document.getElementById('product-part-name').textContent=part.name;
    document.getElementById('product-part-purpose').textContent=part.purpose;
    stationButton.textContent='See '+part.station.toLowerCase();
    detail.hidden=false;
    for(const button of section.querySelectorAll('[data-component]')) {
      button.setAttribute('aria-pressed',String(button.dataset.component===part.id));
    }
  }
  stationButton.onclick=()=>{if(selected) onStation(selected.stage);};

  const svgNS = 'http://www.w3.org/2000/svg';
  const leaders = document.createElementNS(svgNS, 'svg');
  leaders.setAttribute('viewBox', '0 0 100 100');
  leaders.setAttribute('preserveAspectRatio', 'none');
  callouts.append(leaders);
  const markers = labels.map(part => {
    const button = document.createElement('button');
    button.type='button';
    button.dataset.component=part.id;
    button.className='product-part-label';
    button.textContent=part.name;
    button.setAttribute('aria-pressed','false');
    button.addEventListener('click',()=>selectPart(part));
    const row = document.createElement('li');
    row.append(button);
    list.append(row);
    const marker = button.cloneNode(true);
    marker.tabIndex=-1;
    marker.dataset.side=part.side;
    marker.addEventListener('click',()=>selectPart(part));
    const leader = document.createElementNS(svgNS, 'polyline');
    leaders.append(leader);
    callouts.append(marker);
    return {marker, leader};
  });

  function showParts() {
    list.hidden=!exploring||!expanded;
    detail.hidden=list.hidden||!selected;
    section.dataset.exploring=String(exploring);
    explore.setAttribute('aria-expanded',String(!list.hidden));
    explore.textContent=list.hidden?'Explore parts':'Hide parts';
  }

  function showPose(value) {
    expanded = value;
    callouts.removeAttribute('data-ready');
    section.dataset.expanded = String(value);
    toggle.setAttribute('aria-pressed', String(value));
    toggle.textContent = value ? 'Assemble' : 'Explode view';
    showParts();
  }

  function updatePoster() {
    poster.src = expanded ? '/models/x500-exploded.webp' : '/models/x500-assembled.webp';
    poster.alt = expanded ? 'X500 with component groups separated' : 'Assembled X500 reference drone';
  }

  function toggleAssembly() {
    showPose(!expanded);
    if (view) view.setExplosion(expanded ? 1 : 0);
    else updatePoster();
  }

  try {
    view = createProductView(host, () => {}, {
      onExpand: toggleAssembly,
      onTarget: amount => showPose(amount === 1),
      onAutoplay(playing, finished) {
        autoplay = playing;
        const hidePlayback = finished || matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (hidePlayback && document.activeElement === playback) toggle.focus({preventScroll:true});
        playback.hidden = hidePlayback;
        playback.textContent = playing ? 'Pause reveal' : 'Resume reveal';
      },
      calloutParts: labels,
      onPaint(anchors) {
        for (const side of ['left','right']) {
          const rows = anchors.map((point,index) => ({...point,index}))
            .filter(point => labels[point.index].side === side).sort((a,b) => a.y - b.y);
          const gap = 62 / Math.max(1, host.clientHeight) * 100;
          let previous = 10 - gap;
          rows.forEach((point,index) => {
            const y = Math.max(previous + gap, Math.min(90 - gap * (rows.length - 1 - index), point.y));
            const x = side === 'left' ? 20 : 80;
            const elbow = side === 'left' ? 23 : 77;
            const {marker,leader} = markers[point.index];
            marker.style.top = y + '%';
            leader.setAttribute('points', x+','+y+' '+elbow+','+y+' '+point.x+','+point.y);
            previous = y;
          });
        }
        callouts.setAttribute('data-ready','');
      },
    });
    host.dataset.live = "true";
    poster.hidden = true;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      showPose(true);
      view.setExplosion(1);
    } else view.setAutoplay(true);
    playback.addEventListener('click', () => view?.setAutoplay(!autoplay));
    host.addEventListener('webglcontextlost', event => {
      event.preventDefault();
      view?.dispose();
      view = undefined;
      delete host.dataset.live;
      showPose(true);
      updatePoster();
      poster.hidden = false;
      playback.hidden = true;
    }, {capture:true, once:true});
  } catch {
    showPose(true);
    updatePoster();
  }
  explore.addEventListener('click',()=>{
    exploring=list.hidden;
    if(exploring&&!expanded) toggleAssembly();
    showParts();
  });
  toggle.addEventListener('click', toggleAssembly);
}
