import {notify} from './common';
import {initDownloads} from './downloads';
const search=document.querySelector<HTMLInputElement>('#asset-search');
const grid=document.querySelector<HTMLElement>('#asset-grid');
const cards=Array.from(document.querySelectorAll<HTMLElement>('.asset-card'));
const buttons=Array.from(document.querySelectorAll<HTMLButtonElement>('[data-section]'));
const sentinel=document.querySelector<HTMLElement>('#scroll-sentinel');
const result=document.querySelector<HTMLElement>('#result-count');
const empty=document.querySelector<HTMLElement>('#empty-state');
const details=document.querySelector<HTMLDetailsElement>('.side-details');
const dialog=document.querySelector<HTMLDialogElement>('#asset-dialog');
const content=document.querySelector<HTMLElement>('#dialog-content');
let section='',rendered=0,lastHeading='',matches=cards;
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
  const download=document.querySelector<HTMLButtonElement>('#zip-visible');
  if(download){const label=download.querySelector('span');if(label)label.textContent=selected.size?'Download selected ('+selected.size+')':'Downloads';}
  const clear=document.querySelector<HTMLButtonElement>('#clear-selection');if(clear)clear.disabled=selected.size===0;
}
function appendBatch(){
  if(!grid)return;
  const end=Math.min(rendered+48,matches.length),fragment=document.createDocumentFragment();
  for(const c of matches.slice(rendered,end)){
    const heading=c.dataset.heading||'';
    if(heading!==lastHeading){
      const h=document.createElement('h2');h.className='group-heading';h.textContent=heading;fragment.append(h);lastHeading=heading;
    }
    const img=c.querySelector<HTMLImageElement>('img[data-src]');
    if(img&&!img.hasAttribute('src')){
      if(img.dataset.srcset)img.srcset=img.dataset.srcset;
      if(img.dataset.src)img.src=img.dataset.src;
    }
    c.hidden=false;fragment.append(c);
  }
  // Existing hidden cards remain in the DOM for accessible static links.
  const next=grid.querySelector('.asset-card[hidden]');
  grid.insertBefore(fragment,next||null);
  rendered=end;
  if(sentinel)sentinel.hidden=rendered>=matches.length;
}
let observer:IntersectionObserver|undefined;
function observe(){
  if(!sentinel)return;
  observer?.disconnect();
  if(rendered>=matches.length)return;
  if('IntersectionObserver' in window){
    observer=new IntersectionObserver(entries=>{
      if(entries.some(e=>e.isIntersecting)){observer?.disconnect();appendBatch();observe();}
    },{rootMargin:'0px 0px 320px 0px'});
    observer.observe(sentinel);
  }else{
    // Compatibility fallback without a manual button.
    while(rendered<matches.length)appendBatch();
  }
}
function render(){
  const words=(search?.value||'').trim().toLowerCase().split(/[\s_-]+/).filter(Boolean);
  matches=cards.filter(c=>words.every(w=>c.dataset.search?.includes(w))&&(!section||c.dataset.group===section));
  observer?.disconnect();
  grid?.querySelectorAll('.group-heading').forEach(n=>n.remove());
  for(const c of cards)c.hidden=true;
  rendered=0;lastHeading='';appendBatch();observe();
  if(result)result.textContent=matches.length+' '+(matches.length===1?'asset':'assets');
  if(empty)empty.hidden=matches.length!==0;
  const selectResults=document.querySelector<HTMLButtonElement>('#select-results');if(selectResults)selectResults.disabled=!matches.length;
  for(const b of buttons){const active=(b.dataset.section||'')===section;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));}
}
const params=new URLSearchParams(location.search);
if(search)search.value=params.get('q')||'';
const initial=params.get('group')||'';
const oldGroups:Record<string,string>={regular:'Regular troops',dark:'Dark troops',super:'Super troops',siege:'Siege machines',squads:'Squads',other:'Other troops'};
const requested=oldGroups[initial]||initial;
if(buttons.some(b=>b.dataset.section===requested))section=requested;
function updateQuery(){
  const url=new URL(location.href);
  for(const key of ['type','sort'])url.searchParams.delete(key);
  for(const [key,value] of [['q',search?.value.trim()],['group',section]]){if(value)url.searchParams.set(key,value);else url.searchParams.delete(key);}
  history.replaceState(null,'',url);
}
let typing:ReturnType<typeof setTimeout>;
search?.addEventListener('input',()=>{clearTimeout(typing);typing=setTimeout(()=>{render();updateQuery();},90);});
for(const b of buttons)b.addEventListener('click',()=>{section=b.dataset.section||'';render();updateQuery();});
document.querySelector('#clear-search')?.addEventListener('click',()=>{if(search)search.value='';section='';render();updateQuery();search?.focus();});
document.querySelector('#select-results')?.addEventListener('click',()=>{for(const c of matches)if(c.dataset.id)selected.add(c.dataset.id);updateSelection();});
document.querySelector('#clear-selection')?.addEventListener('click',()=>{selected.clear();updateSelection();});
grid?.addEventListener('change',e=>{
  if(!(e.target instanceof HTMLInputElement)||!e.target.matches('.asset-select'))return;
  const id=e.target.closest<HTMLElement>('.asset-card')?.dataset.id;if(!id)return;
  if(e.target.checked)selected.add(id);else selected.delete(id);updateSelection();
});
document.addEventListener('keydown',e=>{if(e.key==='/'&&!document.querySelector('dialog[open]')&&!(e.target instanceof HTMLInputElement)&&!(e.target instanceof HTMLTextAreaElement)&&!(e.target instanceof HTMLSelectElement)&&!(e.target instanceof HTMLElement&&e.target.isContentEditable)){e.preventDefault();search?.focus();}});
if(details){
  const narrow=matchMedia('(max-width:640px)');
  const syncSidebar=()=>{details.open=!narrow.matches;};
  syncSidebar();
  narrow.addEventListener('change',syncSidebar);
}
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
