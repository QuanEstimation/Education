'use strict';

(() => {
  const $ = selector => document.querySelector(selector);
  const $$ = selector => Array.from(document.querySelectorAll(selector));
  const lessons = [
    {label:'制备与编码', objective:'观察相位改变时，量子态发生了什么变化。', explanation:'相对相位决定两个振幅之间的关系。等幅叠加态随相位沿布洛赫球赤道转动，Z 基底的两个概率仍各为一半。展开制备设置，还可以比较基态与叠加态。', question:'保持制备角不变，只调节相位 θ，会改变 Z 基底的概率吗？', options:['会改变','不会改变'], answer:1, feedback:'不会。相位编码不改变两个基态的占据概率；它改变的是两个振幅之间的相对相位。'},
    {label:'选择测量', objective:'比较 X、Y、Z 基底，找出哪些测量结果反映了相位。', explanation:'X 基底读取布洛赫矢量的 X 分量，Y 基底读取 Y 分量；Z 基底的概率与相位无关。对等幅叠加态，正向概率分别为 (1+cosθ)/2、(1+sinθ)/2 与 1/2。', question:'对等幅叠加态，哪种基底的概率始终不随相位改变？', options:['X 基底','Y 基底','Z 基底'], answer:2, feedback:'Z 基底。X、Y 基底通常能提供相位信息，但单一基底仍可能对应多个相位。'},
    {label:'重复测量', objective:'观察随机测量与理论概率的关系，并尝试从数据估计相位。', explanation:'每个结果都来自重新制备的相同量子态。测量次数增加，频率通常更接近理论概率，但某一轮实验仍会波动。练习采用等幅叠加态，可以分别收集 X、Y 基底的数据，再估计隐藏相位。', question:'把测量次数增大，是否能保证每一轮实验的误差都更小？', options:['一定能保证','不能保证'], answer:1, feedback:'不能。更多数据改善的是整体统计表现；单轮实验的误差仍可能更大。单次估计误差也不等于估计量的标准差。'},
    {label:'信息与精度', objective:'区分测量方案的信息量、量子态的信息上限与精度下界。', explanation:'QFI 描述量子态关于相位的信息上限，CFI 描述选定测量能获得的局部信息。等幅纯态的 QFI 为 1；改变量子态制备后，QFI 也会改变。常规条件下，标准差下界按 1/√N 缩小。', question:'某个工作点的 CFI 达到 QFI，是否就能在整个圆周上唯一确定相位？', options:['可以唯一确定','仍可能有相位歧义'], answer:1, feedback:'仍可能有歧义。CFI 和 QFI 衡量局部信息，不保证全局唯一；零概率工作点还需单独检查正则条件。'}
  ];
  const state = {mode:'home',step:0,phase:45,alpha:90,basis:'X',count:100,trials:100,data:null,
    practice:false,token:null,revealed:null,results:{},totals:null,sampleBusy:false,modelBusy:false};
  let modelController = null, requestVersion = 0, updateTimer = null, practiceVersion = 0;
  const text = (selector, value) => { $(selector).textContent = value; };
  const percent = x => (x*100).toFixed(1)+'%';
  const number = x => Math.abs(x)<1e-10 ? '0' : Number(x.toFixed(4)).toString();

  async function api(path, body, signal) {
    const options = {signal, headers:{Accept:'application/json'}};
    if (body !== undefined) { options.method='POST'; options.headers['Content-Type']='application/json'; options.body=JSON.stringify(body); }
    const response = await fetch('/api/teaching'+path, options);
    const data = await response.json();
    if (!response.ok) {
      const detail = typeof data.detail === 'string' ? data.detail : '参数未通过检查，请核对数值。';
      throw new Error(detail);
    }
    return data;
  }

  function status(message, error=false) {
    text('#service-status', message);
    $('#service-status').classList.toggle('is-error', error);
  }

  function resetPractice() {
    practiceVersion++;
    state.practice=false; state.token=null; state.revealed=null; state.totals=null;
    state.results={}; state.sampleBusy=false;
    $('#practice-mode').checked=false;
  }

  function setMode(mode, updateUrl=true) {
    if (mode==='case1') mode='teaching';
    const pages = {home:'home-view', principles:'principles-view', teaching:'teaching-view', mz:'mz-view', nv:'nv-view', 'real-nv':'real-nv-view'};
    if (!Object.hasOwn(pages, mode)) mode='home';
    state.mode=mode;
    Object.entries(pages).forEach(([name,id]) => { $('#'+id).hidden=name!==mode; });
    $$('.mode-nav [data-mode]').forEach(button => {
      if (button.dataset.mode===(mode==='home'?'home':'principles')) button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
    });
    if (updateUrl) {
      history.replaceState(null,'',mode==='home'?'/':'/?mode='+encodeURIComponent(mode));
      window.scrollTo({top:0,behavior:'instant'});
    }
    if (mode==='teaching') { render(); updateModel(); }
  }

  function setStep(step) {
    if (state.step!==step) { resetPractice(); $('#answer-feedback').textContent=''; }
    state.step=step; render();
    if (state.mode==='teaching') updateModel();
  }

  function renderQuestion() {
    const lesson=lessons[state.step], group=$('#answer-options');
    if (group.dataset.step===String(state.step)) return;
    group.dataset.step=String(state.step); group.replaceChildren();
    lesson.options.forEach((label,index) => {
      const wrapper=document.createElement('label'), input=document.createElement('input');
      input.type='radio'; input.name='thinking-answer'; input.value=String(index);
      wrapper.append(input,document.createTextNode(label)); group.append(wrapper);
    });
    text('#answer-feedback','');
  }

  function render() {
    const lesson=lessons[state.step];
    $$('[data-step]').forEach(button => {
      if (Number(button.dataset.step)===state.step) button.setAttribute('aria-current','step');
      else button.removeAttribute('aria-current');
    });
    $$('[data-stage]').forEach(panel => panel.hidden=Number(panel.dataset.stage)!==state.step);
    text('#step-counter',`第 ${state.step+1} / 4 步`); text('#learning-objective',lesson.objective);
    text('#physical-explanation',lesson.explanation); text('#question-text',lesson.question);
    text('#lesson-progress',lesson.label); $('#previous-step').disabled=state.step===0;
    text('#next-step',state.step===3?'完成本专题 →':'下一步 →');
    $('#phase-controls').hidden=state.practice;
    $('#hidden-phase').hidden=!state.practice;
    $('#preparation-controls').hidden=state.step!==0;
    $('#basis-controls').hidden=state.step===0;
    $('#sampling-controls').hidden=state.step!==2;
    $('#precision-controls').hidden=state.step!==3;
    $('#practice-controls').hidden=!state.practice;
    $('#phase').value=state.phase; $('#alpha').value=state.alpha;
    $('#basis').value=state.basis; $('#sample-count').value=String(state.count);
    $('#trials').value=state.trials;
    text('#phase-value',state.phase+'°'); text('#alpha-value',state.alpha+'°'); text('#trials-value',String(state.trials));
    text('#angle-readout',`θ = ${state.phase}° · ${(state.phase*Math.PI/180).toFixed(3)} rad`);
    text('#relative-phase',state.phase+'°');
    text('#preparation-caption',state.alpha===90?'等幅叠加 · α = 90°':`制备角 α = ${state.alpha}°`);
    const a=state.alpha*Math.PI/360;
    $('#state-formula').innerHTML=state.alpha===90?'(|0⟩ + e<sup>iθ</sup>|1⟩) / √2':
      `${number(Math.cos(a))}|0⟩ + ${number(Math.sin(a))}e<sup>iθ</sup>|1⟩`;
    $$('[data-alpha]').forEach(button => button.setAttribute('aria-pressed',String(Number(button.dataset.alpha)===state.alpha)));
    $('#sample-button').disabled=state.sampleBusy || (state.practice?!state.token:state.modelBusy||!state.data);
    $('#new-experiment').disabled=state.sampleBusy; $('#reveal-button').disabled=!state.token||state.sampleBusy;
    text('#sample-button',state.sampleBusy?'测量中…':'模拟测量');
    renderQuestion(); renderModel(); renderSamples();
  }

  function renderModel() {
    const data=state.data;
    if (!data) return;
    text('#z-zero',percent(data.measurements.Z.probabilities[0]));
    text('#z-one',percent(data.measurements.Z.probabilities[1]));
    const m=data.measurements[state.basis];
    text('#probability-title',state.basis+' 基底的测量概率');
    text('#plus-label',m.labels[0]+' 结果'); text('#minus-label',m.labels[1]+' 结果');
    text('#p-plus',percent(m.probabilities[0])); text('#p-minus',percent(m.probabilities[1]));
    $('#plus-bar').style.width=(m.probabilities[0]*100)+'%'; $('#minus-bar').style.width=(m.probabilities[1]*100)+'%';
    ['X','Y','Z'].forEach(basis => text('#compare-'+basis.toLowerCase(),percent(data.measurements[basis].probabilities[0])));
    text('#probability-observation',state.basis==='Z'?'Z 基底的概率由制备角决定，不随相位变化。':'改变相位，并对照三个基底的概率。');
    text('#state-observation',data.qfi===0?'基态没有可用于此相位估计的相干性；当前相位只表现为不可观测的整体相位。':'改变相位，观察方向；改变制备角，观察叠加程度。');
    text('#qfi-value',number(data.qfi));
    const boundary=m.status==='zero_probability_boundary'||m.status==='near_zero_probability';
    text('#cfi-value',boundary?'边界工作点':number(m.cfi));
    text('#cfi-context',boundary?(m.cfi_limit===null?'概率过小，暂不报告普通数值':`连续极限为 ${number(m.cfi_limit)}`):`${state.basis} 基底 · 关于相位 θ`);
    const bound=m.standard_deviation_bound_rad;
    text('#precision-value',bound===null?(boundary?'需常规工作点':'无有限界'):bound.toFixed(3)+' rad');
    text('#precision-context',`N = ${data.trials} · ${state.basis} 基底`);
    $$('[data-precision-bar]').forEach(bar => bar.style.width=m.cfi>0?(Math.sqrt(10/Number(bar.dataset.precisionBar))*100)+'%':'0%');
    $$('[data-precision-value]').forEach(label => label.textContent=m.cfi>0?(1/Math.sqrt(Number(label.dataset.precisionValue)*m.cfi)).toFixed(3)+' rad':'—');
    let note='同一方案下，条长相对 N=10 归一化。这里是局部无偏估计的标准差下界，不是单次估计的实际误差。';
    if (boundary) note=m.cfi_limit===null?'当前概率极小，接近数值边界；请更换工作点再比较普通 CFI 和精度下界。':'当前出现零概率或极小概率结果。这里单列 CFI 的连续极限，不套用普通数值；可把相位调到 45°，再比较精度。';
    else if (data.qfi===0) note='当前制备态没有此相位的信息；可以回到第一步，选择等幅叠加态。';
    else if (state.basis==='Z') note='Z 基底的概率与相位无关，增加测量次数也不能从该基底获得相位信息。';
    else if (m.cfi===0) note='当前工作点的概率对相位的一阶变化为零。可更换基底或调节工作点，再比较局部信息。';
    text('#information-note',note);
    drawBloch();
  }

  function drawBloch() {
    if (state.mode!=='teaching'||state.step!==0||!state.data) return;
    const host=$('#bloch-sphere'), w=Math.max(220,host.clientWidth), h=265;
    const r=Math.min(99,(w-60)/2), cx=w/2, cy=h/2;
    const [x,y,z]=state.data.bloch;
    const px=cx+r*(.83*x-.47*y), py=cy+r*(.15*x+.27*y-.95*z);
    const sinAlpha=Math.sin(state.data.alpha_deg*Math.PI/180), latY=cy-r*.95*z;
    const latitude=sinAlpha>.01?`<ellipse cx="${cx}" cy="${latY}" rx="${r*.96*sinAlpha}" ry="${r*.31*sinAlpha}" fill="none" stroke="var(--accent)" opacity=".35"/>`:'';
    host.innerHTML=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="布洛赫矢量 X=${x.toFixed(3)}，Y=${y.toFixed(3)}，Z=${z.toFixed(3)}"><title>量子态在布洛赫球上的位置</title><defs><marker id="state-vector-arrow" markerWidth="7" markerHeight="7" refX="5" refY="3.5" orient="auto"><path d="M0 0 L7 3.5 L0 7 Z" fill="var(--accent)"/></marker></defs><circle cx="${cx}" cy="${cy}" r="${r}" fill="var(--bg)" stroke="var(--line)"/><ellipse cx="${cx}" cy="${cy}" rx="${r*.96}" ry="${r*.31}" fill="none" stroke="var(--line)"/><ellipse cx="${cx}" cy="${cy}" rx="${r*.38}" ry="${r}" fill="none" stroke="var(--line)"/>${latitude}<line x1="${cx}" y1="${cy+r+7}" x2="${cx}" y2="${cy-r-7}" stroke="var(--quiet)"/><line x1="${cx-r*.83}" y1="${cy-r*.15}" x2="${cx+r*.95}" y2="${cy+r*.17}" stroke="var(--quiet)"/><line x1="${cx+r*.47}" y1="${cy-r*.27}" x2="${cx-r*.57}" y2="${cy+r*.33}" stroke="var(--quiet)"/><line x1="${cx}" y1="${cy}" x2="${px}" y2="${py}" stroke="var(--accent)" stroke-width="2.5" marker-end="url(#state-vector-arrow)"/><circle cx="${cx}" cy="${cy}" r="2" fill="var(--muted)"/><circle cx="${px}" cy="${py}" r="4" fill="var(--accent)"/><text x="${cx+10}" y="${cy-r-6}" fill="var(--muted)" font-size="12">Z / |0⟩</text><text x="${cx+10}" y="${cy+r+12}" fill="var(--muted)" font-size="12">|1⟩</text><text x="${cx+r*.98}" y="${cy+r*.23}" fill="var(--muted)" font-size="12">X</text><text x="${cx-r*.75}" y="${cy+r*.48}" fill="var(--muted)" font-size="12">Y</text></svg>`;
  }

  async function updateModel() {
    clearTimeout(updateTimer);
    if (state.mode!=='teaching'||state.practice) return;
    if (modelController) modelController.abort();
    modelController=new AbortController(); const version=++requestVersion;
    state.modelBusy=true; status('正在更新计算结果…'); render();
    const params=new URLSearchParams({phase_deg:state.phase,alpha_deg:state.alpha,basis:state.basis,trials:state.trials});
    try {
      const data=await api('/state?'+params,undefined,modelController.signal);
      if (version!==requestVersion || state.practice) return;
      state.data=data; status('计算已更新 · 理想无耗散模型');
    } catch(error) {
      if (error.name!=='AbortError' && version===requestVersion) status('计算未完成：'+error.message+' 请检查教学版启动窗口。',true);
    } finally {
      if (version===requestVersion) { state.modelBusy=false;render(); }
    }
  }

  function scheduleModel() {
    practiceVersion++; state.sampleBusy=false;
    state.results={}; clearTimeout(updateTimer);
    // Invalidate an older response immediately, before the debounce fires.
    requestVersion++; if(modelController) modelController.abort();
    state.modelBusy=true; render();status('正在更新计算结果…');
    updateTimer=setTimeout(updateModel,65);
  }

  function renderSamples() {
    const result=state.results[state.basis];
    $('#sample-placeholder').hidden=!!result; $('#sample-results').hidden=!result;
    text('#sample-caption',state.practice?'估计练习 · 真实相位在提交后揭晓':'每次结果均来自重新制备的相同量子态');
    if (result) {
      const labels=state.basis==='Z'?['0','1']:state.basis==='Y'?['+y','−y']:['+','−'];
      text('#sample-plus-label',labels[0]+' 结果'); text('#sample-minus-label',labels[1]+' 结果');
      text('#sample-plus',String(result.plus));text('#sample-minus',String(result.minus));text('#sample-frequency',percent(result.frequency));
      $('#measurement-dots').innerHTML=result.last_outcomes.map(hit=>`<span class="measurement-dot${hit?'':' negative'}" aria-hidden="true"></span>`).join('');
      $('#measurement-dots').setAttribute('aria-label',`${state.basis} 基底，${result.count} 次测量，正向 ${result.plus} 次，反向 ${result.minus} 次`);
      text('#dots-caption',result.count>100?'显示最近 100 次':`显示本次 ${result.count} 次`);
      const p=state.practice ? (state.revealed?null:undefined) : result.theoretical_probability;
      text('#sample-theory',p!==undefined&&p!==null?`理论正向概率 ${percent(p)} · 本次频率 ${percent(result.frequency)}`:state.revealed?'真实相位已揭晓；可关闭练习模式，回到演示对照概率。':'练习中不显示理论概率，请先根据测量记录作出估计。');
    }
    $('#practice-totals').hidden=!state.practice||!state.totals;
    if (state.practice&&state.totals) {
      const container=$('#totals-content');container.replaceChildren();
      Object.entries(state.totals).forEach(([basis,counts])=>{
        const span=document.createElement('span'), total=counts.plus+counts.minus;
        span.textContent=`${basis}：${counts.plus} 正向 / ${total} 次${total?' · '+percent(counts.plus/total):''}`;container.append(span);
      });
    }
    if (state.revealed) text('#guess-result',`真实相位 ${state.revealed.phase_deg.toFixed(1)}°；圆周误差 ${state.revealed.circular_error_deg.toFixed(1)}°。这是一轮估计的误差，不是标准差。`);
    else text('#guess-result','');
  }

  async function createPractice() {
    const version=++practiceVersion;
    state.practice=true;state.token=null;state.revealed=null;state.results={};state.totals=null;state.alpha=90;
    requestVersion++;if(modelController)modelController.abort();clearTimeout(updateTimer);
    state.modelBusy=false;state.sampleBusy=true;render();status('正在建立一轮隐藏相位练习…');
    try {
      const result=await api('/experiment',{alpha_deg:90});
      if (version!==practiceVersion) return;
      state.token=result.token;status('练习已就绪 · 请分别收集 X、Y 基底数据');
    } catch(error) {
      if(version===practiceVersion){resetPractice();render();status(error.message,true);}
    } finally {if(version===practiceVersion){state.sampleBusy=false;render();}}
  }

  async function sample() {
    if(state.sampleBusy)return;
    const version=practiceVersion;
    const body={basis:state.basis,count:state.count};
    if(state.practice){if(!state.token)return;body.token=state.token;}
    else {body.phase_deg=state.phase;body.alpha_deg=state.alpha;}
    state.sampleBusy=true;render();status('正在生成测量记录…');
    try {
      const result=await api('/sample',body);
      if(version!==practiceVersion)return;
      state.results[result.basis]=result;if(result.totals)state.totals=result.totals;
      status(`本次 ${result.count} 次测量完成 · ${result.basis} 基底`);
    } catch(error){if(version===practiceVersion)status(error.message,true);}
    finally{if(version===practiceVersion){state.sampleBusy=false;render();}}
  }

  async function reveal() {
    const input=$('#phase-guess');
    if(!input.reportValidity())return;
    if(!state.token)return;
    const version=practiceVersion;state.sampleBusy=true;render();
    try {
      const result=await api('/reveal',{token:state.token,guess_deg:input.valueAsNumber});
      if(version!==practiceVersion)return;
      state.revealed=result;status('相位已揭晓 · 可新建一轮练习继续探索');
    } catch(error){if(version===practiceVersion)status(error.message,true);}
    finally{if(version===practiceVersion){state.sampleBusy=false;render();}}
  }

  $$('[data-mode]').forEach(button=>button.addEventListener('click',()=>setMode(button.dataset.mode)));
  $('#start-learning').addEventListener('click',()=>setMode('principles'));
  $$('[data-step]').forEach(button=>button.addEventListener('click',()=>setStep(Number(button.dataset.step))));
  $('#previous-step').addEventListener('click',()=>setStep(Math.max(0,state.step-1)));
  $('#next-step').addEventListener('click',()=>state.step<3?setStep(state.step+1):setMode('home'));
  $('#phase').addEventListener('input',event=>{state.phase=Number(event.target.value);scheduleModel();});
  $('#alpha').addEventListener('input',event=>{state.alpha=Number(event.target.value);scheduleModel();});
  $$('[data-alpha]').forEach(button=>button.addEventListener('click',()=>{state.alpha=Number(button.dataset.alpha);scheduleModel();}));
  $('#basis').addEventListener('change',event=>{state.basis=event.target.value;render();if(!state.practice)updateModel();});
  $('#sample-count').addEventListener('change',event=>state.count=Number(event.target.value));
  $('#trials').addEventListener('input',event=>{state.trials=Number(event.target.value);scheduleModel();});
  $('#sample-button').addEventListener('click',sample);
  $('#practice-mode').addEventListener('change',event=>{
    if(event.target.checked)createPractice();else{resetPractice();render();updateModel();}
  });
  $('#new-experiment').addEventListener('click',createPractice);
  $('#reveal-button').addEventListener('click',reveal);
  $('#check-answer').addEventListener('click',()=>{
    const chosen=$('input[name="thinking-answer"]:checked');
    if(!chosen){text('#answer-feedback','先选择一个答案，再检查理解。');return;}
    const lesson=lessons[state.step], correct=Number(chosen.value)===lesson.answer;
    text('#answer-feedback',(correct?'理解正确。':'再想一想。')+lesson.feedback);
  });
  if(typeof ResizeObserver==='function')new ResizeObserver(drawBloch).observe($('#bloch-sphere'));
  setMode(new URLSearchParams(location.search).get('mode')||'home',false);
  render();
})();
