import {createHash} from 'node:crypto';
import {planDownloads} from '../src/scripts/download-plan.ts';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, existsSync, statSync} from 'node:fs';
import {resolve,join} from 'node:path';
const root=resolve(process.cwd(),'..'),dist=resolve('dist');
const manifest=JSON.parse(readFileSync(join(root,'manifest.json'),'utf8'));
assert.equal(manifest.asset_count,manifest.files.length);
assert.equal(manifest.quality_schema_version,1);
const seen=new Set(),expected=new Set();
let uniqueCount=0,duplicateCount=0;
const index=JSON.parse(readFileSync(join(dist,'download-index.json'),'utf8'));
assert.equal(index.assets.length,manifest.files.length);
assert.equal(index.quality_schema_version,1);
const byId=new Map(index.assets.map(a=>[a.id,a]));
assert.equal(byId.size,manifest.files.length);
const leagueViews={'league-tier':'home_leagues','builder-base':'builder_leagues','capital-leagues':'capital_leagues','cwl':'cwl_leagues'};
for(const a of manifest.files.filter(a=>a.category==='leagues')){
  assert.equal(byId.get(a.id).category,leagueViews[a.id.split('/')[1]],'League assigned to wrong collection');
}
for(const cat of index.categories){
  const html=readFileSync(join(dist,'category',cat.id.replaceAll('_','-'),'index.html'),'utf8');
  assert.equal((html.match(/data-asset-link(?:\s|=|>)/g)||[]).length,index.assets.filter(a=>a.category===cat.id).length,'Wrong collection contents: '+cat.id);
}
for(const group of ['home-village','builder-village','capital-village','other'])assert(existsSync(join(dist,'category',group,'index.html')),'Missing main collection '+group);
for(const a of manifest.files){
  const route='asset/'+a.id.split('/').map(x=>x.replaceAll('_','-')).join('/')+'/index.html';
  assert(!seen.has(route),'Duplicate route '+route);seen.add(route);
  assert(existsSync(join(dist,route)),'Missing asset route '+route);
  const html=readFileSync(join(dist,route),'utf8');
  assert(html.includes('data-asset-detail')&&html.includes('raw.githubusercontent.com/WinslayS/CoCImage/main/'),'Broken detail '+route);
  for(const p of [a.original,a.web,a.full_web,...(a.trim?[a.trim.path]:[]),...Object.values(a.variants)]){
    assert(/^(originals|web)\//.test(p)&&statSync(join(root,p)).isFile(),'Missing image '+p);expected.add(p);assert.equal(byId.get(a.id).sizes[p],statSync(join(root,p)).size,'Indexed size mismatch: '+p);
  }
  const record=byId.get(a.id);
  const allPaths=[a.original,a.full_web,...(a.trim?[a.trim.path]:[]),...Object.entries(a.variants).sort(([x],[y])=>Number(y)-Number(x)).map(([,p])=>p),a.web];
  const hashes=new Set(),unique=[];
  for(const path of allPaths){
    const hash=createHash('sha256').update(readFileSync(join(root,path))).digest('hex');
    assert.equal(record.hashes[path],hash,'Incorrect file hash: '+path);
    if(!hashes.has(hash)){hashes.add(hash);unique.push(path);}
  }
  uniqueCount+=unique.length;duplicateCount+=allPaths.length-unique.length;
  const shown=[...html.matchAll(/data-variant="https:\/\/raw\.githubusercontent\.com\/WinslayS\/CoCImage\/main\/([^"]+)"/g)].map(m=>decodeURIComponent(m[1]));
  assert.deepEqual(shown,unique,'Inspector choices must be unique and ordered: '+a.id);
  assert.deepEqual([...planDownloads([record],'all').files.keys()],unique,'All-format archive differs from inspector: '+a.id);
  assert.equal(byId.get(a.id).full_web,a.full_web,'Full WebP missing from export');
  const q=a.quality;
  assert.deepEqual(byId.get(a.id).quality,q,'Quality metadata missing from export');
  assert.equal(byId.get(a.id).source,a.source);
  assert.deepEqual(q.source.dimensions,a.dimensions);
  assert.equal(q.source_sha256,a.sha256);
  assert.deepEqual(q.sized_source.dimensions,a.trim?.dimensions||a.dimensions);
  for(const measured of [q.source,q.sized_source]){
    const [l,t,r,b]=measured.content_bbox;
    assert(l>=0&&t>=0&&r<=measured.dimensions[0]&&b<=measured.dimensions[1]&&r>l&&b>t);
    assert.deepEqual(measured.content_dimensions,[r-l,b-t]);
    assert(measured.content_bbox_fraction>0&&measured.content_bbox_fraction<=1);
  }
  assert.equal(q.max_variant_px,Math.max(0,...Object.keys(a.variants).map(Number)));
  assert.deepEqual(Object.keys(q.variant_dimensions).sort(),Object.keys(a.variants).sort());
  for(const [size,dim] of Object.entries(q.variant_dimensions)){
    assert.equal(Math.max(...dim),Number(size));
    assert(Math.max(...dim)<=Math.max(...q.sized_source.dimensions));
  }
  assert.equal(Boolean(a.variants['1024']),Math.max(...q.sized_source.dimensions)>=1024);
  if(a.variants['1024']&&unique.includes(a.variants['1024']))assert(html.includes('1024 px · WebP'),'Missing 1024 option');
  assert(html.includes('data-content-dimensions')&&html.includes('data-max-preset'),'Missing quality details');
  assert(html.includes('data-zoom-stage')&&html.includes('data-zoom-toolbar')&&html.includes('data-zoom-reset'),'Missing preview zoom');
  assert(/<a[^>]*data-modal-permalink[^>]*hidden/.test(html),'Standalone page must hide modal-only link');
  assert(html.includes('button secondary back-link'),'Missing accessible back button');
  if(a.trim){assert.deepEqual(byId.get(a.id).trim,a.trim);if(unique.includes(a.trim.path))assert(html.includes('WebP · trimmed'));assert.equal(a.trim.source_sha256,a.sha256);}
  assert.equal(byId.get(a.id).defaultPixels,Math.min(Math.max(...a.dimensions),128),'Unexpected default resolution: '+a.id);
  assert(html.includes('Original · '),'Missing original option');
  if(unique.includes(a.full_web))assert(html.includes('WebP · full size'),'Missing distinct full-size option');
  assert(existsSync(join(dist,'category',a.category.replaceAll('_','-'),'index.html')),'Missing category');
}
for(const p of ['index.html','docs/index.html','robots.txt','sitemap.xml','404.html'])assert(existsSync(join(dist,p)),'Missing '+p);
const walk=d=>readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(join(d,e.name)):[join(d,e.name)]);
const outputs=walk(dist);
assert(!outputs.some(p=>/\.(webp|png|jpe?g|gif|avif)$/i.test(p)),'Game artwork leaked into static site output');
assert(!existsSync(join(dist,'originals'))&&!existsSync(join(dist,'web')),'Asset directories leaked into site');
const html=readFileSync(join(dist,'index.html'),'utf8');
assert.equal((html.match(/data-asset-link(?:\s|=|>)/g)||[]).length,manifest.files.length,'Catalog count differs');
const sitemap=readFileSync(join(dist,'sitemap.xml'),'utf8');
assert.equal((sitemap.match(/<image:image>/g)||[]).length,manifest.files.length,'Image sitemap mismatch');
assert.equal((sitemap.match(/<url>/g)||[]).length,manifest.files.length+index.categories.length+1+4+2,'Sitemap route count mismatch');
assert(html.includes('rel="canonical"'),'Missing canonical URL');
const mark=readFileSync(join(dist,'brand/mark.svg'),'utf8');
assert.equal(readFileSync(join(dist,'favicon.svg'),'utf8'),mark,'Favicon and header brand diverged');
assert(mark.includes('viewBox="0 0 64 64"')&&Buffer.byteLength(mark)<1024,'Invalid or oversized brand mark');
for(const variant of ['stacked-dark','stacked-light','horizontal-dark','horizontal-light']){
  const file=join(dist,'brand',variant+'.svg');
  assert(existsSync(file)&&statSync(file).size<12*1024,'Missing or oversized brand variant '+variant);
}
for(const route of ['index.html','docs/index.html','404.html']){
  const page=readFileSync(join(dist,route),'utf8');
  assert(page.includes('src="/brand/mark.svg"')&&page.includes('href="/favicon.svg"'),'Missing shared branding: '+route);
}
assert(!html.includes('Repository ZIP')&&!html.includes('Integration guide')&&!html.includes('kind-filter')&&!html.includes('load-more'),'Redundant controls');
assert(html.includes('download-dialog')&&html.includes('asset-select'),'Missing download workspace');
assert(html.includes('value="1024"'),'Missing 1024 bulk download option');
assert(outputs.filter(p=>p.endsWith('.js')).every(p=>statSync(p).size<160*1024),'Oversized JS chunk');
console.log('Verified '+seen.size+' asset pages, '+expected.size+' source files, '+outputs.length+' static output files; no raster assets served by Vercel.');

