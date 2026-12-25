import {notify} from './common';
import {initDownloads} from './downloads';
const search=document.querySelector<HTMLInputElement>('#asset-search');
const filter=document.querySelector<HTMLSelectElement>('#kind-filter');
const groupFilter=document.querySelector<HTMLSelectElement>('#group-filter');
const sort=document.querySelector<HTMLSelectElement>('#sort-filter');
const grid=document.querySelector<HTMLElement>('#asset-grid');
const cards=Array.from(document.querySelectorAll<HTMLElement>('.asset-card'));
const more=document.querySelector<HTMLButtonElement>('#load-more');
const result=document.querySelector<HTMLElement>('#result-count');
const empty=document.querySelector<HTMLElement>('#empty-state');
const details=document.querySelector<HTMLDetailsElement>('.side-details');
const dialog=document.querySelector<HTMLDialogElement>('#asset-dialog');
const content=document.querySelector<HTMLElement>('#dialog-content');
let limit=48;
let matches=cards;
let selected=new Set<string>();
try{const stored:unknown=JSON.parse(sessionStorage.getItem('cocimage-selection')||'[]');if(Array.isArray(stored))selected=new Set(stored.filter((s):s is string=>typeof s==='string'));}catch{}
function updateSelection(){
  try{sessionStorage.setItem('cocimage-selection',JSON.stringify([...selected]));}catch{}
  for(const card of cards){
    const checked=selected.has(card.dataset.id||'');
    card.classList.toggle('is-selected',checked);
    const checkbox=card.querySelector<HTMLInputElement>('.asset-select');
    if(checkbox)checkbox.checked=checked;
  }
  const count=document.querySelector('#selected-count');if(count)count.textContent=selected.size+' selected';
  const clear=document.querySelector<HTMLButtonElement>('#clear-selection');if(clear)clear.disabled=selected.size===0;
}
function render(reset=false){
  if(reset)limit=48;
  const words=(search?.value||'').trim().toLowerCase().split(/[\s_-]+/).filter(Boolean);
  matches=cards.filter(c=>words.every(w=>c.dataset.search?.includes(w))&&(!filter?.value||c.dataset.kind===filter.value)&&(!groupFilter?.value||c.dataset.group===groupFilter.value));
  if(sort?.value==='az'||sort?.value==='za'){
    const sign=sort.value==='az'?1:-1;
    matches.sort((a,b)=>sign*((a.dataset.name||'').localeCompare(b.dataset.name||'','en',{numeric:true})||(a.dataset.id||'').localeCompare(b.dataset.id||'')));
  }
  const visible=matches.slice(0,limit);
  const visibleSet=new Set(visible);
  grid?.querySelectorAll('.group-heading').forEach(n=>n.remove());
  for(const c of cards)c.hidden=!visibleSet.has(c);
  let last='';
  const fragment=document.createDocumentFragment();
  for(const c of visible){
    const heading=c.dataset.heading||'';
    if((!sort?.value||sort.value==='game')&&!words.length&&heading!==last){
      const h=document.createElement('h2');h.className='group-heading';h.textContent=heading;fragment.append(h);last=heading;
    }
    const img=c.querySelector<HTMLImageElement>('img[data-src]');
    if(img&&!img.hasAttribute('src')){
      if(img.dataset.srcset)img.srcset=img.dataset.srcset;
      if(img.dataset.src)img.src=img.dataset.src;
    }
    fragment.append(c);
  }
  grid?.prepend(fragment);
  if(result)result.textContent=matches.length+' '+(matches.length===1?'asset':'assets')+(matches.length>limit?' · showing '+limit:'');
  if(more){more.hidden=matches.length<=limit;more.textContent='Show '+Math.min(48,Math.max(0,matches.length-limit))+' more';}
  if(empty)empty.hidden=matches.length!==0;
  const selectResults=document.querySelector<HTMLButtonElement>('#select-results');if(selectResults)selectResults.disabled=!matches.length;
}
const params=new URLSearchParams(location.search);
if(search)search.value=params.get('q')||'';
if(filter&&Array.from(filter.options).some(o=>o.value===params.get('type')))filter.value=params.get('type')||'';
if(sort&&Array.from(sort.options).some(o=>o.value===params.get('sort')))sort.value=params.get('sort')||'game';
if(groupFilter&&Array.from(groupFilter.options).some(o=>o.value===params.get('group')))groupFilter.value=params.get('group')||'';
function updateQuery(){
  const url=new URL(location.href);
  for(const [key,value] of [['q',search?.value.trim()],['type',filter?.value],['sort',sort?.value==='game'?'':sort?.value],['group',groupFilter?.value]]){if(value)url.searchParams.set(key,value);else url.searchParams.delete(key);}
  history.replaceState(null,'',url);
}
let typing:ReturnType<typeof setTimeout>;
search?.addEventListener('input',()=>{clearTimeout(typing);typing=setTimeout(()=>{render(true);updateQuery();},90);});
for(const el of [filter,sort,groupFilter])el?.addEventListener('change',()=>{render(true);updateQuery();});
more?.addEventListener('click',()=>{const old=limit;limit+=48;render();matches[old]?.querySelector<HTMLElement>('a')?.focus({preventScroll:true});});
document.querySelector('#clear-search')?.addEventListener('click',()=>{if(search)search.value='';if(filter)filter.value='';if(groupFilter)groupFilter.value='';render(true);updateQuery();search?.focus();});
document.querySelector('#select-results')?.addEventListener('click',()=>{for(const c of matches)if(c.dataset.id)selected.add(c.dataset.id);updateSelection();});
document.querySelector('#clear-selection')?.addEventListener('click',()=>{selected.clear();updateSelection();});
grid?.addEventListener('change',e=>{
  if(!(e.target instanceof HTMLInputElement)||!e.target.matches('.asset-select'))return;
  const id=e.target.closest<HTMLElement>('.asset-card')?.dataset.id;if(!id)return;
  if(e.target.checked)selected.add(id);else selected.delete(id);updateSelection();
});
document.addEventListener('keydown',e=>{if(e.key==='/'&&!document.querySelector('dialog[open]')&&!(e.target instanceof HTMLInputElement)&&!(e.target instanceof HTMLTextAreaElement)&&!(e.target instanceof HTMLSelectElement)&&!(e.target instanceof HTMLElement&&e.target.isContentEditable)){e.preventDefault();search?.focus();}});
if(details&&matchMedia('(max-width:640px)').matches)details.open=false;
document.querySelector<HTMLElement>('#catalog-refine')?.removeAttribute('hidden');
document.querySelector<HTMLElement>('#zip-visible')?.removeAttribute('hidden');
document.querySelectorAll<HTMLElement>('.card-select').forEach(n=>n.hidden=false);
updateSelection();render();
initDownloads(()=>matches.map(c=>c.dataset.id||''),()=>[...selected]);
let controller:AbortController|undefined;
let opener:HTMLAnchorElement|undefined;
grid?.addEventListener('click',async e=>{
  if(!(e instanceof MouseEvent)||e.button!==0||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||!(e.target instanceof Element))return;
  const link=e.target.closest<HTMLAnchorElement>('[data-asset-link]');
  if(!link||!dialog||!content||typeof dialog.showModal!=='function')return;
  e.preventDefault();opener=link;controller?.abort();const request=new AbortController();controller=request;
  content.replaceChildren();const loading=document.createElement('p');loading.className='dialog-loading';loading.textContent='Loading asset…';content.append(loading);
  if(!dialog.open)dialog.showModal();
  try{
    const response=await fetch(link.href,{signal:request.signal});if(!response.ok)throw Error('Asset page unavailable');
    const page=new DOMParser().parseFromString(await response.text(),'text/html');const section=page.querySelector('[data-asset-detail]');
    if(!section)throw Error('No asset data');
    if(request.signal.aborted||!dialog.open)return;
    content.replaceChildren(document.importNode(section,true));
    const img=content.querySelector<HTMLImageElement>('[data-detail-image]');
    const px=content.querySelector<HTMLElement>('[data-pixel-size]');
    if(img?.complete&&img.naturalWidth&&px)px.textContent=img.naturalWidth+' × '+img.naturalHeight+' px';
  }catch(error){if(!request.signal.aborted){dialog.close();notify('Opening the standalone asset page');location.assign(link.href);}}
});
document.querySelector('#close-dialog')?.addEventListener('click',()=>dialog?.close());
dialog?.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
dialog?.addEventListener('close',()=>{controller?.abort();content?.replaceChildren();opener?.focus();});
