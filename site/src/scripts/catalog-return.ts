type Snapshot={url:string;y:number;rendered:number};
type Origin={asset:string;snapshot:Snapshot};
const ORIGIN='cocimage-catalog-origin',RETURN='cocimage-catalog-return';
const validCatalog=(url:string)=>/^\/(?:category\/[a-z0-9-]+\/)?(?:\?[^#]*)?$/.test(url);
const validAsset=(url:string)=>/^\/asset\/[a-z0-9/-]+\/$/.test(url);
function validSnapshot(s:any):s is Snapshot{return !!s&&typeof s.url==='string'&&validCatalog(s.url)&&Number.isFinite(s.y)&&s.y>=0&&Number.isInteger(s.rendered)&&s.rendered>=0;}
function read(key:string){try{return JSON.parse(sessionStorage.getItem(key)||'null');}catch{return null;}}
function write(key:string,value:unknown){try{sessionStorage.setItem(key,JSON.stringify(value));}catch{}}
export function rememberOrigin(asset:string,snapshot:Snapshot){
  if(validAsset(asset)&&validSnapshot(snapshot))write(ORIGIN,{asset,snapshot});
}
export function takeReturn(url:string):Snapshot|undefined{
  const s=read(RETURN);
  if(validSnapshot(s)&&s.url===url){try{sessionStorage.removeItem(RETURN);}catch{}return s;}
  const nav=performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming|undefined;
  const state=history.state?.cocimageCatalog;
  if(nav?.type==='back_forward'&&validSnapshot(state)&&state.url===url)return state;
}
export function initAssetReturn(){
  const back=document.querySelector<HTMLAnchorElement>('.standalone>.back-link');
  if(!back)return;
  const origin=read(ORIGIN) as Origin|null;
  if(!origin||origin.asset!==location.pathname||!validSnapshot(origin.snapshot))return;
  back.href=origin.snapshot.url;
  back.addEventListener('click',e=>{
    if(e.button===0&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey)write(RETURN,origin.snapshot);
  });
  document.querySelectorAll<HTMLAnchorElement>('[data-related-artwork]').forEach(link=>link.addEventListener('click',e=>{
    if(e.button===0&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey)rememberOrigin(new URL(link.href).pathname,origin.snapshot);
  }));
}
