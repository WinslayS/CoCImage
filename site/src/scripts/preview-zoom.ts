// Shared by standalone asset pages and HTML imported into the catalog dialog.
const MIN=1,MAX=8,STEP=1.5;
type Point={x:number;y:number};
type Controller={reset:()=>void;destroy:()=>void};
const controllers=new WeakMap<HTMLElement,Controller>();
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
const midpoint=(a:Point,b:Point)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
function setup(detail:HTMLElement){
  if(controllers.has(detail))return;
  const stage=detail.querySelector<HTMLElement>('[data-zoom-stage]');
  const img=detail.querySelector<HTMLImageElement>('[data-detail-image]');
  const toolbar=detail.querySelector<HTMLElement>('[data-zoom-toolbar]');
  const minus=detail.querySelector<HTMLButtonElement>('[data-zoom-out]');
  const plus=detail.querySelector<HTMLButtonElement>('[data-zoom-in]');
  const resetButton=detail.querySelector<HTMLButtonElement>('[data-zoom-reset]');
  const value=detail.querySelector<HTMLElement>('[data-zoom-value]');
  const hint=detail.querySelector<HTMLElement>('[data-zoom-hint]');
  if(!stage||!img||!toolbar||!minus||!plus||!resetButton||!value||!hint)return;
  const abort=new AbortController(),signal=abort.signal;
  const pointers=new Map<number,Point>();
  let zoom=MIN,x=0,y=0;
  const ready=()=>img.complete&&img.naturalWidth>0&&img.currentSrc===img.src;
  function paint(){
    const available=ready();
    const limitX=Math.max(0,(img.offsetWidth*zoom-stage.clientWidth)/2);
    const limitY=Math.max(0,(img.offsetHeight*zoom-stage.clientHeight)/2);
    x=clamp(x,-limitX,limitX);y=clamp(y,-limitY,limitY);
    img.style.transform='translate('+x+'px,'+y+'px) scale('+zoom+')';
    stage.dataset.zoomLevel=String(zoom);
    stage.dataset.zoomReady=String(available);
    stage.dataset.zoomed=String(zoom>MIN);
    stage.dataset.dragging=String(pointers.size>0);
    minus.disabled=!available||zoom<=MIN;
    plus.disabled=!available||zoom>=MAX;
    resetButton.disabled=!available||zoom<=MIN;
    value.textContent=zoom<=MIN?'Fit':Math.round(zoom*100)+'%';
    hint.textContent=zoom>MIN?'Drag to move':matchMedia('(pointer:coarse)').matches?'Tap + to zoom':'Double-click or + to zoom';
  }
  function stopPointers(){
    for(const id of pointers.keys())if(stage.hasPointerCapture(id))stage.releasePointerCapture(id);
    pointers.clear();
  }
  function reset(){
    stopPointers();zoom=MIN;x=0;y=0;paint();
  }
  function setZoom(next:number,anchor?:Point){
    if(!ready())return;
    const target=clamp(next,MIN,MAX);
    if(target===MIN){reset();return;}
    const r=stage.getBoundingClientRect();
    const ax=anchor?anchor.x-r.left-r.width/2:0;
    const ay=anchor?anchor.y-r.top-r.height/2:0;
    const factor=target/zoom;
    x=ax-(ax-x)*factor;y=ay-(ay-y)*factor;zoom=target;paint();
  }
  plus.addEventListener('click',()=>setZoom(zoom*STEP),{signal});
  minus.addEventListener('click',()=>setZoom(zoom/STEP),{signal});
  resetButton.addEventListener('click',reset,{signal});
  stage.addEventListener('wheel',e=>{
    if(e.ctrlKey||e.metaKey||!ready()||!e.deltaY||Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
    if((e.deltaY<0&&zoom>=MAX)||(e.deltaY>0&&zoom<=MIN))return;
    e.preventDefault();
    setZoom(zoom*(e.deltaY<0?1.2:1/1.2),{x:e.clientX,y:e.clientY});
  },{passive:false,signal});
  stage.addEventListener('dblclick',e=>{
    if(e.button!==0||!ready())return;
    if(zoom>MIN)reset();else setZoom(2,{x:e.clientX,y:e.clientY});
  },{signal});
  stage.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey||!ready())return;
    if(e.key==='+'||e.key==='=')setZoom(zoom*STEP);
    else if(e.key==='-')setZoom(zoom/STEP);
    else if(e.key==='0'||e.key==='Home')reset();
    else if(zoom>MIN&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
      if(e.key==='ArrowLeft')x+=40;if(e.key==='ArrowRight')x-=40;
      if(e.key==='ArrowUp')y+=40;if(e.key==='ArrowDown')y-=40;paint();
    }else return;
    e.preventDefault();
  },{signal});
  stage.addEventListener('pointerdown',e=>{
    // At fit, touch remains normal page scrolling. After zooming, one finger
    // pans and two fingers pinch inside the preview.
    if(!ready()||zoom<=MIN||e.button!==0||pointers.size>=2)return;
    e.preventDefault();
    if(e.pointerType==='mouse')stage.focus({preventScroll:true});
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    stage.setPointerCapture(e.pointerId);paint();
  },{signal});
  stage.addEventListener('pointermove',e=>{
    const before=pointers.get(e.pointerId);if(!before)return;
    const other=[...pointers.entries()].find(([id])=>id!==e.pointerId)?.[1];
    const current={x:e.clientX,y:e.clientY};pointers.set(e.pointerId,current);
    if(other){
      const d=distance(before,other),next=distance(current,other);
      const from=midpoint(before,other),to=midpoint(current,other);
      if(d>0){
        setZoom(zoom*next/d,from);
        if(zoom>MIN){x+=to.x-from.x;y+=to.y-from.y;paint();}
      }
    }else{x+=current.x-before.x;y+=current.y-before.y;paint();}
  },{signal});
  const end=(e:PointerEvent)=>{if(pointers.delete(e.pointerId))paint();};
  stage.addEventListener('pointerup',end,{signal});
  stage.addEventListener('pointercancel',end,{signal});
  stage.addEventListener('lostpointercapture',end,{signal});
  img.addEventListener('load',reset,{signal});
  img.addEventListener('error',reset,{signal});
  const observer=typeof ResizeObserver==='undefined'?undefined:new ResizeObserver(paint);
  observer?.observe(stage);
  observer?.observe(img);
  stage.tabIndex=0;
  stage.setAttribute('role','region');
  stage.setAttribute('aria-label','Image preview. Use plus or minus to zoom, zero to fit, and arrow keys to pan.');
  toolbar.hidden=false;paint();
  controllers.set(detail,{reset,destroy:()=>{abort.abort();stopPointers();observer?.disconnect();controllers.delete(detail);}});
}
export function initPreviewZoom(root:ParentNode){root.querySelectorAll<HTMLElement>('[data-asset-detail]').forEach(setup);}
export function resetPreviewZoom(detail:HTMLElement){controllers.get(detail)?.reset();}
export function destroyPreviewZoom(root:ParentNode){root.querySelectorAll<HTMLElement>('[data-asset-detail]').forEach(detail=>controllers.get(detail)?.destroy());}
