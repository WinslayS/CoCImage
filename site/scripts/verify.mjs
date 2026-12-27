import assert from 'node:assert/strict';
import {readFileSync, readdirSync, existsSync, statSync} from 'node:fs';
import {resolve,join} from 'node:path';
const root=resolve(process.cwd(),'..'),dist=resolve('dist');
const manifest=JSON.parse(readFileSync(join(root,'manifest.json'),'utf8'));
assert.equal(manifest.asset_count,manifest.files.length);
const seen=new Set(),expected=new Set();
const index=JSON.parse(readFileSync(join(dist,'download-index.json'),'utf8'));
assert.equal(index.assets.length,manifest.files.length);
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
  assert.equal(byId.get(a.id).full_web,a.full_web,'Full WebP missing from export');
  if(a.trim){assert.deepEqual(byId.get(a.id).trim,a.trim);assert(html.includes('WebP · trimmed'));assert.equal(a.trim.source_sha256,a.sha256);}
  assert.equal(byId.get(a.id).defaultPixels,Math.min(Math.max(...a.dimensions),128),'Unexpected default resolution: '+a.id);
  assert(html.includes('WebP · full size'),'Missing full-size option');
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
assert(outputs.filter(p=>p.endsWith('.js')).every(p=>statSync(p).size<160*1024),'Oversized JS chunk');
console.log('Verified '+seen.size+' asset pages, '+expected.size+' source files, '+outputs.length+' static output files; no raster assets served by Vercel.');
