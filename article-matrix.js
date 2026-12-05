/* Scoped public article-matrix renderer. Uses textContent for all catalogue data. */
(function(){
  window.MariaGeoArticleMatrix={mount:function(root,data){
    if(!root||!data||!Array.isArray(data.rows)||data.rows.length!==35)throw new Error('Article matrix data validation failed');
    const category=root.querySelector('[data-gm-category]'),list=root.querySelector('.gm-list');
    const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
    const field=(label,value)=>{const box=el('div',undefined,'gm-field');box.append(el('strong',label),el('span',value));return box};
    const listField=(label,items)=>{const box=el('div',undefined,'gm-field');box.append(el('strong',label));const ul=el('ul');for(const item of items)ul.append(el('li',item));box.append(ul);return box};
    for(const c of [...new Set(data.rows.map(r=>r.category))].sort((a,b)=>a.localeCompare(b,'ru'))){const o=el('option',c);o.value=c;category.append(o)}
    function makeCard(r){
      const d=el('details',undefined,'gm-card');d.dataset.category=r.category;d.dataset.priority=(r.priority.match(/P[12]/)||['P2'])[0];d.dataset.formulations=String(r.sourceQueries.length);d.dataset.search=[r.topic,r.category,r.articleHeadline,...r.sourceQueries.map(q=>q.text),...r.significantEntities].join(' ').toLocaleLowerCase('ru');
      const summary=el('summary'),badges=el('span',undefined,'gm-badges');summary.append(el('span',r.topic,'gm-topic'));badges.append(el('span',r.category,'gm-badge'),el('span',d.dataset.priority,'gm-badge priority'));summary.append(badges);d.append(summary);
      const body=el('div',undefined,'gm-detail');body.append(listField('Связанные исходные запросы',r.sourceQueries.map(q=>q.role+': '+q.text)),field('Рекомендуемый материал',r.articleHeadline),field('Формат',r.materialType||'Материал'),listField('Значимые сущности',r.significantEntities),field('Площадка',r.externalPlatform),field('Коммерческая задача',r.commercialGoal),field('Приоритет',r.priority));d.append(body);return d;
    }
    for(const r of data.rows)list.append(makeCard(r));
    function apply(){const s=root.querySelector('[data-gm-search]').value.trim().toLocaleLowerCase('ru'),c=category.value,p=root.querySelector('[data-gm-priority]').value;let n=0;list.querySelectorAll('.gm-card').forEach(card=>{const show=(!s||card.dataset.search.includes(s))&&(!c||card.dataset.category===c)&&(!p||card.dataset.priority===p);card.hidden=!show;if(show)n++});root.querySelector('.gm-count').textContent='Показано '+n+' из '+data.rows.length+' тем';root.querySelector('.gm-empty').hidden=n!==0}
    root.querySelectorAll('[data-gm-search],[data-gm-category],[data-gm-priority]').forEach(x=>{x.addEventListener('input',apply);x.addEventListener('change',apply)});root.querySelector('[data-gm-open]').addEventListener('click',()=>list.querySelectorAll('.gm-card:not([hidden])').forEach(x=>x.open=true));root.querySelector('[data-gm-close]').addEventListener('click',()=>list.querySelectorAll('.gm-card:not([hidden])').forEach(x=>x.open=false));apply();
  }};
})();

