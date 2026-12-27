import test from 'node:test';
import assert from 'node:assert/strict';
import {planDownloads} from '../src/scripts/download-plan.ts';
const a={id:'troops/test',name:'Test',category:'troops',kind:'icon',group:'regular',dimensions:[200,200],defaultPixels:200,sha256:'test',source:'test',original:'originals/troops/test.png',web:'web/troops/test.webp',full_web:'web/troops/test-full.webp',variants:{64:'web/troops/test-64.webp',128:'web/troops/test-128.webp'},sizes:{'originals/troops/test.png':100,'web/troops/test.webp':30,'web/troops/test-full.webp':80,'web/troops/test-64.webp':10,'web/troops/test-128.webp':20}};
test('missing size uses the largest smaller available file, including native size',()=>{
  const p=planDownloads([a],'256');assert.equal(p.missing,0);assert.equal(p.substituted,1);assert.equal(p.files.get(a.web),30);
  const larger={...a,dimensions:[600,600],defaultPixels:128};const q=planDownloads([larger],'256');assert.equal(q.files.get(a.variants['128']),20);
});
test('tiny original keeps native size',()=>{const p=planDownloads([{...a,dimensions:[40,42],defaultPixels:42,variants:{}}],'64');assert.equal(p.files.get(a.web),30);assert.equal(p.substituted,1);});
test('a default file that is smaller than a generated variant is not preferred',()=>{const p=planDownloads([{...a,dimensions:[300,300],defaultPixels:64}],'512');assert.equal(p.files.get(a.full_web),80);});
test('all variants and original',()=>{const p=planDownloads([a,a],'all');assert.equal(p.files.size,5);assert.equal(p.bytes,240);});
test('exact available size and original',()=>{assert.equal(planDownloads([a],'128').bytes,20);assert.equal(planDownloads([a],'original').bytes,100);});
test('reject invalid paths and unknown byte sizes',()=>{assert.throws(()=>planDownloads([{...a,web:'web/../outside.png',sizes:{'web/../outside.png':1}}],'default'));assert.throws(()=>planDownloads([{...a,sizes:{}}],'default'));});
test('full-size WebP preserves the explicit file; native fallback beats a small default',()=>{assert.equal(planDownloads([a],'full').bytes,80);assert.equal(planDownloads([{...a,defaultPixels:128}],'256').bytes,80);});

test('reviewed crop preserves original and full URLs, participates in all and size fallback',()=>{const t={...a,defaultPixels:128,trim:{path:'web/troops/test-trimmed.webp',dimensions:[180,160]},sizes:{...a.sizes,'web/troops/test-trimmed.webp':75}};assert.equal(planDownloads([t],'full').bytes,80);assert.equal(planDownloads([t],'256').bytes,75);assert.equal(planDownloads([t],'all').files.size,6);});

test('1024 selects the exact preset when available',()=>{
  const path='web/troops/test-1024.webp';
  const hd={...a,dimensions:[1800,1200],defaultPixels:128,variants:{...a.variants,1024:path},sizes:{...a.sizes,[path]:160}};
  const plan=planDownloads([hd],'1024');
  assert.equal(plan.substituted,0);assert.deepEqual([...plan.files.keys()],[path]);
  assert(planDownloads([hd],'all').files.has(path));
});
test('1024 falls back to native size or the largest smaller variant without upscaling',()=>{
  const path='web/troops/test-512.webp';
  const hd={...a,dimensions:[900,600],defaultPixels:128,variants:{...a.variants,512:path},sizes:{...a.sizes,[path]:60}};
  assert.deepEqual([...planDownloads([hd],'1024').files.keys()],[a.full_web]);
  const bigger={...hd,dimensions:[1400,1200]};
  assert.deepEqual([...planDownloads([bigger],'1024').files.keys()],[path]);
  assert.equal(planDownloads([bigger],'1024').substituted,1);
});
