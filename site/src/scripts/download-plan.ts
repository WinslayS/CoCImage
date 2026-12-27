import {uniqueFilePaths} from '../lib/file-choices.ts';
export interface DownloadAsset {
  id:string;name:string;category:string;kind:string;group:string;dimensions:[number,number];defaultPixels:number;sha256:string;
  original:string;web:string;full_web:string;trim?:{path:string;dimensions:[number,number]};variants:Record<string,string>;sizes:Record<string,number>;hashes?:Record<string,string>;
}
export type DownloadFormat='default'|'full'|'original'|'all'|'64'|'128'|'256'|'512'|'1024';
export function planDownloads(assets:DownloadAsset[],format:DownloadFormat){
  const files=new Map<string,number>();
  const entries:{asset:DownloadAsset;paths:string[];fallback:boolean}[]=[];
  let missing=0,substituted=0;
  for(const asset of assets){
    let paths:string[]=[];let usedFallback=false;
    if(format==='all')paths=uniqueFilePaths(asset,asset.hashes);
    else if(format==='original')paths=[asset.original];
    else if(format==='default')paths=[asset.web];
    else if(format==='full')paths=[asset.full_web];
    else if(asset.variants[format])paths=[asset.variants[format]];
    else {
      const requested=Number(format);
      const smaller=Object.keys(asset.variants).map(Number).filter(n=>Number.isFinite(n)&&n<requested).sort((a,b)=>b-a)[0];
      // Default WebP may be identical to a generated variant. Use its actual
      // longest edge, not the original's dimensions.
      const native=asset.defaultPixels;
      const nativeMax=Math.max(...(asset.trim?.dimensions||asset.dimensions));
      if(nativeMax<=requested&&nativeMax>Math.max(smaller||0,native))paths=[asset.trim?.path||asset.full_web];
      else if(native<=requested&&(!smaller||native>smaller))paths=[asset.web];
      else if(smaller)paths=[asset.variants[String(smaller)]];
      else {
        const smallest=Object.keys(asset.variants).map(Number).filter(Number.isFinite).sort((a,b)=>a-b)[0];
        paths=[smallest?asset.variants[String(smallest)]:asset.web];
      }
      usedFallback=true;substituted++;
    }
    paths=[...new Set(paths)];
    for(const path of paths){
      if(!/^(originals|web)\/[a-z0-9_./-]+\.(png|webp)$/i.test(path)||path.split('/').some(s=>s==='..'||s==='.')||!Number.isFinite(asset.sizes[path])||asset.sizes[path]<=0)throw Error('Invalid indexed file: '+path);
      files.set(path,asset.sizes[path]);
    }
    if(paths.length)entries.push({asset,paths,fallback:usedFallback});
  }
  return {files,entries,missing,substituted,bytes:[...files.values()].reduce((a,b)=>a+b,0)};
}
