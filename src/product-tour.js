import {components} from './product.js';
import {createProductView} from './product-view.js';
import './product-tour.css';

export function initProductTour() {
  const section = document.getElementById('product-tour');
  const host = document.getElementById('product-scene');
  const poster = document.getElementById('product-poster');
  const list = document.getElementById('product-parts');
  const callouts = document.getElementById('product-callouts');
  const toggle = document.getElementById('product-toggle');
  const playback = document.getElementById('product-playback');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let autoplay = false;
  let expanded = false;
  let view;

  const leaders = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  leaders.setAttribute('viewBox', '0 0 100 100');
  leaders.setAttribute('preserveAspectRatio', 'none');
  callouts.append(leaders);
  const markers = components.map((part, index) => {
    const row = document.createElement('li');
    const number = document.createElement('span');
    number.className = 'part-number';
    number.textContent = index + 1;
    const detail = document.createElement('div');
    const name = document.createElement('strong');
    name.textContent = part.name + ' ×' + part.quantity;
    const purpose = document.createElement('p');
    purpose.textContent = part.purpose;
    detail.append(name, purpose);
    row.append(number, detail);
    list.append(row);
    const marker = number.cloneNode(true);
    const leader = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    leaders.append(leader);
    callouts.append(marker);
    return {marker, leader};
  });

  function updatePoster() {
    poster.src = expanded ? '/models/x500-exploded.webp' : '/models/x500-assembled.webp';
    poster.alt = expanded ? 'X500 reference drone with component groups separated' : 'X500 reference drone in assembled configuration';
  }

  function showPose(exploded, showParts) {
    expanded = exploded;
    callouts.removeAttribute('data-ready');
    section.dataset.expanded = String(expanded);
    toggle.setAttribute('aria-expanded', String(showParts));
    toggle.textContent = expanded ? 'Assemble' : 'Explode view';
    list.hidden = !showParts;
  }

  function toggleAssembly() {
    showPose(!expanded, !expanded);
    if (view) view.setExplosion(expanded ? 1 : 0);
    else updatePoster();
  }

  try {
    view = createProductView(host, () => {}, {
      onExpand: toggleAssembly,
      onTarget(amount) {
        showPose(amount === 1, amount === 1 || !list.hidden);
      },
      onAutoplay(playing) {
        autoplay = playing;
        playback.hidden = reducedMotion.matches;
        playback.textContent = playing ? 'Pause animation' : 'Play animation';
      },
      onPaint(anchors) {
        const gap = 2700 / Math.max(1,host.clientHeight);
        const sides = [[],[]];
        const order = anchors.map((anchor,index)=>({...anchor,index})).sort((a,b)=>a.x-b.x);
        order.forEach((point,index)=>sides[index<Math.ceil(order.length/2)?0:1].push(point));
        sides.forEach((side,index)=>{
          const x=index===0?7:93;
          side.sort((a,b)=>a.y-b.y);
          const rowGap=Math.min(gap, 90 / Math.max(1,side.length-1));
          const positions=side.map((point,i)=>Math.min(95-(side.length-1-i)*rowGap,Math.max(i?0:5,point.y)));
          for(let i=1;i<positions.length;i++) positions[i]=Math.max(positions[i],positions[i-1]+rowGap);
          side.forEach((point,i)=>{
            const {marker,leader}=markers[point.index];
            marker.style.left=x+'%';
            marker.style.top=positions[i]+'%';
            for(const [key,value] of Object.entries({x1:point.x,y1:point.y,x2:x,y2:positions[i]})) leader.setAttribute(key,value);
          });
        });
        callouts.toggleAttribute('data-ready', true);
      },
    });
    poster.hidden = true;
    if (reducedMotion.matches) {
      showPose(true, true);
      view.setExplosion(1);
    } else {
      view.setAutoplay(true);
    }
    playback.addEventListener('click', () => view?.setAutoplay(!autoplay));
    host.addEventListener('webglcontextlost', event => {
      event.preventDefault();
      view?.dispose();
      view = undefined;
      updatePoster();
      poster.hidden = false;
      playback.hidden = true;
      callouts.removeAttribute('data-ready');
    }, {capture:true, once:true});
  } catch (error) {
    showPose(true, true);
    updatePoster();
    console.warn('Using the static product view.', error);
  }
  toggle.addEventListener('click', toggleAssembly);
}
