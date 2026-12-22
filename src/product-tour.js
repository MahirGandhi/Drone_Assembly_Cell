import {createProductView} from './product-view.js';
import './product-tour.css';

// Group the visible hardware by the station that installs it.
const labels = [
  {id:'screws', name:'Frame fasteners', station:'Frame assembly', side:'left'},
  {id:'props', name:'Propellers', station:'Final assembly', side:'left'},
  {id:'tubes', name:'Motor and arm modules', station:'Frame assembly', side:'left'},
  {id:'power', name:'Power board', station:'Lower-frame prep', side:'left'},
  {id:'controller', name:'Flight controller', station:'Avionics', side:'right'},
  {id:'top', name:'Frame plates', station:'Frame assembly', side:'right'},
  {id:'landing', name:'Landing gear', station:'Lower-frame prep', side:'right'},
];

export function initProductTour() {
  const section = document.getElementById('product-tour');
  const host = document.getElementById('product-scene');
  const poster = document.getElementById('product-poster');
  const list = document.getElementById('product-parts');
  const callouts = document.getElementById('product-callouts');
  const toggle = document.getElementById('product-toggle');
  const playback = document.getElementById('product-playback');
  let autoplay = false;
  let expanded = false;
  let view;

  const svgNS = 'http://www.w3.org/2000/svg';
  const leaders = document.createElementNS(svgNS, 'svg');
  leaders.setAttribute('viewBox', '0 0 100 100');
  leaders.setAttribute('preserveAspectRatio', 'none');
  callouts.append(leaders);
  const markers = labels.map(({name, station, side}) => {
    const row = document.createElement('li');
    row.className = 'product-part-label';
    const title = document.createElement('strong');
    title.textContent = name;
    const detail = document.createElement('small');
    detail.textContent = station;
    row.append(title, detail);
    list.append(row);
    const marker = document.createElement('div');
    marker.className = row.className;
    marker.dataset.side = side;
    marker.append(title.cloneNode(true), detail.cloneNode(true));
    const leader = document.createElementNS(svgNS, 'polyline');
    leaders.append(leader);
    callouts.append(marker);
    return {marker, leader};
  });

  function showPose(value) {
    expanded = value;
    callouts.removeAttribute('data-ready');
    section.dataset.expanded = String(value);
    toggle.setAttribute('aria-expanded', String(value));
    toggle.textContent = value ? 'Assemble' : 'Explode view';
    list.hidden = !value;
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
  toggle.addEventListener('click', toggleAssembly);
}
