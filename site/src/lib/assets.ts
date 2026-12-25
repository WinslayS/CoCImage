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
export function fileBytes(path:string) {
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
const troopOrder = {
  regular:'barbarian archer giant goblin wall_breaker balloon wizard healer dragon pekka baby_dragon miner electro_dragon yeti dragon_rider electro_titan root_rider thrower meteor_golem',
  dark:'minion hog_rider valkyrie golem witch lava_hound bowler ice_golem headhunter apprentice_warden druid furnace ruin_witch',
  super:'super_barbarian super_archer super_giant sneaky_goblin super_wall_breaker rocket_balloon super_wizard super_dragon inferno_dragon super_minion super_valkyrie super_witch ice_hound super_bowler super_miner super_hog_rider super_yeti',
  siege:'wall_wrecker battle_blimp stone_slammer siege_barracks log_launcher flame_flinger battle_drill troop_launcher sky_wagon',
  squads:'barch_squad giant_wizard_squad wall_breaker_squad minion_squad balloon_squad golem_witch_squad hog_rider_squad miner_squad healer_squad pekka_titan_squad dragons_squad baby_dragon_squad'
};
const troopGroups:Record<string,string[]> = Object.fromEntries(Object.entries(troopOrder).map(([k,v])=>[k,v.split(' ')]));
export const troopGroupNames:Record<string,string> = {regular:'Regular troops',dark:'Dark troops',super:'Super troops',siege:'Siege machines',squads:'Squads',other:'Other troops'};
export function troopGroup(a:Asset) {
  if(a.category!=='troops')return '';
  const slug=a.slug.replace(/_(icon|portrait)$/,'');
  return Object.keys(troopGroups).find(g=>troopGroups[g].includes(slug))||'other';
}
const categoryOrder=groups.flatMap(g=>g.ids);
const leagueOrder=['skeleton','barbarian','archer','wizard','valkyrie','witch','golem','pekka','titan','dragon','electro','legend'];
export function compareAssets(a:Asset,b:Asset){
  const c=categoryOrder.indexOf(a.category)-categoryOrder.indexOf(b.category);
  if(c)return c;
  if(a.category==='troops'){
    const ga=troopGroup(a),gb=troopGroup(b);
    const order=Object.keys(troopGroupNames);
    const diff=order.indexOf(ga)-order.indexOf(gb);
    if(diff)return diff;
    if(ga!=='other'){
      const index=(x:Asset)=>troopGroups[ga].indexOf(x.slug.replace(/_(icon|portrait)$/,''));
      const diff=index(a)-index(b);if(diff)return diff;
    }
  }
  if(a.level!==null&&b.level!==null&&a.level!==b.level)return a.level-b.level;
  if(a.category==='leagues'){
    const family=(x:Asset)=>x.id.split('/').slice(0,-1).join('/');
    const diff=family(a).localeCompare(family(b));if(diff)return diff;
    if(family(a).endsWith('league-tier')){
      const index=(x:Asset)=>{const i=leagueOrder.indexOf(x.slug.split('_')[0]);return i<0?99:i;};
      const d=index(a)-index(b);if(d)return d;
    }
  }
  return a.name_en.localeCompare(b.name_en,'en',{numeric:true})||a.id.localeCompare(b.id);
}
export const assets=manifest.files.slice().sort(compareAssets);
if(assets.some(a=>!categoryOrder.includes(a.category)))throw Error('Unknown asset category');
if (manifest.asset_count!==assets.length || new Set(assets.map(a=>a.id)).size!==assets.length || new Set(assets.map(assetPath)).size!==assets.length) throw Error('Invalid asset manifest');
export const categories = groups.flatMap(g=>g.ids).filter(id=>assets.some(a=>a.category===id));
export const counts = Object.fromEntries(categories.map(id=>[id,assets.filter(a=>a.category===id).length]));
export const fileCount = new Set(assets.flatMap(a=>[a.original,a.web,...Object.values(a.variants)])).size;
export function preview(a:Asset){return a.variants['128'] || a.variants['64'] || a.web;}
export function previewSet(a:Asset){return ['128','256'].filter(s=>a.variants[s]).map(s=>remote(a.variants[s])+' '+(Number(s)/128)+'x').join(',')||undefined;}
export function displayGroup(a:Asset){return a.category==='troops'?troopGroupNames[troopGroup(a)]:label(a.category);}
export function kind(a:Asset){return a.kind==='image' ? 'Image' : a.kind.replaceAll('_',' ').replace(/^./, c=>c.toUpperCase());}
export function assetTitle(a:Asset){return a.name_en + (a.kind==='icon'||a.kind==='portrait' ? ' · '+kind(a) : '');}
export function options(a:Asset) {
  return [{label:'WebP · default',path:a.web,bytes:fileBytes(a.web)},...Object.entries(a.variants).sort(([a],[b])=>Number(a)-Number(b)).map(([size,path])=>({label:size+' px · WebP',path,bytes:fileBytes(path)})),{label:'Original · '+a.original.split('.').pop()!.toUpperCase(),path:a.original,bytes:fileBytes(a.original)}];
}
export const totalPaths = ['/', '/docs/', ...categories.map(categoryPath), ...assets.map(assetPath)];