console.log('Verified '+uniqueCount+' distinct choices; '+duplicateCount+' byte-identical aliases hidden, all public paths preserved.');

const catalogMarkup=readFileSync(join(dist,'index.html'),'utf8');
const grouping=new Map([...catalogMarkup.matchAll(/data-id="([^"]+)"[^>]*data-group="([^"]+)"/g)].map(m=>[m[1],m[2].replace(/&amp;/g,'&')]));
for(const a of manifest.files){
  const g=grouping.get(a.id);
  if(['equipment','spells','resources','battle_ui','clan_capital'].includes(a.category)){
    assert(g,'Missing group: '+a.id);
    assert(!/^(Other|Unclassified)|^Mega troops$/.test(g),'Incorrect fallback group: '+a.id+' '+g);
  }
}
for(const [id,g] of Object.entries({
  'equipment/electro_fangs':'Dragon Duke','equipment/monolith_arrow':'Archer Queen',
  'equipment/frost_flake':'Royal Champion','equipment/meteor_staff':'Minion Prince',
  'equipment/portal_pendant':'Minion Prince','spells/angry_spell':'Dark Elixir spells',
  'spells/ice_block_spell':'Dark Elixir spells','spells/heroic_spell':'Elixir spells',
  'spells/revive_spell':'Elixir spells','spells/totem_spell':'Elixir spells',
  'resources/sparky_stones':'Medals & currencies','resources/gold':'Home Village resources',
  'clan_capital/troops/flying_fortress_icon':'Capital troops'
}))assert.equal(grouping.get(id),g,id);
