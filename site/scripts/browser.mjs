import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
import {unzipSync} from 'fflate';
const dist=resolve('dist'),root=resolve('..');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.xml':'application/xml','.txt':'text/plain'};
const server=createServer(async(req,res)=>{
  try{const p=resolve(dist,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
    if(p!==dist&&!p.startsWith(dist+sep))throw Error('Invalid path');
    let file=p;if((await stat(file)).isDirectory())file=resolve(file,'index.html');
    res.setHeader('Content-Type',types[extname(file)]||'application/octet-stream');res.end(await readFile(file));
  }catch{res.statusCode=404;res.end('Not found');}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
  browser=await chromium.launch({headless:true});
  const base='http://127.0.0.1:'+server.address().port;
  const context=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true});
  const requests=new Set();
  await context.route('https://raw.githubusercontent.com/WinslayS/CoCImage/main/**',async route=>{
    const url=new URL(route.request().url()),path=decodeURIComponent(url.pathname.split('/').slice(4).join('/'));requests.add(path);
    const file=resolve(root,path);
    if(!file.startsWith(root+sep)||!(/^(web|originals)\//.test(path)))return route.abort();
    try{await route.fulfill({body:await readFile(file),contentType:path.endsWith('.png')?'image/png':'image/webp',headers:{'Access-Control-Allow-Origin':'*'}});}catch{await route.abort();}
  });
  const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto(base+'/');
  await page.waitForSelector('#catalog-refine');
  assert.equal(await page.locator('.asset-card:visible').count(),48);
  assert.equal(await page.locator('.asset-card img[src]').count(),48);
  await page.locator('#scroll-sentinel').scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>document.querySelectorAll('.asset-card:not([hidden])').length>48);
  assert.equal(await page.locator('#result-count').textContent(),'586 assets');
  await page.goto(base+'/category/troops/');
  await page.waitForSelector('#catalog-refine');
  await page.locator('[data-section="Dark troops"]').click();
  assert(await page.locator('.asset-card:not([hidden])').count()>0);
  await page.locator('#asset-search').fill('ice golem');
  await page.waitForFunction(()=>document.querySelector('#result-count').textContent.startsWith('2 assets'));
  await page.locator('[data-id="troops/ice_golem_icon"] .asset-select').check();
  assert.equal(await page.locator('#selected-count').textContent(),'1 selected');
  await page.locator('[data-id="troops/ice_golem_icon"] [data-asset-link]').click();
  await page.waitForSelector('#asset-dialog [data-asset-detail]');
  await page.locator('#asset-dialog [data-variant]').last().click();
  assert.match(await page.locator('#asset-dialog [data-current-url]').inputValue(),/originals\/troops\/ice_golem_icon/);
  await page.keyboard.press('Escape');
  await page.locator('#open-selected').click();
  await page.waitForFunction(()=>document.querySelector('#download-summary').textContent.includes('1 files'));
  await page.locator('#download-format').selectOption('128');
  const download=page.waitForEvent('download');await page.locator('#download-zip').click();
  const result=await download;const bytes=await readFile(await result.path());const zipped=unzipSync(new Uint8Array(bytes));
  assert.deepEqual(Object.keys(zipped),['web/troops/ice_golem_icon-128.webp']);
  assert.deepEqual(Buffer.from(zipped['web/troops/ice_golem_icon-128.webp']),await readFile(resolve(root,'web/troops/ice_golem_icon-128.webp')));
  await page.locator('#download-format').selectOption('512');
  await page.waitForFunction(()=>document.querySelector('#download-summary').textContent.includes('closest available quality'));
  assert(await page.locator('#download-zip').isEnabled());
  await page.locator('#close-download').click();
  await page.goto(base+'/category/builder-leagues/');
  await page.waitForSelector('#catalog-refine');
  assert.equal(await page.locator('.asset-card').count(),42);
  assert.equal(await page.locator('.asset-card[data-id^="leagues/builder-base/"]').count(),42);
  await page.goto(base+'/category/heroes/');
  await page.waitForSelector('#catalog-refine');
  assert.equal(await page.locator('#selected-count').textContent(),'1 selected');
  await page.locator('#theme-toggle').count(); // theme is a class, not an id
  await page.locator('.theme-toggle').click();
  assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
  await page.setViewportSize({width:390,height:844});await page.reload();
  await page.waitForSelector('#catalog-refine');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'Mobile horizontal overflow');
  assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
  assert.deepEqual(errors,[]);
  console.log('Browser smoke passed: 48 initial cards, filters, inspector, byte-exact ZIP, selection persistence, mobile layout and theme. GitHub image requests mocked with real checkout files.');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
