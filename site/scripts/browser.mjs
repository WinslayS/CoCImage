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
  const intro=page.locator('.catalog .intro .intro-copy');
  assert.equal(await intro.count(),1);
  assert.equal(await intro.textContent(),"Original game artwork. Web-ready formats. Built for developers. Open an asset or select files for download.");
  assert.equal(await page.locator('.catalog .intro-help').count(),0);
  assert.equal(await intro.evaluate(el=>{const r=document.createRange();r.selectNodeContents(el);return r.getClientRects().length;}),1,'Catalog introduction should fit on one desktop line');
  assert.equal(await page.locator('.asset-card:visible').count(),48);
  assert.equal(await page.locator('.asset-card img[src]').count(),48);
  await page.locator('#scroll-sentinel').scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>document.querySelectorAll('.asset-card:not([hidden])').length>48);
  const manifest=JSON.parse(await readFile(resolve(root,'manifest.json'),'utf8'));
  assert.equal(await page.locator('#result-count').textContent(),manifest.asset_count+' assets');
  await page.goto(base+'/category/troops/');
  await page.waitForSelector('#catalog-refine');
  await page.locator('[data-section="Dark troops"]').click();
  assert(await page.locator('.asset-card:not([hidden])').count()>0);
  await page.locator('#zip-visible').click();
  assert.equal(await page.locator('#download-scope').inputValue(),'results');
  await page.locator('#close-download').click();
  await page.locator('#asset-search').fill('ice golem');
  await page.waitForFunction(()=>document.querySelector('#result-count').textContent.startsWith('2 assets'));
  await page.locator('[data-id="troops/ice_golem_icon"] .asset-select').check();
  assert.equal(await page.locator('#selected-count').textContent(),'1 selected');
  await page.locator('[data-id="troops/ice_golem_icon"] [data-asset-link]').click();
  await page.waitForSelector('#asset-dialog [data-asset-detail]');
  assert.match(await page.locator('#asset-dialog [data-current-url]').inputValue(),/ice_golem_icon-full\.webp$/);
  await page.locator('#asset-dialog [data-variant]').last().click();
  assert.match(await page.locator('#asset-dialog [data-current-url]').inputValue(),/originals\/troops\/ice_golem_icon/);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#open-selected').count(),0);
  assert.equal(await page.locator('.topbar .github-link').count(),0);
  assert.match(await page.locator('#zip-visible').textContent(),/Download selected \(1\)/);
  await page.locator('#zip-visible').click();
  assert.equal(await page.locator('#download-scope').inputValue(),'selected');
  await page.waitForFunction(()=>document.querySelector('#download-summary').textContent.includes('1 files'));
  await page.locator('#download-format').selectOption('128');
  const download=page.waitForEvent('download');await page.locator('#download-zip').click();
  const result=await download;const bytes=await readFile(await result.path());const zipped=unzipSync(new Uint8Array(bytes));
  assert.deepEqual(Object.keys(zipped),['web/troops/ice_golem_icon-128.webp']);
  assert.deepEqual(Buffer.from(zipped['web/troops/ice_golem_icon-128.webp']),await readFile(resolve(root,'web/troops/ice_golem_icon-128.webp')));
  await page.locator('#download-format').selectOption('full');
  const fullDownload=page.waitForEvent('download');await page.locator('#download-zip').click();
  const fullZip=unzipSync(new Uint8Array(await readFile(await (await fullDownload).path())));
  assert.deepEqual(Object.keys(fullZip),['web/troops/ice_golem_icon-full.webp']);
  assert.deepEqual(Buffer.from(fullZip['web/troops/ice_golem_icon-full.webp']),await readFile(resolve(root,'web/troops/ice_golem_icon-full.webp')));
  await page.locator('#download-format').selectOption('512');
  await page.waitForFunction(()=>document.querySelector('#download-summary').textContent.includes('closest available quality'));
  assert(await page.locator('#download-zip').isEnabled());
  await page.locator('#close-download').click();
  await page.goto(base+'/category/builder-leagues/');
  await page.waitForSelector('#catalog-refine');
  assert.equal(await page.locator('.asset-card').count(),42);
  assert.equal(await page.locator('.asset-card[data-id^="leagues/builder-base/"]').count(),42);
  await page.goto(base+'/category/chests/');
  await page.waitForSelector('#catalog-refine');
  assert.equal(await page.locator('[data-id="chests/2_star_snack_pack"]').count(),1);
  assert.equal(await page.locator('[data-id="chests/5_star_snack_pack"]').count(),1);
  await page.goto(base+'/category/resources/');
  await page.waitForSelector('#catalog-refine');
  assert.match(await page.locator('[data-id="resources/shiny_ore"] img').getAttribute('src'),/shiny_ore\.webp$/);
  const ore=page.locator('[data-id="resources/shiny_ore"] img[data-src]');
  assert(!(await ore.getAttribute('srcset')).includes('-64.webp'),'Small preview still uses 64px');
  const retina=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:2});
  try{
    await retina.route('https://raw.githubusercontent.com/WinslayS/CoCImage/main/**',async route=>{
      const p=decodeURIComponent(new URL(route.request().url()).pathname.split('/').slice(4).join('/'));
      try{await route.fulfill({body:await readFile(resolve(root,p)),contentType:'image/webp'});}catch{await route.abort();}
    });
    const high=await retina.newPage();await high.goto(base+'/category/troops/?q=ice+golem');
    const icon=high.locator('[data-id="troops/ice_golem_icon"] img[data-src]');
    await icon.waitFor({state:'visible'});
    await high.waitForFunction(()=>document.querySelector('[data-id="troops/ice_golem_icon"] img[data-src]')?.currentSrc.includes('-full.webp'));
  }finally{await retina.close();}
  await page.goto(base+'/asset/battle-ui/icon-hv-gold-pass/');
  assert.match(await page.locator('[data-current-url]').inputValue(),/gold_pass-trimmed\.webp$/);
  await page.locator('[data-variant]').filter({hasText:'WebP · full size'}).click();
  assert.match(await page.locator('[data-current-url]').inputValue(),/gold_pass-full\.webp$/);
  await page.locator('[data-variant]').last().click();
  assert.match(await page.locator('[data-current-url]').inputValue(),/originals\/battle_ui\/icon_hv_gold_pass/);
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
  assert.equal(await page.locator('meta[name="theme-color"]').getAttribute('content'),'#f4f6f2');
  const noOverflow=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'Horizontal overflow at '+(await page.viewportSize()).width);
  const mark=page.locator('.brand-mark');
  assert(await mark.evaluate(img=>img.complete&&img.naturalWidth>0),'Brand failed to load');
  for(const width of [320,360,390,440,640,768,820,1024,1280]){
    await page.setViewportSize({width,height:844});
    await page.waitForFunction(()=>matchMedia('(max-width:640px)').matches=== (innerWidth<=640));
    await noOverflow();
    const header=await page.locator('.topbar-inner').boundingBox();
    for(const element of [mark,page.locator('.top-nav'),page.locator('.theme-toggle')]){
      const box=await element.boundingBox();
      assert(box&&box.x>=header.x-1&&box.x+box.width<=header.x+header.width+1,'Header content clipped at '+width);
    }
  }

  const toggle=page.locator('#category-toggle'),drawer=page.locator('#category-dialog');
  await page.locator('.sidebar').waitFor({state:'visible'});
  assert(await page.locator('.sidebar').isVisible(),'Desktop sidebar missing');
  assert(await toggle.isHidden(),'Desktop drawer toggle should be hidden');
  await page.goto(base+'/');
  await page.waitForSelector('#catalog-refine');
  for(const width of [440,820,320]){
    await page.setViewportSize({width,height:width===320?700:956});
    await page.waitForFunction(()=>!document.querySelector('#category-toggle').hidden);
    assert(await page.locator('.sidebar').isHidden(),'Mobile sidebar occupies the catalog');
    assert(await drawer.isHidden(),'Category drawer opened automatically');
    const scrollTest=await page.evaluate(()=>{
      window.scrollTo(0,Math.min(800,document.documentElement.scrollHeight-innerHeight));
      return window.scrollY;
    });
    if(scrollTest>0){
      await page.waitForFunction(()=>Math.abs(document.querySelector('.topbar').getBoundingClientRect().top)<2);
      const topbar=await page.locator('.topbar').boundingBox();
      const controls=await page.locator('.catalog-controls').boundingBox();
      assert(controls.y>=topbar.y+topbar.height-2&&controls.y<=topbar.y+topbar.height+2,'Catalog controls are not sticky');
    }
    await toggle.click();
    await drawer.waitFor({state:'visible'});
    assert.equal(await toggle.getAttribute('aria-expanded'),'true');
    assert.equal(await drawer.locator('nav').count(),1);
    const all=drawer.getByRole('link',{name:/All assets/});
    assert(await all.evaluate(el=>el.getBoundingClientRect().height<=56),'All assets row stretched');
    assert(await drawer.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Drawer overflow');
    assert(await drawer.locator('.category-drawer-body').evaluate(el=>el.clientHeight>0&&el.scrollHeight>el.clientHeight),'Drawer categories do not scroll independently');
    await noOverflow();
    await page.keyboard.press('Escape');
    await drawer.waitFor({state:'hidden'});
    assert.equal(await toggle.getAttribute('aria-expanded'),'false');
    assert(await toggle.evaluate(el=>el===document.activeElement),'Drawer focus not restored');
  }
  await toggle.click();
  await drawer.getByRole('link',{name:/Army/}).first().click();
  await page.waitForURL('**/category/troops/');
  await page.waitForSelector('#catalog-refine');
  assert(await drawer.isHidden(),'Drawer stayed open on category navigation');
  await noOverflow();
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.locator('.theme-toggle').click();
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
  assert.equal(await page.locator('meta[name="theme-color"]').getAttribute('content'),'#151917');
  assert(await page.locator('.theme-toggle').evaluate(el=>el.getBoundingClientRect().width>=44));
  await page.emulateMedia({reducedMotion:'reduce'});
  await toggle.click();
  await drawer.waitFor({state:'visible'});
  assert.equal(await drawer.evaluate(el=>getComputedStyle(el).animationName),'none');
  assert.equal(await drawer.evaluate(el=>getComputedStyle(el).transitionProperty),'none');
  await page.locator('#close-categories').click();
  await drawer.waitFor({state:'hidden'});
  await page.locator('.asset-card:visible [data-asset-link]').first().click();
  await page.waitForSelector('#asset-dialog [data-asset-detail]');
  assert.equal(await page.locator('#asset-dialog').evaluate(el=>getComputedStyle(el).animationName),'none');
  assert(await page.locator('#asset-dialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Asset dialog overflow');
  await page.locator('#close-dialog').click();
  await page.locator('#zip-visible').click();
  assert(await page.locator('#download-dialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Download dialog overflow');
  await page.locator('#close-download').click();
  await page.goto(base+'/docs/');
  await noOverflow();
  assert.equal(await page.locator('.docs .eyebrow').count(),0);
  assert.deepEqual(await page.locator('.docs section h2').allTextContents(),['File structure','Direct URLs','Manifest','Downloads','Sources & rights']);
  // A slow image must not delay or move its card; a failed image must not
  // block the usable link. Previously decoded previews must not replay.
  const slow=await context.newPage();
  const slowErrors=[];slow.on('pageerror',e=>slowErrors.push(String(e)));
  let release;const gate=new Promise(r=>release=r);
  try{
    await slow.route(/\/web\/troops\/ice_golem_icon(?:-\d+)?\.webp(?:\?.*)?$/,async route=>{await gate;await route.fallback();});
    await slow.route(/\/web\/troops\/ice_golem_portrait(?:-\d+)?\.webp(?:\?.*)?$/,route=>route.abort());
    await slow.goto(base+'/category/troops/?q=ice+golem',{waitUntil:'domcontentloaded'});
    await slow.waitForSelector('#catalog-refine');
    const card=slow.locator('[data-id="troops/ice_golem_icon"]');
    const image=card.locator('img[data-src]');
    const failed=slow.locator('[data-id="troops/ice_golem_portrait"] img[data-src]');
    await slow.waitForFunction(()=>document.querySelector('[data-id="troops/ice_golem_icon"] img')?.dataset.previewState==='pending');
    assert(await card.isVisible(),'Slow preview hides card');
    assert.equal(await card.evaluate(el=>getComputedStyle(el).animationName),'none');
    const before=await card.boundingBox();
    assert.equal(await image.evaluate(el=>getComputedStyle(el).opacity),'0');
    await slow.waitForFunction(()=>document.querySelector('[data-id="troops/ice_golem_portrait"] img')?.dataset.previewState==='error');
    release();
    await slow.waitForFunction(()=>document.querySelector('[data-id="troops/ice_golem_icon"] img')?.dataset.previewState==='ready');
    await slow.waitForFunction(()=>getComputedStyle(document.querySelector('[data-id="troops/ice_golem_icon"] img')).opacity==='1');
    const after=await card.boundingBox();
    assert.deepEqual(after,before,'Image loading changed card geometry');
    await slow.locator('#asset-search').fill('no matching asset abc');
    await card.waitFor({state:'hidden'});
    await slow.locator('#asset-search').fill('ice golem');
    await card.waitFor({state:'visible'});
    assert.equal(await image.getAttribute('data-preview-state'),'ready');
    assert.equal(await image.evaluate(el=>getComputedStyle(el).opacity),'1');
    assert.equal(await failed.getAttribute('data-preview-state'),'error');
    await slow.emulateMedia({reducedMotion:'reduce'});
    assert.equal(await image.evaluate(el=>getComputedStyle(el).transitionProperty),'none');
    assert.deepEqual(slowErrors,[]);
  }finally{release();await slow.close();}
  // Stage 4: actual 1024 preset, inspector facts, exact ZIP and smaller fallback.
  const hd=manifest.files.find(a=>a.variants['1024']&&a.category==='battle_ui');
  assert(hd,'Missing HD test asset');
  await page.setViewportSize({width:1440,height:900});
  await page.goto(base+'/asset/'+hd.id.split('/').map(x=>x.replaceAll('_','-')).join('/')+'/');
  await page.locator('[data-variant]').filter({hasText:'1024 px · WebP'}).click();
  assert.match(await page.locator('[data-current-url]').inputValue(),/-1024\.webp$/);
  assert.equal(await page.locator('[data-content-dimensions]').textContent(),hd.quality.source.content_dimensions.join(' × ')+' px');
  assert.equal(await page.locator('[data-max-preset]').textContent(),'1024 px');
  await page.goto(base+'/category/battle-ui/');
  await page.waitForSelector('#catalog-refine');
  await page.locator('#clear-selection').click();
  await page.locator('[data-id="'+hd.id+'"] .asset-select').check();
  await page.locator('#zip-visible').click();
  await page.locator('#download-format').selectOption('1024');
  await page.waitForFunction(()=>document.querySelector('#download-summary').textContent.includes('1 files'));
  const hdDownload=page.waitForEvent('download');await page.locator('#download-zip').click();
  const hdZip=unzipSync(new Uint8Array(await readFile(await (await hdDownload).path())));
  assert.deepEqual(Object.keys(hdZip),[hd.variants['1024']]);
  assert.deepEqual(Buffer.from(hdZip[hd.variants['1024']]),await readFile(resolve(root,hd.variants['1024'])));
  await page.locator('#close-download').click();
  assert.deepEqual(errors,[]);
  console.log('Browser smoke passed: 48 initial cards, filters, inspector, byte-exact ZIP, selection persistence, mobile layout and theme. GitHub image requests mocked with real checkout files.');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
