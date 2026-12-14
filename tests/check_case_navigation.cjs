/* Run against the teaching edition only. Does not change models or calculation settings. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.QE_TEST_URL||'http://127.0.0.1:8001';
const output=path.resolve(__dirname,'../verification');fs.mkdirSync(output,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.QE_BROWSER_PATH ? {executablePath:process.env.QE_BROWSER_PATH} : {})});
 const report={passed:[],browserErrors:[]};
 try{
  const page=await browser.newPage({viewport:{width:1366,height:1000}});
  page.on('pageerror',e=>report.browserErrors.push(e.message));
  for(const mode of ['principles','case1','mz','nv','real-nv','teaching']){
   await page.goto(base+'/?mode='+mode);
   const id={principles:'principles',case1:'teaching',mz:'mz',nv:'nv','real-nv':'real-nv',teaching:'teaching'}[mode];
   await page.locator('#'+id+'-view').waitFor({state:'visible'});
   assert.equal(await page.evaluate(()=>{const ids=[...document.querySelectorAll('[id]')].map(e=>e.id);return ids.length===new Set(ids).size}),true);
  }
  report.passed.push('Direct routes: overview, original four-step case 1 through both routes, and three case outlines');
  await page.goto(base+'/?mode=principles');
  await page.screenshot({path:path.join(output,'05-four-cases.png'),fullPage:true});
  await page.click('#principles-view [data-mode="case1"]');
  await page.locator('#teaching-view').waitFor({state:'visible'});
  assert.equal(await page.locator('#case1-view').count(),0);
  assert.equal(await page.locator('a[href*="learning-notes.pdf"]').count(),0);
  assert.deepEqual(await page.locator('.step-nav button').allTextContents(),['1制备与编码','2选择测量','3重复测量','4信息与精度']);
  for(let step=0;step<4;step++){
   await page.click('[data-step="'+step+'"]');
   await page.locator('[data-stage="'+step+'"]').waitFor({state:'visible'});
  }
  await page.click('[data-step="0"]');
  await page.screenshot({path:path.join(output,'06-case1-four-steps.png'),fullPage:true});
  await page.click('[data-step="3"]');
  await page.click('#teaching-view a.research-bridge');
  await page.locator('#tab1').waitFor({state:'visible'});
  await page.click('#tab1 .research-case-links a');
  await page.locator('#teaching-view').waitFor({state:'visible'});
  assert.equal(new URL(page.url()).search,'?mode=case1');
  report.passed.push('Case 1 opens the original four-step interaction directly; no notes or chapter page; bidirectional calculation links work');
  for(const width of [1366,1024,736,390,320]){
   await page.setViewportSize({width,height:950});
   for(const mode of ['principles','case1','mz','nv','real-nv']){
    await page.goto(base+'/?mode='+mode);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,mode+' overflow '+width);
   }
   await page.goto(base+'/research');
   for(const lang of ['en','zh']){
    await page.click('.lang-btn[data-lang="'+lang+'"]');
    assert.equal(await page.evaluate(()=>{
     const nav=document.querySelector('.teaching-return-nav').getBoundingClientRect(),lang=document.querySelector('.lang-switch').getBoundingClientRect();
     return [...document.querySelectorAll('.teaching-mode-links>*')].every(el=>{
      const r=el.getBoundingClientRect();return !(r.left<lang.right&&r.right>lang.left&&r.top<lang.bottom&&r.bottom>lang.top);
     })&&lang.left>=nav.left&&lang.right<=nav.right+1&&lang.bottom<=nav.bottom+1&&lang.right<=innerWidth+1;
    }),true,'language overlap '+width+' '+lang);
   }
  }
  report.passed.push('Case pages: no horizontal overflow; language control and navigation do not overlap at five widths in both languages');
  await page.setViewportSize({width:1366,height:1000});await page.goto(base+'/research#tab1');
  await page.screenshot({path:path.join(output,'07-research-language-nav.png'),fullPage:true});
  assert.deepEqual(report.browserErrors,[]);report.status='passed';
 }catch(error){report.status='failed';report.error=error.stack;throw error;}
 finally{fs.writeFileSync(path.join(output,'case-navigation-results.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
