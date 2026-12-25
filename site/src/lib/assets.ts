import { readFileSync, statSync } from 'node:fs';
import { resolve, relative, isAbsolute } from 'node:path';

export interface Asset {
  id: string; slug: string; category: string; name_en: string; kind: string;
  level: number | null; original: string; web: string; variants: Record<string,string>;
  dimensions: [number,number]; bytes: number; sha256: string; source: string;
}
// npm --prefix site runs Astro with site/ as its working directory.
const root = resolve(process.cwd(), '..');
const manifest = JSON.parse(readFileSync(resolve(root,'manifest.json'),'utf8')) as {asset_count:number;files:Asset[];source_repository:string;failed_count:number};
export const REPO = 'https://github.com/WinslayS/CoCImage';
export const RAW = 'https://raw.githubusercontent.com/WinslayS/CoCImage/main/';
export const ARCHIVE = 'https://github.com/WinslayS/CoCImage/archive/refs/heads/main.zip';
export const groups = [
  {name:'Home Village', ids:['troops','heroes','equipment','spells','pets','town_halls','guardians','helpers']},
  {name:'Other villages', ids:['builder_base','builder_halls','clan_capital','capital_halls']},
  {name:'Game interface', ids:['leagues','resources','magic_items','magic_snacks','chests','battle_ui','clan_labels','player_labels']}
];
export const names: Record<string,string> = {
  troops:'Troops & siege', heroes:'Heroes', equipment:'Equipment', spells:'Spells', pets:'Pets',
  town_halls:'Town Halls', guardians:'Guardians', helpers:'Helpers', builder_base:'Builder Base',
  builder_halls:'Builder Halls', clan_capital:'Clan Capital', capital_halls:'Capital Halls',
  leagues:'Leagues', resources:'Resources', magic_items:'Magic items', magic_snacks:'Magic snacks',
  chests:'Chests', battle_ui:'Battle UI', clan_labels:'Clan labels', player_labels:'Player labels'
};
export const label = (id:string) => names[id] || id.replaceAll('_',' ');
export const categoryPath = (category:string) => '/category/'+category.replaceAll('_','-')+'/';
export const assetPath = (asset:Asset) => '/asset/'+asset.id.split('/').map(s=>s.replaceAll('_','-')).join('/')+'/';
export const remote = (path:string) => RAW+path.split('/').map(encodeURIComponent).join('/');
const sizes = new Map<string,number>();
function fileBytes(path:string) {
  if (!sizes.has(path)) {
    const full = resolve(root,path);
    const rel = relative(root,full);
    if (isAbsolute(rel) || rel.startsWith('..') || !/^(originals|web)\//.test(rel.replaceAll('\\','/'))) throw Error('Invalid asset path: '+path);
    sizes.set(path,statSync(full).size);
  }
  return sizes.get(path)!;
}
export function formatBytes(n:number) {
  return n<1024 ? n+' B' : n<1024*1024 ? (n/1024).toFixed(1)+' KB' : (n/1024/1024).toFixed(1)+' MB';
}
export const assets = manifest.files.slice().sort((a,b)=>a.name_en.localeCompare(b.name_en,'en',{numeric:true}) || a.id.localeCompare(b.id));
if (manifest.asset_count!==assets.length || new Set(assets.map(a=>a.id)).size!==assets.length || new Set(assets.map(assetPath)).size!==assets.length) throw Error('Invalid asset manifest');
export const categories = groups.flatMap(g=>g.ids).filter(id=>assets.some(a=>a.category===id));
export const counts = Object.fromEntries(categories.map(id=>[id,assets.filter(a=>a.category===id).length]));
export const fileCount = new Set(assets.flatMap(a=>[a.original,a.web,...Object.values(a.variants)])).size;
export function preview(a:Asset){return a.variants['128'] || a.variants['64'] || a.web;}
export function kind(a:Asset){return a.kind==='image' ? 'Image' : a.kind.replaceAll('_',' ').replace(/^./, c=>c.toUpperCase());}
export function assetTitle(a:Asset){return a.name_en + (a.kind==='icon'||a.kind==='portrait' ? ' · '+kind(a) : '');}
export function options(a:Asset) {
  return [{label:'WebP · default',path:a.web,bytes:fileBytes(a.web)},...Object.entries(a.variants).sort(([a],[b])=>Number(a)-Number(b)).map(([size,path])=>({label:size+' px · WebP',path,bytes:fileBytes(path)})),{label:'Original · '+a.original.split('.').pop()!.toUpperCase(),path:a.original,bytes:fileBytes(a.original)}];
}
export const totalPaths = ['/', '/docs/', ...categories.map(categoryPath), ...assets.map(assetPath)];
