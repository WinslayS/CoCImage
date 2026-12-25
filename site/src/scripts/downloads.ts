import {copy,fetchFile,notify,saveBlob} from './common';
import {planDownloads,type DownloadAsset,type DownloadFormat} from './download-plan';
type Index={version:number;categories:{id:string;name:string}[];assets:DownloadAsset[]};
const RAW='https://raw.githubusercontent.com/WinslayS/CoCImage/main/';
const MAX_FILES=650, MAX_BYTES=64*1024*1024;
const remote=(path:string)=>RAW+path.split('/').map(encodeURIComponent).join('/');
const pretty=(n:number)=>n<1024?n+' B':n<1024*1024?(n/1024).toFixed(1)+' KB':(n/1024/1024).toFixed(1)+' MB';
export function initDownloads(getResults:()=>string[],getSelected:()=>string[]){
  const el=<T extends HTMLElement>(id:string)=>document.getElementById(id) as T|null;
  const dialog=el<HTMLDialogElement>('download-dialog'),scope=el<HTMLSelectElement>('download-scope'),format=el<HTMLSelectElement>('download-format'),fallback=el<HTMLInputElement>('download-fallback'),picks=el<HTMLElement>('category-picks'),fieldset=el<HTMLElement>('download-categories'),summary=el<HTMLElement>('download-summary'),zip=el<HTMLButtonElement>('download-zip'),json=el<HTMLButtonElement>('download-json'),paths=el<HTMLButtonElement>('download-paths'),cancel=el<HTMLButtonElement>('cancel-download'),progress=el<HTMLElement>('download-progress'),meter=el<HTMLProgressElement>('download-meter'),status=el<HTMLElement>('download-status');
  if(!dialog||!scope||!format||!fallback||!picks||!fieldset||!summary||!zip||!json||!paths||!cancel||!progress||!meter||!status)return;
  let index:Index|undefined,loading:Promise<Index>|undefined,controller:AbortController|undefined;
  const getAssets=()=>{
    if(!index)return [];
    if(scope.value==='categories'){
      const chosen=new Set(Array.from(picks.querySelectorAll<HTMLInputElement>('input:checked')).map(e=>e.value));
      return index.assets.filter(a=>chosen.has(a.category));
    }
    const ids=new Set(scope.value==='selected'?getSelected():getResults());
    return index.assets.filter(a=>ids.has(a.id));
  };
  const getPlan=()=>planDownloads(getAssets(),format.value as DownloadFormat,fallback.checked);
  function refresh(){
    fieldset.hidden=scope.value!=='categories';
    fallback.parentElement!.hidden=!['64','128','256','512'].includes(format.value);
    const busy=Boolean(controller);
    for(const e of [scope,format,fallback,...picks.querySelectorAll<HTMLInputElement>('input'),...fieldset.querySelectorAll<HTMLButtonElement>('button')])e.disabled=busy;
    if(!index){zip.disabled=json.disabled=paths.disabled=true;return;}
    const plan=getPlan();
    const tooBig=plan.files.size>MAX_FILES||plan.bytes>MAX_BYTES;
    const extras=[plan.missing?plan.missing+' unavailable (excluded)':'',plan.substituted?plan.substituted+' using default WebP':'',tooBig?'ZIP limit exceeded — narrow the selection or use repository ZIP':''].filter(Boolean);
    summary.textContent=getAssets().length+' assets · '+plan.files.size+' files · '+pretty(plan.bytes)+(extras.length?' · '+extras.join(' · '):'');
    zip.disabled=busy||!plan.files.size||tooBig;json.disabled=paths.disabled=busy||!plan.files.size;cancel.hidden=!busy;
  }
  async function load(){
    if(index)return;
    if(!loading)loading=fetch('/download-index.json').then(r=>{if(!r.ok)throw Error('Index unavailable');return r.json() as Promise<Index>;}).then(data=>{if(data.version!==1||!Array.isArray(data.assets)||!Array.isArray(data.categories))throw Error('Invalid file index');return data;}).catch(e=>{loading=undefined;throw e;});
    const data=await loading;
    if(index)return;
    index=data;
    for(const cat of data.categories){
      const label=document.createElement('label'),input=document.createElement('input'),name=document.createElement('span'),count=document.createElement('small');
      input.type='checkbox';input.value=cat.id;name.textContent=cat.name;count.textContent=String(data.assets.filter(a=>a.category===cat.id).length);
      label.append(input,name,count);picks.append(label);
    }
  }
  async function open(mode:string){
    scope.value=mode;progress.hidden=true;summary.textContent='Loading file index…';
    if(!dialog.open)dialog.showModal();refresh();
    try{await load();refresh();}catch{summary.textContent='File index unavailable. Reopen this panel to retry.';}
  }
  el('zip-visible')?.addEventListener('click',()=>void open('results'));
  el('open-selected')?.addEventListener('click',()=>void open('selected'));
  for(const e of [scope,format,fallback,picks])e.addEventListener('change',refresh);
  el('pick-all')?.addEventListener('click',()=>{for(const e of picks.querySelectorAll<HTMLInputElement>('input'))e.checked=true;refresh();});
  el('pick-none')?.addEventListener('click',()=>{for(const e of picks.querySelectorAll<HTMLInputElement>('input'))e.checked=false;refresh();});
  el('close-download')?.addEventListener('click',()=>{if(controller){controller.abort();return;}dialog.close();});
  dialog.addEventListener('cancel',e=>{if(controller){e.preventDefault();controller.abort();}});
  cancel.addEventListener('click',()=>controller?.abort());
  paths.addEventListener('click',async()=>{try{await copy([...getPlan().files.keys()].join('\n'));notify('Relative paths copied');}catch{notify('Clipboard unavailable — export JSON instead.');}});
  json.addEventListener('click',()=>{
    const plan=getPlan();
    const payload={version:1,format:format.value,missing:plan.missing,substituted:plan.substituted,files:plan.entries.map(({asset,paths,fallback})=>({...asset,selected:paths.map(path=>({path,url:remote(path),bytes:asset.sizes[path]})),fallback}))};
    saveBlob(new Blob([JSON.stringify(payload,null,2)+'\n'],{type:'application/json'}),'cocimage-selection.json');notify('JSON export started');
  });
  zip.addEventListener('click',async()=>{
    if(controller||zip.disabled)return;
    const plan=getPlan();const entries=[...plan.files.keys()];
    if(!entries.length||entries.length>MAX_FILES||plan.bytes>MAX_BYTES)return;
    const request=new AbortController();controller=request;refresh();progress.hidden=false;meter.max=entries.length;meter.value=0;status.textContent='Preparing '+entries.length+' files…';
    const files:Record<string,Uint8Array>=Object.create(null);let cursor=0,done=0,actualBytes=0;
    async function job(){
      while(cursor<entries.length&&!request.signal.aborted){
        const path=entries[cursor++];
        const response=await fetchFile(remote(path),request.signal);
        const data=new Uint8Array(await response.arrayBuffer());
        actualBytes+=data.byteLength;if(actualBytes>MAX_BYTES)throw Error('Actual download exceeded 64 MB. Narrow the selection.');
        if(data.byteLength!==plan.files.get(path))throw Error('File changed since the site was built: '+path);
        files[path]=data;done++;meter!.value=done;status!.textContent=done+' / '+entries.length+' files · '+pretty(actualBytes);
      }
    }
    try{
      const jobs=Array.from({length:Math.min(4,entries.length)},()=>job().catch(e=>{request.abort();throw e;}));
      const results=await Promise.allSettled(jobs);
      const error=results.find(r=>r.status==='rejected'&&!(r.reason instanceof DOMException&&r.reason.name==='AbortError'));
      if(error?.status==='rejected')throw error.reason;
      if(request.signal.aborted)throw new DOMException('Canceled','AbortError');
      if(done!==entries.length)throw Error('Some files unavailable; no partial ZIP created.');
      status.textContent='Packaging archive…';
      const {zipSync}=await import('fflate');
      await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
      if(request.signal.aborted)throw new DOMException('Canceled','AbortError');
      const zipped=zipSync(files,{level:0});const buffer=new Uint8Array(zipped.length);buffer.set(zipped);
      saveBlob(new Blob([buffer],{type:'application/zip'}),'cocimage-'+format.value+'.zip');status.textContent='ZIP download started · '+done+' files';notify('ZIP download started');
    }catch(error){status.textContent=error instanceof DOMException&&error.name==='AbortError'?'Canceled. No archive created.':(error instanceof Error?error.message:'Download failed')+'. No partial archive created.';}
    finally{controller=undefined;refresh();}
  });
}
