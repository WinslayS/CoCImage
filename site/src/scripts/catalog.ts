import {matchesSearch} from '../lib/asset-search';
import {rememberOrigin,takeReturn} from './catalog-return';
import {initPreviewZoom,destroyPreviewZoom} from './preview-zoom';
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
const categoryDialog=document.querySelector<HTMLDialogElement>('#category-dialog');
const categoryToggle=document.querySelector<HTMLButtonElement>('#category-toggle');
const drawerBody=document.querySelector<HTMLElement>('#category-drawer-body');
const sidebar=details?.closest<HTMLElement>('.sidebar');
const categoryNav=details?.querySelector<HTMLElement>('nav');
const narrow=matchMedia('(max-width:1024px)');
const controls=document.querySelector<HTMLElement>('.catalog-controls');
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
// Card layout and interaction never wait for the remote image.
const previewDecodes=new WeakMap<HTMLImageElement,string>();
function previewReady(img:HTMLImageElement){
  if(!img.complete||!img.naturalWidth||img.dataset.previewState==='ready')return;
  const src=img.currentSrc||img.src;
  if(previewDecodes.get(img)===src)return;
  previewDecodes.set(img,src);
  const reveal=()=>{
    if(previewDecodes.get(img)!==src)return;
    previewDecodes.delete(img);
    if((img.currentSrc||img.src)!==src||!img.complete||!img.naturalWidth)return;
    img.dataset.previewState='ready';
  };
  if(typeof img.decode==='function')img.decode().then(reveal,reveal);
  else reveal();
}
function previewError(img:HTMLImageElement){
  previewDecodes.delete(img);
  img.dataset.previewState='error';
}
grid?.addEventListener('load',event=>{
  if(event.target instanceof HTMLImageElement&&event.target.matches('img[data-src]'))previewReady(event.target);
},true);
grid?.addEventListener('error',event=>{
  if(event.target instanceof HTMLImageElement&&event.target.matches('img[data-src]'))previewError(event.target);
},true);
function preparePreview(img:HTMLImageElement){
  // Already loaded images (including cached images) need no entrance effect.
  if(img.dataset.previewState==='ready'||img.dataset.previewState==='error')return;
  if(!img.dataset.previewState&&img.hasAttribute('src')&&img.complete){
    img.dataset.previewState=img.naturalWidth?'ready':'error';
    return;
  }
  img.dataset.previewState='pending';
  if(!img.hasAttribute('src')){
    if(img.dataset.srcset)img.srcset=img.dataset.srcset;
    if(img.dataset.src)img.src=img.dataset.src;
  }
  // Also cover a synchronous cache hit or a load event before DOM insertion.
  if(img.complete&&img.naturalWidth)previewReady(img);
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
    if(img)preparePreview(img);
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
function render(restoreCount=0){
  matches=cards.filter(c=>matchesSearch(c.dataset.search||'',search?.value||'')&&(!section||c.dataset.group===section));
  observer?.disconnect();
  grid?.querySelectorAll('.group-heading').forEach(n=>n.remove());
  for(const c of cards)c.hidden=true;
  rendered=0;lastHeading='';appendBatch();
  while(rendered<Math.min(restoreCount,matches.length))appendBatch();
  observe();
  if(result){result.textContent=String(matches.length);result.setAttribute('aria-label',matches.length+' results');}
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
  history.replaceState({...history.state,cocimageCatalog:null},'',url);
}
function resetResultScroll(){
  if(!grid||!controls)return;
  const delta=grid.getBoundingClientRect().top-controls.getBoundingClientRect().bottom-12;
  if(delta<0)window.scrollBy({top:delta,behavior:'instant'});
}
let typing:ReturnType<typeof setTimeout>;
search?.addEventListener('input',()=>{clearTimeout(typing);typing=setTimeout(()=>{render();updateQuery();resetResultScroll();},90);});
for(const b of buttons)b.addEventListener('click',()=>{section=b.dataset.section||'';render();updateQuery();resetResultScroll();});
document.querySelector('#clear-search')?.addEventListener('click',()=>{if(search)search.value='';section='';render();updateQuery();resetResultScroll();search?.focus({preventScroll:true});});
document.querySelector('#select-results')?.addEventListener('click',()=>{for(const c of matches)if(c.dataset.id)selected.add(c.dataset.id);updateSelection();});
document.querySelector('#clear-selection')?.addEventListener('click',()=>{selected.clear();updateSelection();});
grid?.addEventListener('change',e=>{
  if(!(e.target instanceof HTMLInputElement)||!e.target.matches('.asset-select'))return;
  const id=e.target.closest<HTMLElement>('.asset-card')?.dataset.id;if(!id)return;
  if(e.target.checked)selected.add(id);else selected.delete(id);updateSelection();
});
document.addEventListener('keydown',e=>{if(e.key==='/'&&!document.querySelector('dialog[open]')&&!(e.target instanceof HTMLInputElement)&&!(e.target instanceof HTMLTextAreaElement)&&!(e.target instanceof HTMLSelectElement)&&!(e.target instanceof HTMLElement&&e.target.isContentEditable)){e.preventDefault();search?.focus();}});
if(details&&sidebar&&categoryDialog&&categoryToggle&&drawerBody&&categoryNav&&typeof categoryDialog.showModal==='function'){
  const syncSidebar=()=>{
    if(narrow.matches){
      drawerBody.append(categoryNav);
      sidebar.hidden=true;
      categoryToggle.hidden=false;
    }else{
      if(categoryDialog.open)categoryDialog.close();
      details.append(categoryNav);
      details.open=true;
      sidebar.hidden=false;
      categoryToggle.hidden=true;
    }
  };
  syncSidebar();
  narrow.addEventListener('change',syncSidebar);
  categoryToggle.addEventListener('click',()=>{
    if(!categoryDialog.open&&narrow.matches){
      categoryDialog.showModal();
      categoryToggle.setAttribute('aria-expanded','true');
      const current=categoryNav.querySelector<HTMLElement>('[aria-current="page"]');
      if(current){
        const bodyRect=drawerBody.getBoundingClientRect(),currentRect=current.getBoundingClientRect();
        if(currentRect.bottom>bodyRect.bottom||currentRect.top<bodyRect.top)drawerBody.scrollTop+=currentRect.top-bodyRect.top-12;
      }
    }
  });
  document.querySelector('#close-categories')?.addEventListener('click',()=>categoryDialog.close());
  categoryDialog.addEventListener('click',e=>{
    if(e.target!==categoryDialog)return;
    const rect=categoryDialog.getBoundingClientRect();
    if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)categoryDialog.close();
  });
  categoryDialog.addEventListener('close',()=>{
    categoryToggle.setAttribute('aria-expanded','false');
    if(narrow.matches)categoryToggle.focus({preventScroll:true});
  });
}else if(details&&narrow.matches){
  details.open=false;
}
document.querySelector<HTMLElement>('#catalog-refine')?.removeAttribute('hidden');
document.querySelector<HTMLElement>('#zip-visible')?.removeAttribute('hidden');
document.querySelectorAll<HTMLElement>('.card-select').forEach(n=>n.hidden=false);
const catalogURL=()=>location.pathname+location.search;
const snapshot=()=>({url:catalogURL(),y:window.scrollY,rendered});
const saveSnapshot=()=>{try{history.replaceState({...history.state,cocimageCatalog:snapshot()},'');}catch{}};
if('scrollRestoration' in history)history.scrollRestoration='manual';
const restored=takeReturn(catalogURL());
updateSelection();render(restored?.rendered);
if(restored)requestAnimationFrame(()=>window.scrollTo({top:restored.y,behavior:'instant'}));
window.addEventListener('pagehide',saveSnapshot);
window.addEventListener('pageshow',e=>{if(e.persisted){const s=takeReturn(catalogURL())||history.state?.cocimageCatalog;if(s?.url===catalogURL()){while(rendered<Math.min(s.rendered,matches.length))appendBatch();window.scrollTo({top:s.y,behavior:'instant'});}}});
initDownloads(()=>matches.map(c=>c.dataset.id||''),()=>[...selected]);
let controller:AbortController|undefined;
let opener:HTMLAnchorElement|undefined;
document.addEventListener('click',async e=>{
  if(!(e instanceof MouseEvent)||e.button!==0||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||!(e.target instanceof Element))return;
  const permalink=e.target.closest<HTMLAnchorElement>('[data-modal-permalink]');
  if(permalink&&dialog?.open){rememberOrigin(new URL(permalink.href).pathname,snapshot());saveSnapshot();return;}
  const link=e.target.closest<HTMLAnchorElement>('[data-asset-link], [data-related-artwork]');
  if(!link||!dialog||!content||typeof dialog.showModal!=='function')return;
  e.preventDefault();if(!dialog.open)opener=link;controller?.abort();const request=new AbortController();controller=request;
  // Keep the previous inspector intact until the next asset is available.
  // Clearing it first shrinks the dialog and replays its layout/animation.
  const switching=dialog.open&&!!content.querySelector('[data-asset-detail]');
  if(!switching){
    destroyPreviewZoom(content);content.replaceChildren();
    const loading=document.createElement('p');loading.className='dialog-loading';loading.textContent='Loading asset…';content.append(loading);
  }
  content.setAttribute('aria-busy','true');
  if(!dialog.open)dialog.showModal();
  try{
    const response=await fetch(link.href,{signal:request.signal});if(!response.ok)throw Error('Asset page unavailable');
    const page=new DOMParser().parseFromString(await response.text(),'text/html');const section=page.querySelector('[data-asset-detail]');
    if(!section)throw Error('No asset data');
    if(request.signal.aborted||!dialog.open)return;
    const scroll=switching?dialog.scrollTop:0;
    const background=switching?content.querySelector<HTMLElement>('[data-preview-background]')?.dataset.previewBackground:undefined;
    const next=document.importNode(section,true);
    if(background){
      const stage=next.querySelector<HTMLElement>('[data-preview-background]');
      if(stage)stage.dataset.previewBackground=background;
      next.querySelectorAll<HTMLButtonElement>('[data-background]').forEach(button=>{
        const active=button.dataset.background===background;
        button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));
      });
    }
    destroyPreviewZoom(content);
    content.replaceChildren(next);
    content.querySelector('[data-modal-permalink]')?.removeAttribute('hidden');
    initPreviewZoom(content);
    if(switching){
      const current=content.querySelector<HTMLElement>('.artwork-tab.current');
      if(current){current.tabIndex=-1;current.focus({preventScroll:true});}
    }
    dialog.scrollTop=scroll;
    const img=content.querySelector<HTMLImageElement>('[data-detail-image]');
    const px=content.querySelector<HTMLElement>('[data-pixel-size]');
    if(img?.complete&&img.naturalWidth&&px)px.textContent=img.naturalWidth+' × '+img.naturalHeight+' px';
  }catch(error){
    if(!request.signal.aborted){
      if(switching&&dialog.open){notify('Could not load the other artwork. Please try again.');}
      else{rememberOrigin(new URL(link.href).pathname,snapshot());saveSnapshot();dialog.close();notify('Opening the standalone asset page');location.assign(link.href);}
    }
  }finally{if(controller===request)content.removeAttribute('aria-busy');}
});
document.querySelector('#close-dialog')?.addEventListener('click',()=>dialog?.close());
dialog?.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
dialog?.addEventListener('close',()=>{controller?.abort();if(content){destroyPreviewZoom(content);content.replaceChildren();content.removeAttribute('aria-busy');}opener?.focus({preventScroll:true});});
