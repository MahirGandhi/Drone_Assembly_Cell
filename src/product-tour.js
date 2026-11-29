import {components} from './product.js';
import {createProductView} from './product-view.js';
import './product-tour.css';

export function initProductTour({onShowPart}) {
  const section = document.getElementById('product-tour');
  const host = document.getElementById('product-scene');
  const list = document.getElementById('product-parts');
  const slider = document.getElementById('product-explosion');
  const toggle = document.getElementById('product-toggle');
  const rotation = document.getElementById('product-rotation');
  const isolate = document.getElementById('product-isolate');
  const filter = document.getElementById('product-filter');
  const buttons = new Map();
  let selected = null;
  let expanded = false;
  let rotating = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let view;

  function showSelection() {
    for (const [id, button] of buttons) button.setAttribute('aria-pressed', String(id === selected?.id));
    document.getElementById('product-part-name').textContent = selected?.name ?? 'X500 V2 assembly';
    document.getElementById('product-part-purpose').textContent = selected?.purpose ?? 'Four motor arms connect to a central frame, with landing gear underneath.';
    // Product functions stay separate from the process explanation below the model.
    document.getElementById('product-stage').hidden = true;
    document.getElementById('product-process-context').textContent = selected?.work ?? 'Explore the parts, then follow the frame into assembly.';
    isolate.disabled = !selected;
  }

  function select(id) {
    const part = components.find(component => component.id === id);
    if (!part) return;
    if (!expanded) spread(100);
    selected = part;
    if (buttons.get(id)?.hidden) {
      filter.value = 'all';
      for (const button of buttons.values()) button.hidden = false;
    }
    view?.select(id);
    showSelection();
    const button = buttons.get(id);
    if (button) list.scrollTop = Math.max(0, button.offsetTop - list.clientHeight / 2 + button.clientHeight / 2);
  }

  function rotationState(value) {
    rotating = value;
    if (rotation) {
      rotation.textContent = rotating ? 'Pause rotation' : 'Rotate model';
      rotation.setAttribute('aria-pressed', String(rotating));
    }
  }

  function spread(value) {
    const amount = Math.max(0, Math.min(100, Number(value)));
    slider.value = String(amount);
    document.getElementById('product-spread').value = `${amount}%`;
    expanded = amount > 0;
    section.dataset.expanded = String(expanded);
    if (toggle) {
      toggle.textContent = expanded ? 'Assemble drone' : 'Expand assembly';
      toggle.setAttribute('aria-pressed', String(expanded));
    }
    if (!expanded) {
      selected = null;
      isolate.checked = false;
      view?.setIsolation(false);
      view?.select(null);
      showSelection();
    }
    view?.setExplosion(amount / 100);
  }

  for (const part of components) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = `${part.name} ×${part.quantity}`;
    button.addEventListener('click', () => select(part.id));
    list.append(button);
    buttons.set(part.id, button);
  }
  filter.addEventListener('change', event => {
    for (const part of components) buttons.get(part.id).hidden = event.target.value !== 'all' && part.system !== event.target.value;
    if (selected && buttons.get(selected.id).hidden) {
      const first = components.find(part => !buttons.get(part.id).hidden);
      if (first) select(first.id);
    }
  });
  showSelection();
  spread(0);
  rotationState(rotating);

  try {
    view = createProductView(host, select, {
      onExpand: () => spread(100),
      onRotationChange: rotationState,
      onCameraChange: mode => {
        for (const key of ['iso', 'top']) document.getElementById('product-' + key).setAttribute('aria-pressed', String(key === mode));
      },
    });
    view.setRotation(rotating);
  } catch (error) {
    console.error(error);
    host.textContent = 'The model is unavailable. Choose a component to see what it does.';
    for (const id of ['product-explosion', 'product-assemble', 'product-explode', 'product-toggle', 'product-rotation', 'product-isolate', 'product-top', 'product-iso']) {
      const control = document.getElementById(id);
      if (control) control.disabled = true;
    }
    rotationState(false);
  }

  for (const mode of ['iso', 'top']) document.getElementById('product-' + mode).addEventListener('click', () => view?.setCamera(mode));
  isolate.addEventListener('change', event => view?.setIsolation(event.target.checked));
  slider.addEventListener('input', () => spread(slider.value));
  document.getElementById('product-assemble').addEventListener('click', () => spread(0));
  document.getElementById('product-explode').addEventListener('click', () => spread(100));
  toggle?.addEventListener('click', () => spread(expanded ? 0 : 100));
  rotation?.addEventListener('click', () => view?.setRotation(!rotating));
  document.getElementById('product-reset')?.addEventListener('click', () => {
    isolate.checked = false;
    view?.setIsolation(false);
    view?.setCamera('iso');
  });
  document.getElementById('product-to-station').addEventListener('click', () => onShowPart(selected ?? components[0]));
}
