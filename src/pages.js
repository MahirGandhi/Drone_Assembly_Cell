export function initPages({onLeaveSimulator}) {
  const simulator=document.getElementById('simulator-page'),basis=document.getElementById('engineering-basis');
  function show(page,scroll=true) {
    const technical=page==='basis';
    if(technical) onLeaveSimulator();
    simulator.hidden=technical;basis.hidden=!technical;document.body.dataset.page=page;
    for(const key of ['simulator','basis']) {
      const button=document.getElementById('open-'+key);
      if(key===page) button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
    }
    if(scroll) window.scrollTo({top:0,behavior:'instant'});
  }
  document.getElementById('open-simulator').onclick=()=>show('simulator');
  document.getElementById('open-basis').onclick=()=>show('basis');
  document.getElementById('basis-back').onclick=()=>show('simulator');
  return {show};
}
