import {fetchFile,notify,saveBlob} from './common';
const search=document.querySelector<HTMLInputElement>('#asset-search');
const filter=document.querySelector<HTMLSelectElement>('#kind-filter');
const cards=Array.from(document.querySelectorAll<HTMLElement>('.asset-card'));
const more=document.querySelector<HTMLButtonElement>('#load-more');
const result=document.querySelector<HTMLElement>('#result-count');
const empty=document.querySelector<HTMLElement>('#empty-state');
const zipButton=document.querySelector<HTMLButtonElement>('#zip-visible');
const details=document.querySelector<HTMLDetailsElement>('.side-details');
const dialog=document.querySelector<HTMLDialogElement>('#asset-dialog');
const content=document.querySelector<HTMLElement>('#dialog-content');
const RAW='https://raw.githubusercontent.com/WinslayS/CoCImage/main/';
let limit=48;
let matches=cards;
function render(reset=false){
  if(reset)limit=48;
  const words=(search?.value||'').trim().toLowerCase().split(/[\s_-]+/).filter(Boolean);
  matches=cards.filter(c=>words.every(w=>c.dataset.search?.includes(w))&&(!filter?.value||c.dataset.kind===filter.value));
  const visible=new Set(matches.slice(0,limit));
  cards.forEach(c=>{c.hidden=!visible.has(c);});
  if(result)result.textContent=matches.length+' '+(matches.length===1?'asset':'assets')+(matches.length>limit?' · showing '+limit:'');
  if(more){more.hidden=matches.length<=limit;more.textContent='Show '+Math.min(48,Math.max(0,matches.length-limit))+' more';}
  if(empty)empty.hidden=matches.length!==0;
  if(zipButton&&!zipButton.disabled)zipButton.hidden=matches.length===0;
}
search?.addEventListener('input',()=>render(true));
filter?.addEventListener('change',()=>render(true));
more?.addEventListener('click',()=>{limit+=48;render();});
document.querySelector('#clear-search')?.addEventListener('click',()=>{if(search)search.value='';if(filter)filter.value='';render(true);search?.focus();});
document.addEventListener('keydown',e=>{if(e.key==='/'&&!dialog?.open&&!(e.target instanceof HTMLInputElement)&&!(e.target instanceof HTMLTextAreaElement)&&!(e.target instanceof HTMLSelectElement)&&!(e.target instanceof HTMLElement&&e.target.isContentEditable)){e.preventDefault();search?.focus();}});
if(details&&matchMedia('(max-width:640px)').matches)details.open=false;
render();
let controller:AbortController|undefined;
let opener:HTMLAnchorElement|undefined;
document.querySelector('#asset-grid')?.addEventListener('click',async e=>{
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
  }catch(error){if(!request.signal.aborted){dialog.close();location.assign(link.href);}}
});
document.querySelector('#close-dialog')?.addEventListener('click',()=>dialog?.close());
dialog?.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
dialog?.addEventListener('close',()=>{controller?.abort();content?.replaceChildren();opener?.focus();});
zipButton?.addEventListener('click',async()=>{
  if(!zipButton||zipButton.disabled||!matches.length)return;
  const paths=[...new Set(matches.map(c=>c.dataset.web).filter((p):p is string=>Boolean(p)))];
  if(paths.length>200){notify('Narrow results to 200 assets or fewer, or use Repository ZIP for the entire library.');return;}
  const original=zipButton.querySelector('span');zipButton.disabled=true;
  const files:Record<string,Uint8Array>={};let done=0;let cursor=0;const failures:string[]=[];
  const job=async()=>{while(cursor<paths.length){const path=paths[cursor++];try{const response=await fetchFile(RAW+path.split('/').map(encodeURIComponent).join('/'));files[path]=new Uint8Array(await response.arrayBuffer());}catch{failures.push(path);}finally{done++;if(original)original.textContent=done+'/'+paths.length;}}};
  try{
    await Promise.all(Array.from({length:Math.min(6,paths.length)},job));
    if(failures.length)throw Error(failures.length+' files unavailable. No incomplete archive was created.');
    const {zipSync}=await import('fflate');const zipped=zipSync(files,{level:0});
    const array=new Uint8Array(zipped.length);array.set(zipped);
    saveBlob(new Blob([array],{type:'application/zip'}),'cocimage-webp.zip');notify('ZIP download started · '+paths.length+' files');
  }catch(error){notify(error instanceof Error?error.message:'ZIP creation failed. Use the repository ZIP instead.');}
  finally{zipButton.disabled=false;if(original)original.textContent='ZIP results';render();}
});
