function openResearchDeepLink() {
  const name = location.hash.slice(1);
  if (!/^tab(?:[1-6]|5-[1-3])$/.test(name)) return;
  const buttons = document.querySelectorAll('.tab-btn, .tab-dropdown-item');
  const target = Array.from(buttons).find(button => (button.getAttribute('onclick') || '').includes("'" + name + "'"));
  if (target) target.click();
}
document.addEventListener('DOMContentLoaded', openResearchDeepLink);
window.addEventListener('hashchange', openResearchDeepLink);

// Context links leave the existing calculation panels and inputs intact.
document.addEventListener('DOMContentLoaded', () => {
  const links = {
    tab1:[['单比特案例：相位估计四步交互','case1','']],
    tab3:[['MZ 案例框架：统计反演','mz','']],
    tab4:[['单比特案例：相位估计四步交互','case1',''],['MZ 案例框架','mz','']],
    tab5:[['单比特案例：相位估计四步交互','case1',''],['NV 单自旋案例框架','nv','']]
  };
  Object.entries(links).forEach(([id,items]) => {
    const panel=document.getElementById(id);
    if(!panel)return;
    const nav=document.createElement('nav');
    nav.className='research-case-links';
    nav.setAttribute('aria-label','相关原理与案例');
    const label=document.createElement('span');
    label.dataset.zh='相关原理与案例';label.dataset.en='Related principles and cases';
    const english=localStorage.getItem('preferredLanguage')==='en';
    label.textContent=english?label.dataset.en:label.dataset.zh;nav.append(label);
    items.forEach(([text,mode,anchor])=>{
      const link=document.createElement('a');
      link.href='/?mode='+mode+(anchor?'#'+anchor:'');
      link.dataset.zh=text;
      link.dataset.en=mode==='case1'?'Single-qubit principles':mode==='mz'?'MZ case outline':'NV spin case outline';
      link.textContent=english?link.dataset.en:link.dataset.zh;
      nav.append(link);
    });
    panel.prepend(nav);
  });
});
