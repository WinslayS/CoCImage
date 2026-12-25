import assert from 'node:assert/strict';
import {readFileSync, readdirSync, existsSync, statSync} from 'node:fs';
import {resolve,join} from 'node:path';
const root=resolve(process.cwd(),'..'),dist=resolve('dist');
const manifest=JSON.parse(readFileSync(join(root,'manifest.json'),'utf8'));
assert.equal(manifest.asset_count,manifest.files.length);
const seen=new Set(),expected=new Set();
for(const a of manifest.files){
  const route='asset/'+a.id.split('/').map(x=>x.replaceAll('_','-')).join('/')+'/index.html';
  assert(!seen.has(route),'Duplicate route '+route);seen.add(route);
  assert(existsSync(join(dist,route)),'Missing asset route '+route);
  const html=readFileSync(join(dist,route),'utf8');
  assert(html.includes('data-asset-detail')&&html.includes('raw.githubusercontent.com/WinslayS/CoCImage/main/'),'Broken detail '+route);
  for(const p of [a.original,a.web,...Object.values(a.variants)]){
    assert(/^(originals|web)\//.test(p)&&statSync(join(root,p)).isFile(),'Missing image '+p);expected.add(p);
  }
  assert(existsSync(join(dist,'category',a.category.replaceAll('_','-'),'index.html')),'Missing category');
}
for(const p of ['index.html','docs/index.html','robots.txt','sitemap.xml','404.html'])assert(existsSync(join(dist,p)),'Missing '+p);
const walk=d=>readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(join(d,e.name)):[join(d,e.name)]);
const outputs=walk(dist);
assert(!outputs.some(p=>/\.(webp|png|jpe?g|gif|avif)$/i.test(p)),'Game artwork leaked into static site output');
assert(!existsSync(join(dist,'originals'))&&!existsSync(join(dist,'web')),'Asset directories leaked into site');
const html=readFileSync(join(dist,'index.html'),'utf8');
assert.equal((html.match(/data-asset-link(?:\s|=|>)/g)||[]).length,manifest.files.length,'Catalog count differs');
console.log('Verified '+seen.size+' asset pages, '+expected.size+' source files, '+outputs.length+' static output files; no raster assets served by Vercel.');
