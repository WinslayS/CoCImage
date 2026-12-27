import {initAssetReturn} from './catalog-return';
import {initPreviewZoom,resetPreviewZoom} from './preview-zoom';
let toastTimer:ReturnType<typeof setTimeout>;
export function notify(message:string){
  const toast=document.querySelector<HTMLElement>('.toast');
  if(!toast)return;
  toast.textContent=message;toast.hidden=false;
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>{toast.hidden=true;},4500);
}
export function saveBlob(blob:Blob,filename:string){
  const url=URL.createObjectURL(blob);const a=document.createElement('a');
  a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
export async function fetchFile(url:string,signal?:AbortSignal){
  const response=await fetch(url,{signal,credentials:'omit'});
  if(!response.ok)throw Error('HTTP '+response.status);
  return response;
}
export async function copy(value:string){
  if(navigator.clipboard&&window.isSecureContext){await navigator.clipboard.writeText(value);return;}
  const input=document.createElement('textarea');input.value=value;input.style.position='fixed';input.style.opacity='0';document.body.append(input);input.select();const ok=document.execCommand('copy');input.remove();if(!ok)throw Error('Clipboard unavailable');
}
function detailDimensions(img:HTMLImageElement){
  const label=img.closest('[data-asset-detail]')?.querySelector<HTMLElement>('[data-pixel-size]');
  if(label&&img.naturalWidth)label.textContent=img.naturalWidth+' × '+img.naturalHeight+' px';
}
document.addEventListener('load',event=>{
  if(event.target instanceof HTMLImageElement&&event.target.matches('[data-detail-image]'))detailDimensions(event.target);
},true);
document.querySelectorAll<HTMLImageElement>('[data-detail-image]').forEach(detailDimensions);
initPreviewZoom(document);
initAssetReturn();
document.addEventListener('click',async event=>{
  const target=event.target instanceof Element?event.target:null;
  if(!target)return;
  const theme=target.closest<HTMLButtonElement>('.theme-toggle');
  if(theme){const next=document.documentElement.dataset.theme==='dark'?'light':'dark';document.documentElement.dataset.theme=next;document.querySelector('meta[name="theme-color"]')?.setAttribute('content',next==='light'?'#f4f6f2':'#151917');try{localStorage.setItem('cocimage-theme',next);}catch{}return;}
  const variant=target.closest<HTMLButtonElement>('[data-variant]');
  if(variant){
    const detail=variant.closest<HTMLElement>('[data-asset-detail]');const url=variant.dataset.variant;const filename=variant.dataset.filename;
    if(!detail||!url||!filename)return;
    detail.querySelectorAll<HTMLButtonElement>('[data-variant]').forEach(b=>{b.classList.toggle('active',b===variant);b.setAttribute('aria-pressed',String(b===variant));});
    const img=detail.querySelector<HTMLImageElement>('[data-detail-image]');const px=detail.querySelector<HTMLElement>('[data-pixel-size]');if(px)px.textContent='Loading preview…';if(img){img.src=url;resetPreviewZoom(detail);if(img.complete)detailDimensions(img);}
    const download=detail.querySelector<HTMLAnchorElement>('[data-current-download]');if(download){download.href=url;download.dataset.download=filename;}
    const copyButton=detail.querySelector<HTMLButtonElement>('[data-current-copy]');if(copyButton)copyButton.dataset.copy=url;
    const field=detail.querySelector<HTMLInputElement>('[data-current-url]');if(field)field.value=url;
    return;
  }
  const bg=target.closest<HTMLButtonElement>('[data-background]');
  if(bg){
    const detail=bg.closest('[data-asset-detail]');const art=detail?.querySelector<HTMLElement>('[data-preview-background]');
    if(art)art.dataset.previewBackground=bg.dataset.background;
    detail?.querySelectorAll<HTMLButtonElement>('[data-background]').forEach(b=>{b.classList.toggle('active',b===bg);b.setAttribute('aria-pressed',String(b===bg));});return;
  }
  const copyButton=target.closest<HTMLButtonElement>('[data-copy]');
  if(copyButton?.dataset.copy){try{await copy(copyButton.dataset.copy);notify(copyButton.dataset.copyKind==='id'?'Asset ID copied to clipboard':'URL copied to clipboard');}catch{notify('Clipboard unavailable. Select the text manually.');}return;}
  const download=target.closest<HTMLAnchorElement>('[data-download]');
  if(download?.dataset.download&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){
    event.preventDefault();
    if(download.dataset.busy)return;
    download.dataset.busy='1';download.setAttribute('aria-busy','true');
    const url=download.href,filename=download.dataset.download;
    try{const response=await fetchFile(url);saveBlob(await response.blob(),filename);notify('Download started');}
    catch{notify('Opening the original file directly from GitHub.');location.assign(url);}
    finally{delete download.dataset.busy;download.removeAttribute('aria-busy');}
  }
});
document.addEventListener('error',event=>{
  if(event.target instanceof HTMLImageElement&&event.target.matches('[data-detail-image]')){
    const label=event.target.closest('[data-asset-detail]')?.querySelector<HTMLElement>('[data-pixel-size]');
    if(label)label.textContent='Preview unavailable · direct download still available';
  }
},true);
