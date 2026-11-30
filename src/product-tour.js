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
  let expanded = false;
  let view;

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
    callouts.append(marker);
    return marker;
  });

  function toggleAssembly() {
    expanded = !expanded;
    section.dataset.expanded = String(expanded);
    toggle.setAttribute('aria-expanded', String(expanded));
    toggle.textContent = expanded ? 'Assemble' : 'Explode view';
    list.hidden = !expanded;
    poster.src = expanded ? '/models/x500-exploded.webp' : '/models/x500-assembled.webp';
    poster.alt = expanded ? 'X500 reference drone with component groups separated' : 'X500 reference drone in assembled configuration';
    view?.setExplosion(expanded ? 1 : 0);
  }

  try {
    view = createProductView(host, () => {}, {
      onExpand: toggleAssembly,
      onPaint(anchors) {
        anchors.forEach(({x, y}, index) => {
          markers[index].style.left = x + '%';
          markers[index].style.top = y + '%';
        });
        callouts.toggleAttribute('data-ready', true);
      },
    });
    poster.hidden = true;
    host.addEventListener('webglcontextlost', event => {
      event.preventDefault();
      view?.dispose();
      view = undefined;
      poster.hidden = false;
      callouts.removeAttribute('data-ready');
    }, {capture:true, once:true});
  } catch (error) {
    console.warn('Using the static product view.', error);
  }
  toggle.addEventListener('click', toggleAssembly);
}
