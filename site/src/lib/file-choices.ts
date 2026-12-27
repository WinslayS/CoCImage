// Keep every published URL, but expose only one choice per byte-identical
// file within an asset. Different asset IDs retain their own paths.
export interface FileChoices {
  original:string;web:string;full_web:string;
  trim?:{path:string};variants:Record<string,string>;
}
export function orderedFilePaths(a:FileChoices):string[]{
  return [a.original,a.full_web,...(a.trim?[a.trim.path]:[]),
    ...Object.entries(a.variants).sort(([x],[y])=>Number(y)-Number(x)).map(([,p])=>p),a.web];
}
export function uniqueFilePaths(a:FileChoices,hashes:Record<string,string>={}):string[]{
  const seen=new Set<string>();
  return orderedFilePaths(a).filter(p=>{
    // Old clients/indices without hashes may only deduplicate identical paths.
    const key=hashes[p]?'sha256:'+hashes[p]:'path:'+p;
    if(seen.has(key))return false;
    seen.add(key);return true;
  });
}
