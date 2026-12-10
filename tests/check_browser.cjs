/* Local integration and UI checks; does not visit or alter the original 8000 service. */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.QE_TEST_URL || 'http://127.0.0.1:8001';
const output = path.resolve(__dirname, '../verification');
fs.mkdirSync(output, {recursive:true});

(async () => {
  const browser = await chromium.launch({headless:true, ...(process.env.QE_BROWSER_PATH ? {executablePath:process.env.QE_BROWSER_PATH} : {})});
  const report = {passed:[], screenshots:[], browserErrors:[]};
  try {
    const page = await browser.newPage({viewport:{width:1366,height:1000}});
    page.on('pageerror', error => report.browserErrors.push(error.message));
    await page.route('**/*', route => {
      const url = route.request().url();
      return url.startsWith(base) || url.startsWith('data:') ? route.continue() : route.abort();
    });
    const get = async target => {
      const response = await page.request.get(base+target);
      assert.equal(response.status(),200,target);
      return response.json();
    };
    await get('/api/teaching/health');
    const regular=await get('/api/teaching/state?phase_deg=45&alpha_deg=90&basis=X&trials=100');
    assert.equal(regular.engine,'QuanEstimation');
    assert.ok(Math.abs(regular.qfi-1)<1e-9);
    assert.ok(Math.abs(regular.measurements.X.standard_deviation_bound_rad-.1)<1e-9);
    const boundary=await get('/api/teaching/state?phase_deg=0');
    assert.equal(boundary.measurements.X.cfi,null);
    assert.equal(boundary.measurements.X.cfi_limit,1);
    assert.equal((await page.request.get(base+'/api/teaching/state?phase_deg=999')).status(),422);
    assert.equal((await page.request.post(base+'/api/teaching/sample',{data:{count:1.5}})).status(),422);
    const invalidToken=await page.request.post(base+'/api/teaching/sample',{data:{token:'invalid-token-value',count:10}});
    assert.equal(invalidToken.status(),410);
    const openapi=await get('/openapi.json');
    for(const endpoint of ['/createImg','/createImgQuantum','/createImgBayesian','/createImgQuantumParameter','/createImgProjection','/createImgLCInput','/createImgRotationInput','/createImgStateOpt']) assert.ok(openapi.paths[endpoint],endpoint);
    report.passed.push('HTTP: model JSON, library output, boundary condition, invalid inputs, expired token, and eight original research APIs');

    await page.goto(base);
    assert.equal(await page.locator('#home-view').isVisible(),true);
    assert.equal(await page.locator('#teaching-view').isVisible(),false);
    await page.screenshot({path:path.join(output,'01-home.png'),fullPage:true,animations:'disabled'});report.screenshots.push('01-home.png');
    const updated = async action => {
      const responsePromise=page.waitForResponse(response=>response.url().includes('/api/teaching/state?')&&response.status()===200);
      await action();await responsePromise;
      await page.waitForFunction(()=>document.querySelector('#service-status').textContent.startsWith('计算已更新'));
    };
    const slide = (selector,value) => page.locator(selector).evaluate((element,v)=>{
      element.value=String(v);element.dispatchEvent(new Event('input',{bubbles:true}));
    },value);
    await page.locator('#start-learning').click();
    await page.locator('#principles-view').waitFor({state:'visible'});
    assert.equal(await page.locator('#principles-view .case-card').count(),4);
    await updated(()=>page.locator('#principles-view [data-mode="case1"]').click());
    assert.equal(await page.locator('#bloch-sphere svg').count(),1);
    await updated(()=>slide('#phase',90));
    assert.match(await page.locator('#angle-readout').textContent(),/90/);
    await page.locator('#preparation-controls').evaluate(element=>element.open=true);
    await updated(()=>page.locator('[data-alpha="0"]').click());
    assert.match(await page.locator('#state-observation').textContent(),/整体相位/);
    await updated(()=>page.locator('[data-alpha="90"]').click());
    await updated(()=>page.locator('[data-step="1"]').click());
    await updated(()=>page.locator('#basis').selectOption('Y'));
    assert.equal(await page.locator('#p-plus').textContent(),'100.0%');
    await updated(()=>page.locator('#basis').selectOption('Z'));
    assert.equal(await page.locator('#p-plus').textContent(),'50.0%');
    report.passed.push('Teaching: Bloch state, preparation presets, phase encoding, and X/Y/Z probability updates');

    await updated(()=>page.locator('[data-step="2"]').click());
    await updated(()=>page.locator('#basis').selectOption('Y'));
    await page.locator('#sample-button').click();
    await page.waitForFunction(()=>!document.querySelector('#sample-results').hidden);
    assert.equal(await page.locator('#sample-plus').textContent(),'100');
    assert.equal(await page.locator('#sample-minus').textContent(),'0');
    const createdPromise=page.waitForResponse(response=>response.url().endsWith('/api/teaching/experiment'));
    await page.locator('#practice-mode').check();
    const created=await (await createdPromise).json();
    assert.equal('phase_deg' in created,false);
    await page.waitForFunction(()=>!document.querySelector('#sample-button').disabled);
    assert.equal(await page.locator('#phase-controls').isVisible(),false);
    const samplePromise=page.waitForResponse(response=>response.url().endsWith('/api/teaching/sample'));
    await page.locator('#sample-button').click();
    const hiddenSample=await (await samplePromise).json();
    assert.equal('phase_deg' in hiddenSample,false);assert.equal('theoretical_probability' in hiddenSample,false);
    await page.waitForFunction(()=>!document.querySelector('#sample-button').disabled);
    await page.locator('#basis').selectOption('X');
    const secondSamplePromise=page.waitForResponse(response=>response.url().endsWith('/api/teaching/sample'));
    await page.locator('#sample-button').click();await secondSamplePromise;
    await page.waitForFunction(()=>!document.querySelector('#sample-button').disabled);
    assert.match(await page.locator('#totals-content').textContent(),/100 次/);
    await page.screenshot({path:path.join(output,'02-hidden-phase-practice.png'),fullPage:true,animations:'disabled'});report.screenshots.push('02-hidden-phase-practice.png');
    await page.locator('#phase-guess').fill('45');
    await page.locator('#reveal-button').click();
    await page.waitForFunction(()=>document.querySelector('#guess-result').textContent.includes('真实相位'));
    report.passed.push('Practice: actual server sampling, hidden-phase response checks, X/Y cumulative records, and estimate reveal');

    await updated(()=>page.locator('[data-step="3"]').click());
    await updated(()=>slide('#phase',45));
    assert.equal(await page.locator('#precision-value').textContent(),'0.100 rad');
    await updated(()=>slide('#trials',400));
    assert.equal(await page.locator('#precision-value').textContent(),'0.050 rad');
    await updated(()=>slide('#phase',0));
    assert.equal(await page.locator('#cfi-value').textContent(),'边界工作点');
    assert.equal(await page.locator('#precision-value').textContent(),'需常规工作点');
    await updated(()=>page.locator('#basis').selectOption('Z'));
    assert.equal(await page.locator('#cfi-value').textContent(),'0');
    assert.equal(await page.locator('#precision-value').textContent(),'无有限界');
    await page.locator('input[name="thinking-answer"][value="1"]').check();await page.locator('#check-answer').click();
    assert.match(await page.locator('#answer-feedback').textContent(),/理解正确/);
    await updated(()=>slide('#phase',45));await updated(()=>page.locator('#basis').selectOption('X'));
    await page.screenshot({path:path.join(output,'03-information-precision.png'),fullPage:true,animations:'disabled'});report.screenshots.push('03-information-precision.png');
    report.passed.push('Information: shot-number scaling, zero-probability CRB handling, Z-basis zero information, and question feedback');

    for(const width of [1366,1024,736,390,320]){
      await page.setViewportSize({width,height:1000});
      for(let step=0;step<4;step++){
        await updated(()=>page.locator('[data-step="'+step+'"]').click());
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'horizontal overflow: '+width+' / '+step);
      }
    }
    await page.setViewportSize({width:390,height:1000});await updated(()=>page.locator('[data-step="0"]').click());
    await page.screenshot({path:path.join(output,'04-mobile-teaching.png'),fullPage:true,animations:'disabled'});report.screenshots.push('04-mobile-teaching.png');
    report.passed.push('Responsive teaching layout: all four steps at 320, 390, 736, 1024, and 1366 px');

    await page.setViewportSize({width:1366,height:1000});await page.goto(base+'/research');
    for(const tab of ['tab1','tab2','tab3','tab4','tab6']){
      await page.locator('.tab-btn').evaluateAll((buttons,name)=>buttons.find(button=>(button.getAttribute('onclick')||'').includes("'"+name+"'")).click(),tab);
      assert.equal(await page.locator('#'+tab).isVisible(),true);
    }
    for(const sub of ['tab5-1','tab5-2','tab5-3']){
      await page.locator('.tab-dropdown-item').evaluateAll((buttons,name)=>buttons.find(button=>(button.getAttribute('onclick')||'').includes("'"+name+"'")).click(),sub);
      assert.equal(await page.locator('#'+sub).isVisible(),true);
    }
    await page.goto(base+'/research#tab1');
    await page.locator('#tab1').waitFor({state:'visible'});
    assert.equal(await page.locator('#tab1').isVisible(),true);
    const imageResponse=await page.request.get(base+'/createImg?omega=1&t_end=1&steps=30&cam=0.1',{timeout:90000});
    assert.equal(imageResponse.status(),200);
    const image=(await imageResponse.text()).match(/src="([^"]+)"/)[1];
    assert.equal((await page.request.get(base+image)).status(),200);
    assert.equal((await page.request.get(base+'/Doc/1.html')).status(),200);
    await page.locator('.teaching-return-nav a[href="/"]').click();assert.equal(await page.locator('#home-view').isVisible(),true);
    report.passed.push('Research: six module views, three measurement subtabs, teaching return navigation, original single-qubit real image calculation, and principle document');
    assert.deepEqual(report.browserErrors,[]);
    report.status='passed';
    fs.writeFileSync(path.join(output,'browser-results.json'),JSON.stringify(report,null,2));
    console.log(JSON.stringify(report,null,2));
  } catch(error) {
    report.status='failed';report.error=error.stack;
    fs.writeFileSync(path.join(output,'browser-results.json'),JSON.stringify(report,null,2));
    throw error;
  } finally {await browser.close();}
})().catch(error=>{console.error(error.stack);process.exitCode=1;});
