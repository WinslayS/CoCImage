import test from 'node:test';
import assert from 'node:assert/strict';
import {planDownloads} from '../src/scripts/download-plan.ts';
const a={id:'troops/test',name:'Test',category:'troops',kind:'icon',group:'regular',dimensions:[200,200],sha256:'test',source:'test',original:'originals/troops/test.png',web:'web/troops/test.webp',variants:{64:'web/troops/test-64.webp',128:'web/troops/test-128.webp'},sizes:{'originals/troops/test.png':100,'web/troops/test.webp':30,'web/troops/test-64.webp':10,'web/troops/test-128.webp':20}};
test('exact size is never silently replaced',()=>{const p=planDownloads([a],'256',false);assert.equal(p.missing,1);assert.equal(p.files.size,0);});
test('explicit fallback',()=>{const p=planDownloads([a],'256',true);assert.equal(p.substituted,1);assert.equal(p.bytes,30);assert.equal(p.entries[0].fallback,true);});
test('all variants and original',()=>{const p=planDownloads([a,a],'all',false);assert.equal(p.files.size,4);assert.equal(p.bytes,160);});
test('exact available size and original',()=>{assert.equal(planDownloads([a],'128',false).bytes,20);assert.equal(planDownloads([a],'original',false).bytes,100);});
test('reject invalid paths and unknown byte sizes',()=>{assert.throws(()=>planDownloads([{...a,web:'web/../outside.png',sizes:{'web/../outside.png':1}}],'default',false));assert.throws(()=>planDownloads([{...a,sizes:{}}],'default',false));});
