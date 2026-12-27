import { createHash } from 'node:crypto';
import { orderedFilePaths, uniqueFilePaths } from './file-choices';
import { readFileSync, statSync } from 'node:fs';
import { resolve, relative, isAbsolute } from 'node:path';

export interface ImageMeasurement {
  dimensions:[number,number];content_bbox:[number,number,number,number];
  content_dimensions:[number,number];content_bbox_fraction:number;has_transparency:boolean;
}
export interface ImageQuality {
  source_format:'png'|'webp';source:ImageMeasurement;sized_source:ImageMeasurement;
  sized_source_kind:'original'|'trimmed';resolution_band:'under_128'|'128_to_255'|'256_to_511'|'512_to_1023'|'1024_plus';
  max_variant_px:number;variant_dimensions:Record<string,[number,number]>;
  reviewed_replacement:boolean;source_sha256:string;
}
export interface Asset {
  id: string; slug: string; category: string; name_en: string; kind: string;
  level: number | null; original: string; web: string; full_web: string; variants: Record<string,string>;
  dimensions: [number,number]; bytes: number; sha256: string; source: string; quality:ImageQuality;
  artwork_scope?: 'shared_model'|'single_unit'; shared_artwork_id?:string;
  trim?: {path:string;dimensions:[number,number];bounds:[number,number,number,number];reason:string;source_sha256:string};
}
// npm --prefix site runs Astro with site/ as its working directory.
const root = resolve(process.cwd(), '..');
const manifest = JSON.parse(readFileSync(resolve(root,'manifest.json'),'utf8')) as {asset_count:number;files:Asset[];source_repository:string;failed_count:number};
export const REPO = 'https://github.com/WinslayS/CoCImage';
export const RAW = 'https://raw.githubusercontent.com/WinslayS/CoCImage/main/';
export const ARCHIVE = 'https://github.com/WinslayS/CoCImage/archive/refs/heads/main.zip';
export const groups = [
  {id:'home_village',name:'Home Village', ids:['troops','heroes','equipment','spells','pets','town_halls','guardians','helpers','home_leagues']},
  {id:'builder_village',name:'Builder Base', ids:['builder_base','builder_halls','builder_leagues']},
  {id:'capital_village',name:'Clan Capital', ids:['clan_capital','capital_halls','capital_leagues']},
  {id:'other',name:'Other', ids:['cwl_leagues','resources','magic_items','magic_snacks','chests','battle_ui','clan_labels','player_labels']}
];
export const names: Record<string,string> = {
  home_village:'Home Village',builder_village:'Builder Base',capital_village:'Clan Capital',other:'Other',home_leagues:'Ranked leagues',builder_leagues:'Builder leagues',capital_leagues:'Capital leagues',cwl_leagues:'Clan War Leagues',troops:'Army', heroes:'Heroes', equipment:'Equipment', spells:'Spells', pets:'Pets',
  town_halls:'Town Halls', guardians:'Guardians', helpers:'Helpers', builder_base:'Builder army',
  builder_halls:'Builder Halls', clan_capital:'Capital army', capital_halls:'Capital Halls',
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
export function collection(a:Asset){
  if(a.category!=='leagues')return a.category;
  return ({'league-tier':'home_leagues','builder-base':'builder_leagues','capital-leagues':'capital_leagues','cwl':'cwl_leagues'} as Record<string,string>)[a.id.split('/')[1]]||'leagues';
}
const categoryOrder=groups.flatMap(g=>g.ids);
export function inView(a:Asset,view:string){
  return !view||a.category===view||collection(a)===view||Boolean(groups.find(g=>g.id===view)?.ids.includes(collection(a)));
}
const spellGroups={dark:['poison','earthquake','haste','skeleton','bat','overgrowth','ice_block','angry'],elixir:['lightning','healing','rage','jump','freeze','clone','invisibility','recall','revive','totem','heroic']};
const equipmentGroups:Record<string,string[]> = {
 'Barbarian King':['barbarian_puppet','rage_vial','earthquake_boots','vampstache','giant_gauntlet','spiky_ball','snake_bracelet','blizzard_axe','stick_horse'],
 'Archer Queen':['archer_puppet','invisibility_vial','giant_arrow','healer_puppet','frozen_arrow','magic_mirror','action_figure','monolith_arrow'],
 'Grand Warden':['eternal_tome','life_gem','rage_gem','healing_tome','fireball','lavaloon_puppet','heroic_torch'],
 'Royal Champion':['royal_gem','seeking_shield','hog_rider_puppet','haste_vial','rocket_spear','electro_boots','frost_flake'],
 'Minion Prince':['henchmen_puppet','dark_orb','metal_pants','noble_iron','dark_crown','meteor_staff','portal_pendant'],
 'Dragon Duke':['electro_fangs','fire_heart','flame_blower','revenge_deck','rocket_backpack','stun_blaster']
};
const uiGroups:Record<string,string> = {
  "icon_hv_attack": "Battle & defense",
  "icon_hv_attacks_no_shield": "Battle & defense",
  "icon_hv_shield": "Battle & defense",
  "icon_hv_shield_arrow": "Battle & defense",
  "icon_hv_sword": "Battle & defense",
  "icon_dc_hitrate": "Battle & defense",
  "icon_bb_empty_star": "Stars & results",
  "icon_bb_star": "Stars & results",
  "icon_hv_empty_star": "Stars & results",
  "icon_hv_attack_star": "Stars & results",
  "icon_dc_cwl": "Clan wars",
  "icon_dc_cwl_no_border": "Clan wars",
  "icon_dc_war": "Clan wars",
  "icon_hv_clan_war": "Clan wars",
  "icon_hv_in": "Clan wars",
  "icon_hv_out": "Clan wars",
  "icon_hv_war_preference_in": "Clan wars",
  "icon_hv_war_preference_out": "Clan wars",
  "icon_hv_league_legend_3": "Leagues & rankings",
  "icon_hv_league_legend_3_border": "Leagues & rankings",
  "icon_hv_league_legend_3_border_no_padding": "Leagues & rankings",
  "icon_hv_league_legend_3_no_padding": "Leagues & rankings",
  "icon_hv_podium": "Leagues & rankings",
  "icon_hv_trophy": "Leagues & rankings",
  "icon_hv_trophy_best": "Leagues & rankings",
  "icon_cc_resource_capital_gold_small": "Capital & raids",
  "icon_cc_resource_capital_trophy": "Capital & raids",
  "icon_cc_sword": "Capital & raids",
  "icon_hv_raid_attack": "Capital & raids",
  "icon_hv_army": "Army & upgrades",
  "icon_hv_clan_castle": "Army & upgrades",
  "icon_hv_pet_paw": "Army & upgrades",
  "icon_hv_spells": "Army & upgrades",
  "icon_hv_supercharge": "Army & upgrades",
  "icon_stat_heart": "Army & upgrades",
  "icon_dc_arrowleft": "Navigation & status",
  "icon_dc_arrowright": "Navigation & status",
  "icon_dc_cross": "Navigation & status",
  "icon_dc_tick": "Navigation & status",
  "icon_hv_start_flag": "Navigation & status",
  "icon_hv_planet": "Navigation & status",
  "icon_hv_clan_games_medal": "Progress & rewards",
  "icon_hv_gold_pass": "Progress & rewards",
  "icon_hv_xp": "Progress & rewards"
};
export function displayGroup(a:Asset):string{
  const c=collection(a),s=a.slug;
  if(c==='troops')return troopGroupNames[troopGroup(a)];
  if(c==='builder_base')return /^(battle_machine|battle_copter)_/.test(s)?'Builder heroes':'Builder troops';
  if(c==='clan_capital')return a.kind==='spell_icon'?'Capital spells':'Capital troops';
  if(c==='spells'){const n=s.replace(/_spell$/,'');return spellGroups.elixir.includes(n)?'Elixir spells':spellGroups.dark.includes(n)?'Dark Elixir spells':'Unclassified spells';}
  if(c==='equipment')return Object.keys(equipmentGroups).find(k=>equipmentGroups[k].includes(s))||'Unclassified equipment';
  if(c==='chests')return s.endsWith('_snack_pack')?'Snack packs':'Treasure chests';
  if(c==='magic_items')return s.startsWith('book_')?'Books':s.startsWith('hammer_')?'Hammers':s.startsWith('rune_')?'Runes':s.endsWith('_potion')?'Potions':'Other magic items';
  if(c==='resources')return /_ore$/.test(s)?'Ores':/_medals$/.test(s)||s==='sparky_stones'?'Medals & currencies':s.startsWith('builder_')?'Builder Base resources':s==='capital_gold'?'Clan Capital resources':'Home Village resources';
  if(c==='battle_ui')return uiGroups[s]||'Unclassified interface';
  return label(c);
}
const sectionOrder=['Regular troops','Dark troops','Super troops','Squads','Siege machines','Other troops','Builder troops','Builder heroes','Capital troops','Capital spells','Elixir spells','Dark Elixir spells','Barbarian King','Archer Queen','Minion Prince','Grand Warden','Royal Champion','Dragon Duke','Treasure chests','Snack packs','Books','Potions','Runes','Hammers','Other magic items','Home Village resources','Builder Base resources','Clan Capital resources','Ores','Medals & currencies','Battle & defense','Stars & results','Clan wars','Leagues & rankings','Capital & raids','Army & upgrades','Navigation & status','Progress & rewards'];
const sectionRank=(s:string)=>{const i=sectionOrder.indexOf(s);return i<0?999:i;};
const leagueOrder=['unranked','skeleton','barbarian','archer','wizard','valkyrie','witch','golem','pekka','titan','dragon','electro','legend'];
export function compareAssets(a:Asset,b:Asset){
  const c=categoryOrder.indexOf(collection(a))-categoryOrder.indexOf(collection(b));
  if(c)return c;
  const sa=displayGroup(a),sb=displayGroup(b);
  const section=sectionRank(sa)-sectionRank(sb)||sa.localeCompare(sb);if(section)return section;
  if(a.category==='chests'){
    const order=['chest','rare_chest','epic_chest','legendary_chest','2_star_snack_pack','5_star_snack_pack'];
    const rank=(x:Asset)=>{const i=order.indexOf(x.slug);return i<0?999:i;};const d=rank(a)-rank(b);if(d)return d;
  }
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
    } else {
      const order=collection(a)==='builder_leagues'?['wood','clay','stone','copper','brass','iron','steel','titanium','platinum','emerald','ruby','diamond']:['unranked','bronze','silver','gold','crystal','master','champion','titan','legend'];
      const rank=(x:Asset)=>{const i=order.indexOf(x.slug.split('_')[0]);return i<0?999:i;};const d=rank(a)-rank(b);if(d)return d;
    }
  }
  return a.name_en.localeCompare(b.name_en,'en',{numeric:true})||a.id.localeCompare(b.id);
}
export const assets=manifest.files.slice().sort(compareAssets);
if(assets.some(a=>!categoryOrder.includes(collection(a))))throw Error('Unknown asset category');
if (manifest.asset_count!==assets.length || new Set(assets.map(a=>a.id)).size!==assets.length || new Set(assets.map(assetPath)).size!==assets.length) throw Error('Invalid asset manifest');
export const categories=categoryOrder.filter(id=>assets.some(a=>collection(a)===id));
export const views=[...categories,'leagues',...groups.map(g=>g.id)];
export const counts=Object.fromEntries(views.map(id=>[id,assets.filter(a=>inView(a,id)).length]));
export const fileCount = new Set(assets.flatMap(a=>[a.original,a.web,a.full_web,...(a.trim?[a.trim.path]:[]),...Object.values(a.variants)])).size;
export function preview(a:Asset){return a.variants['128'] || a.web;}
export function defaultPixels(a:Asset){
  const data=readFileSync(resolve(root,a.web));
  for(const [size,path] of Object.entries(a.variants))if(data.equals(readFileSync(resolve(root,path))))return Number(size);
  return Math.max(...a.dimensions);
}
// Cards fit artwork in a box of at most 112 CSS pixels. Use density
// descriptors relative to that long edge, not to the old 128px default.
// Never offer the 64px thumbnail when a larger native image exists.
export function previewSet(a:Asset){
  const max=Math.max(...(a.trim?.dimensions||a.dimensions));
  const candidates=new Map<number,string>();
  for(const size of [128,256,512])if(a.variants[String(size)])candidates.set(size,a.variants[String(size)]);
  if(max<=512&&!candidates.has(max))candidates.set(max,max<128?a.web:(a.trim?.path||a.full_web));
  return [...candidates].sort(([x],[y])=>x-y).map(([size,path])=>remote(path)+' '+(size/112).toFixed(4)+'x').join(',')||undefined;
}
export function kind(a:Asset){return a.kind==='image' ? 'Image' : a.kind.replaceAll('_',' ').replace(/^./, c=>c.toUpperCase());}
export function assetTitle(a:Asset){return a.name_en + (a.kind==='icon'||a.kind==='troop_icon'||a.kind==='portrait' ? ' · '+kind(a) : '');}
const hashCache=new Map<string,string>();
export function fileHash(path:string){
  let hash=hashCache.get(path);
  if(!hash){
    // Reuse the same path validation used for file sizes.
    fileBytes(path);
    hash=createHash('sha256').update(readFileSync(resolve(root,path))).digest('hex');
    hashCache.set(path,hash);
  }
  return hash;
}
export function fileHashes(a:Asset){
  return Object.fromEntries(orderedFilePaths(a).map(path=>[path,fileHash(path)]));
}
export function options(a:Asset) {
  const candidates=[
    {label:'Original · '+a.original.split('.').pop()!.toUpperCase()+' ('+a.dimensions.join(' × ')+' px)',path:a.original},
    {label:'WebP · full size ('+a.dimensions.join(' × ')+' px)',path:a.full_web},
    ...(a.trim?[{label:'WebP · trimmed ('+a.trim.dimensions.join(' × ')+' px)',path:a.trim.path}]:[]),
    ...Object.entries(a.variants).sort(([x],[y])=>Number(y)-Number(x)).map(([size,path])=>({label:size+' px · WebP',path})),
    {label:'WebP · default ('+defaultPixels(a)+' px)',path:a.web}
  ];
  return uniqueFilePaths(a,fileHashes(a)).map(path=>({...candidates.find(v=>v.path===path)!,bytes:fileBytes(path)}));
}
export const totalPaths = ['/', '/docs/', ...views.map(categoryPath), ...assets.map(assetPath)];
