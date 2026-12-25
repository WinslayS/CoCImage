export interface DownloadAsset {
  id:string;name:string;category:string;kind:string;group:string;dimensions:[number,number];sha256:string;source:string;
  original:string;web:string;variants:Record<string,string>;sizes:Record<string,number>;
}
export type DownloadFormat='default'|'original'|'all'|'64'|'128'|'256'|'512';
export function planDownloads(assets:DownloadAsset[],format:DownloadFormat,fallback:boolean){
  const files=new Map<string,number>();
  const entries:{asset:DownloadAsset;paths:string[];fallback:boolean}[]=[];
  let missing=0,substituted=0;
  for(const asset of assets){
    let paths:string[]=[];let usedFallback=false;
    if(format==='all')paths=[asset.original,asset.web,...Object.values(asset.variants)];
    else if(format==='original')paths=[asset.original];
    else if(format==='default')paths=[asset.web];
    else if(asset.variants[format])paths=[asset.variants[format]];
    else if(fallback){paths=[asset.web];usedFallback=true;substituted++;}
    else missing++;
    paths=[...new Set(paths)];
    for(const path of paths){
      if(!/^(originals|web)\/[a-z0-9_./-]+\.(png|webp)$/i.test(path)||path.split('/').some(s=>s==='..'||s==='.')||!Number.isFinite(asset.sizes[path])||asset.sizes[path]<=0)throw Error('Invalid indexed file: '+path);
      files.set(path,asset.sizes[path]);
    }
    if(paths.length)entries.push({asset,paths,fallback:usedFallback});
  }
  return {files,entries,missing,substituted,bytes:[...files.values()].reduce((a,b)=>a+b,0)};
}
