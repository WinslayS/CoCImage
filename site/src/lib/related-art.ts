type Artwork={id:string;category:string;name_en:string;kind:string};
const artKind=(kind:string)=>kind==='icon'||kind==='troop_icon'?'icon':kind==='portrait'?'portrait':null;
export function artworkKind(kind:string){return artKind(kind)==='icon'?'Icon':'Portrait';}
export function relatedArtwork<T extends Artwork>(asset:T,all:readonly T[]):T[]{
  if(!artKind(asset.kind))return [];
  // Compare exact entity identifiers AND village/category, never just display
  // names: Builder and Capital units can share names with Home Village troops.
  const key=(a:T)=>a.id.replace(/_(icon|portrait)$/,'');
  return all.filter(a=>a.category===asset.category&&key(a)===key(asset)&&artKind(a.kind)&&artKind(a.kind)!==artKind(asset.kind));
}

export function artworkChoices<T extends Artwork>(asset:T,related:readonly T[]):T[]{
  return [asset,...related].sort((a,b)=>Number(artKind(a.kind)==='portrait')-Number(artKind(b.kind)==='portrait')||a.id.localeCompare(b.id));
}
